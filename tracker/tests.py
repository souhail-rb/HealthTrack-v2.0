import base64
from datetime import datetime, timedelta, timezone as dt_timezone
from types import SimpleNamespace
from unittest.mock import patch

import cv2
import numpy as np
from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import Client, SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .api import services
from .camera import FrameTracker, to_pixels
from .models import Exercise, Measurement, Patient

UTC = dt_timezone.utc


def make_patient(username='sara', **extra):
    user = User.objects.create_user(username, password='pw-12345')
    return Patient.objects.create(user=user, name=username.title(), age=40, gender='F',
                                  height=165, weight=60, **extra)


def add_session(patient, start, reps=10, target=10, activity='OPEN_CLOSE', **extra):
    exercise = patient.exercises.create(activity_type=activity, reps_count=reps, target_reps=target,
                                        is_completed=reps >= target, **extra)
    Exercise.objects.filter(pk=exercise.pk).update(start_time=start)
    return exercise


def fist(is_closed):
    """21 landmarks with palm scale 1 and fingertips 1.0 (closed) or 2.3 (open) from the wrist."""
    points = [SimpleNamespace(x=0.0, y=0.0, z=0.0) for _ in range(21)]
    points[9].y = 1.0
    for tip in (8, 12, 16, 20):
        points[tip].y = 1.0 if is_closed else 2.3
    return points


class ApiTestCase(TestCase):
    def setUp(self):
        cache.clear()  # login throttling
        self.patient = make_patient()
        self.staff = User.objects.create_user('doc', password='pw-12345', is_staff=True)

    def login(self, username, role):
        return APIClient().post('/api/auth/login/', {
            'username': username, 'password': 'pw-12345', 'login_role': role}, format='json')

    def client_for(self, username, role='patient'):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION='Bearer ' + self.login(username, role).data['access'])
        return client


class AuthTests(ApiTestCase):
    def test_login_and_refresh(self):
        response = self.login('sara', 'patient')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user'],
                         {'id': self.patient.user_id, 'username': 'sara', 'is_staff': False, 'name': 'Sara'})
        refreshed = APIClient().post('/api/auth/refresh/', {'refresh': response.data['refresh']}, format='json')
        self.assertEqual(refreshed.status_code, 200)
        self.assertIn('access', refreshed.data)

    def test_role_mismatch_gets_no_token(self):
        for username, role in (('sara', 'physician'), ('doc', 'patient')):
            response = self.login(username, role)
            self.assertEqual(response.status_code, 403)
            self.assertNotIn('access', response.data)

    def test_bad_password(self):
        response = APIClient().post('/api/auth/login/', {
            'username': 'sara', 'password': 'nope', 'login_role': 'patient'}, format='json')
        self.assertEqual(response.status_code, 401)

    def test_permissions(self):
        self.assertEqual(APIClient().get('/api/patient/overview/').status_code, 401)
        self.assertEqual(APIClient().get('/api/admin/stats/').status_code, 401)
        self.assertEqual(self.client_for('sara').get('/api/admin/patients/').status_code, 403)
        self.assertEqual(self.client_for('doc', 'physician').get('/api/patient/overview/').status_code, 403)

    def test_account_without_profile(self):
        User.objects.create_user('ghost', password='pw-12345')
        self.assertEqual(self.client_for('ghost').get('/api/patient/overview/').status_code, 404)


class ExerciseTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.api = self.client_for('sara')

    def start(self, activity='OPEN_CLOSE'):
        return self.api.post('/api/exercises/start/', {'activity_type': activity}, format='json')

    def test_full_session(self):
        started = self.start('PINCH')
        self.assertEqual(started.status_code, 201)
        self.assertEqual(started.data['target_reps'], 15)
        pk = started.data['id']

        partial = self.api.patch(f'/api/exercises/{pk}/reps/', {'reps_count': 4}, format='json')
        self.assertFalse(partial.data['is_completed'])
        self.api.post(f'/api/exercises/{pk}/stop/', {'duration_seconds': 130}, format='json')

        resumed = self.start('PINCH')
        self.assertEqual((resumed.status_code, resumed.data['id'], resumed.data['reps_count']), (200, pk, 4))

        done = self.api.patch(f'/api/exercises/{pk}/reps/', {'reps_count': 15}, format='json')
        self.assertTrue(done.data['is_completed'])
        stopped = self.api.post(f'/api/exercises/{pk}/stop/', {'duration_seconds': 20}, format='json')
        self.assertEqual(stopped.data['duration_minutes'], 3)  # 2 + 1, accumulated

        self.assertEqual(self.start('PINCH').status_code, 201)  # next set
        history = self.api.get('/api/patient/history/').data['sessions']
        self.assertEqual(len(history), 2)
        self.assertEqual(history[1]['activity_name'], 'Thumb-Index Pinch')

    def test_validation(self):
        self.assertEqual(self.start('JUGGLE').status_code, 400)
        pk = self.start().data['id']
        bad = self.api.patch(f'/api/exercises/{pk}/reps/', {'reps_count': -1}, format='json')
        self.assertEqual(bad.status_code, 400)

    def test_other_patients_sessions_are_hidden(self):
        pk = self.start().data['id']
        make_patient('omar')
        other = self.client_for('omar')
        self.assertEqual(other.patch(f'/api/exercises/{pk}/reps/', {'reps_count': 1}, format='json').status_code, 404)
        self.assertEqual(other.post(f'/api/exercises/{pk}/stop/').status_code, 404)
        self.assertEqual(other.post(f'/api/exercises/{pk}/frame/', {'image': 'AAAA'}, format='json').status_code, 404)
        self.assertEqual(other.get('/api/patient/history/').data['sessions'], [])

    def test_frames_count_reps(self):
        pk = self.start().data['id']
        image = base64.b64encode(cv2.imencode('.jpg', np.zeros((48, 64, 3), np.uint8))[1]).decode()
        state, seen = '', []
        with patch.object(FrameTracker, 'detect') as detect:
            for hand in (fist(False), fist(True), None, fist(False)):
                detect.return_value = hand
                data = self.api.post(f'/api/exercises/{pk}/frame/', {'image': image, 'state': state}, format='json').data
                state = data['state']
                seen.append((data['hand_detected'], state, data['rep_completed'], data['reps_count']))
        self.assertEqual(seen, [(True, 'open', False, 0), (True, 'closed', False, 0),
                                (False, 'closed', False, 0), (True, 'open', True, 1)])
        self.assertEqual(Exercise.objects.get(pk=pk).reps_count, 1)
        self.assertEqual(data['measurement'], 2.3)
        self.assertEqual((len(data['landmarks']), data['landmarks'][9]), (21, [0, 1]))

    def test_real_landmarker_and_bad_images(self):
        pk = self.start().data['id']
        blank = base64.b64encode(cv2.imencode('.jpg', np.zeros((480, 640, 3), np.uint8))[1]).decode()
        response = self.api.post(f'/api/exercises/{pk}/frame/', {'image': blank}, format='json')
        self.assertEqual((response.status_code, response.data['hand_detected']), (200, False))
        for bad in ('!!!', base64.b64encode(b'not a jpeg').decode()):
            response = self.api.post(f'/api/exercises/{pk}/frame/', {'image': bad}, format='json')
            self.assertEqual(response.status_code, 400)


class StatsTests(ApiTestCase):
    def test_overview(self):
        now = timezone.now()
        add_session(self.patient, now, reps=5, notes='')
        self.patient.physician_notes.create(author=self.staff, text='Keep your wrist straight.')
        for days_ago in (1, 2, 4):
            add_session(self.patient, now - timedelta(days=days_ago))
        data = self.client_for('sara').get('/api/patient/overview/').data
        self.assertEqual(data['kpis'], {'sessions_done': 3, 'current_streak': 3,
                                        'avg_completion': 88, 'total_reps': 35})
        self.assertEqual(data['recovery_week'], 1)
        self.assertEqual(data['physician_notes'][0]['text'], 'Keep your wrist straight.')
        self.assertEqual(data['physician_notes'][0]['author'], 'doc')
        first = data['todays_exercises'][0]
        self.assertEqual((first['status'], first['completed_sets'], first['progress']), ('in_progress', 0, 0.167))
        self.assertEqual(data['calendar'][-1]['status'], 'partial')
        self.assertIsNone(data['metrics']['pain_level'])

    def test_streak_survives_until_the_day_is_over(self):
        today = datetime(2026, 5, 10).date()
        days = {today - timedelta(days=n) for n in (1, 2)}
        self.assertEqual(services.current_streak(days, today), 2)
        self.assertEqual(services.current_streak(days, today + timedelta(days=1)), 0)

    def test_day_follows_the_device_timezone(self):
        session = add_session(self.patient, datetime(2026, 5, 10, 23, 30, tzinfo=UTC))
        session.refresh_from_db()
        request = SimpleNamespace(headers={'X-Timezone': 'Asia/Tokyo'})
        self.assertEqual(services.local_date(session, services.request_timezone(request)).day, 11)
        for name in ('Nope/Zone', '../etc/passwd'):
            request.headers['X-Timezone'] = name
            services.request_timezone(request)  # falls back instead of raising

    def test_badges(self):
        base = (timezone.now() - timedelta(days=20)).replace(hour=8, minute=0)
        for n in range(10):
            add_session(self.patient, base + timedelta(days=n), reps=50, target=50)
        data = self.client_for('sara').get('/api/patient/badges/').data
        self.assertEqual(data['total'], 15)
        progress = {b['id']: (b['progress'], b['goal']) for b in data['badges']}
        self.assertEqual(progress['rocket'], (2, 12))
        earned = {b['id'] for b in data['badges'] if b['earned']}
        self.assertEqual(earned, {'on_fire', 'first_week', 'grip_master', 'perfectionist', 'early_bird', 'all_star'})

    def test_admin_stats(self):
        add_session(self.patient, timezone.now(), duration_minutes=4)
        stats = self.client_for('doc', 'physician').get('/api/admin/stats/').data['stats']
        self.assertEqual((stats['total_patients'], stats['total_exercises'], stats['avg_session_minutes']), (1, 1, 4.0))
        self.assertEqual([g['count'] for g in stats['patient_growth']], [0, 0, 0, 0, 0, 1])
        self.assertEqual(stats['exercise_distribution'][0]['count'], 1)


class AdminPatientTests(ApiTestCase):
    payload = {'name': 'Omar', 'age': 30, 'gender': 'M', 'height': '180.5', 'weight': '80',
               'username': 'omar', 'password': 'pw-12345'}

    def test_crud(self):
        api = self.client_for('doc', 'physician')
        created = api.post('/api/admin/patients/', self.payload, format='json')
        self.assertEqual(created.status_code, 201)
        self.assertNotIn('password', created.data['patient'])
        url = f"/api/admin/patients/{created.data['id']}/"
        self.assertEqual(self.login('omar', 'patient').status_code, 200)

        self.assertEqual(api.post('/api/admin/patients/', self.payload, format='json').status_code, 400)
        self.assertEqual(api.put(url, {'username': 'sara'}, format='json').status_code, 400)
        updated = api.put(url, {'age': 31, 'username': 'omar2', 'password': 'new-pw-99'}, format='json')
        self.assertEqual((updated.data['patient']['age'], updated.data['patient']['username']), (31, 'omar2'))
        self.assertTrue(User.objects.get(username='omar2').check_password('new-pw-99'))

        self.assertEqual(api.delete(url).status_code, 200)
        self.assertFalse(User.objects.filter(username='omar2').exists())
        self.assertEqual(api.get(url).status_code, 404)

    def test_credentials_go_together_and_can_be_added_later(self):
        api = self.client_for('doc', 'physician')
        payload = {k: v for k, v in self.payload.items() if k != 'password'}
        self.assertEqual(api.post('/api/admin/patients/', payload, format='json').status_code, 400)
        del payload['username'], payload['gender']  # what the web form sends without credentials
        pk = api.post('/api/admin/patients/', payload, format='json').data['id']
        response = api.put(f'/api/admin/patients/{pk}/', {'username': 'omar', 'password': 'pw-12345'}, format='json')
        self.assertEqual(response.data['patient']['username'], 'omar')

    def test_web_dashboard_session_needs_csrf(self):
        web = Client(enforce_csrf_checks=True)
        web.force_login(self.staff)
        page = web.get('/admin-dashboard/')
        self.assertContains(page, "'X-CSRFToken': csrfToken()", count=2)
        self.assertEqual(web.get('/api/admin/patients/').json()['patients'][0]['name'], 'Sara')
        url = f'/api/admin/patients/{self.patient.id}/'
        body = {'data': {'age': '41'}, 'content_type': 'application/json'}
        self.assertEqual(web.put(url, **body).status_code, 403)
        token = web.cookies['csrftoken'].value
        self.assertEqual(web.put(url, **body, HTTP_X_CSRFTOKEN=token).status_code, 200)
        self.assertEqual(web.delete(url, HTTP_X_CSRFTOKEN=token).status_code, 200)


class AccountTests(ApiTestCase):
    def test_change_password_revokes_old_tokens(self):
        old = self.login('sara', 'patient').data
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION='Bearer ' + old['access'])
        url = '/api/auth/change-password/'
        wrong = api.post(url, {'current_password': 'x', 'new_password': 'better-pw-77'}, format='json')
        weak = api.post(url, {'current_password': 'pw-12345', 'new_password': '123'}, format='json')
        self.assertEqual((wrong.status_code, weak.status_code), (400, 400))

        new = api.post(url, {'current_password': 'pw-12345', 'new_password': 'better-pw-77'}, format='json')
        self.assertEqual(new.status_code, 200)
        self.assertEqual(api.get('/api/patient/overview/').status_code, 401)
        refresh = '/api/auth/refresh/'
        self.assertEqual(api.post(refresh, {'refresh': old['refresh']}, format='json').status_code, 401)
        self.assertEqual(APIClient().post(refresh, {'refresh': new.data['refresh']}, format='json').status_code, 200)
        api.credentials(HTTP_AUTHORIZATION='Bearer ' + new.data['access'])
        self.assertEqual(api.get('/api/patient/overview/').status_code, 200)

    def test_deleted_user_cannot_refresh(self):
        tokens = self.login('sara', 'patient').data
        self.patient.user.delete()
        response = APIClient().post('/api/auth/refresh/', {'refresh': tokens['refresh']}, format='json')
        self.assertEqual(response.status_code, 401)

    def test_forgot_password_reaches_the_physician(self):
        answers = [APIClient().post('/api/auth/forgot-password/', {'username': u}, format='json')
                   for u in ('sara', 'sara', 'nobody', 'doc')]
        self.assertEqual({(a.status_code, a.data['message']) for a in answers}, {(200, answers[0].data['message'])})
        api = self.client_for('doc', 'physician')
        self.assertTrue(api.get('/api/admin/patients/').data['patients'][0]['reset_requested'])
        api.put(f'/api/admin/patients/{self.patient.id}/', {'password': 'fresh-pw-88'}, format='json')
        self.assertFalse(api.get('/api/admin/patients/').data['patients'][0]['reset_requested'])

    def test_login_is_throttled(self):
        codes = [self.login('sara', 'physician').status_code for _ in range(11)]
        self.assertEqual((codes[9], codes[10]), (403, 429))


class CarePlanTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.doc = self.client_for('doc', 'physician')
        self.api = self.client_for('sara')
        self.url = f'/api/admin/patients/{self.patient.id}/'

    def program(self, *items, weeks=8):
        return self.doc.put(self.url + 'program/', {'program_weeks': weeks, 'exercises': [
            {'activity_type': a, 'difficulty': d, 'estimated_minutes': 5, 'sets': 2, 'target_reps': reps}
            for a, d, reps in items]}, format='json')

    def test_program_controls_what_the_patient_does(self):
        self.assertEqual(self.patient.assignments.count(), 4)
        self.assertEqual(self.program(('OPEN_CLOSE', 'Medium', 7)).status_code, 200)
        overview = self.api.get('/api/patient/overview/').data
        self.assertEqual(overview['program_weeks'], 8)
        self.assertEqual([e['activity_type'] for e in overview['todays_exercises']], ['OPEN_CLOSE'])
        start = '/api/exercises/start/'
        self.assertEqual(self.api.post(start, {'activity_type': 'OPEN_CLOSE'}, format='json').data['target_reps'], 7)
        self.assertEqual(self.api.post(start, {'activity_type': 'CURL'}, format='json').status_code, 400)

    def test_level_ups_survive_removal(self):
        self.program(('OPEN_CLOSE', 'Medium', 7))  # Easy -> Medium
        self.program(('OPEN_CLOSE', 'Easy', 7), ('PINCH', 'Hard', 7))  # Medium -> Hard on a removed one
        self.program()
        badges = {b['id']: b for b in self.api.get('/api/patient/badges/').data['badges']}
        self.assertEqual((badges['graduate']['progress'], badges['rocket']['goal']), (2, 8))

    def test_program_validation(self):
        self.assertEqual(self.program(('CURL', 'Easy', 5), ('CURL', 'Hard', 5)).status_code, 400)
        self.assertEqual(self.program(('CURL', 'Easy', 0)).status_code, 400)
        self.assertEqual(self.program(weeks=0).status_code, 400)

    def test_pain_is_logged_once_a_day(self):
        self.assertIsNone(self.api.get('/api/patient/overview/').data['metrics']['pain_level'])
        self.api.post('/api/patient/pain/', {'pain_level': 6}, format='json')
        metrics = self.api.post('/api/patient/pain/', {'pain_level': 4}, format='json').data
        self.assertEqual((metrics['pain_level']['value'], metrics['pain_level']['count']), (4, 1))
        self.assertEqual(self.api.post('/api/patient/pain/', {'pain_level': 11}, format='json').status_code, 400)

    def test_measurements_and_improver_badge(self):
        url = self.url + 'measurements/'
        self.assertEqual(self.doc.post(url, {}, format='json').status_code, 400)
        for grip in ('20', '18.5', '22'):
            self.assertEqual(self.doc.post(url, {'grip_strength': grip}, format='json').status_code, 201)
        grip = self.api.get('/api/patient/overview/').data['metrics']['grip_strength']
        self.assertEqual((grip['baseline'], grip['value']), (20, 22))
        self.assertEqual(services.best_grip_gain(self.patient), 18)
        first, _, last = self.patient.measurements.order_by('id')
        Measurement.objects.exclude(pk=last.pk).update(recorded_at=timezone.now() - timedelta(days=40))
        self.assertEqual(services.best_grip_gain(self.patient), 0)  # too far apart
        self.assertEqual(self.doc.delete(f'/api/admin/measurements/{first.pk}/').status_code, 200)

    def test_notes_and_summary(self):
        self.assertEqual(self.doc.post(self.url + 'notes/', {'text': ' '}, format='json').status_code, 400)
        self.doc.post(self.url + 'notes/', {'text': 'Well done'}, format='json')
        summary = self.doc.get(self.url + 'summary/').data
        self.assertEqual(summary['notes'][0]['text'], 'Well done')
        self.assertEqual(summary['overview']['program_weeks'], 12)
        self.assertEqual(self.doc.delete(f"/api/admin/notes/{summary['notes'][0]['id']}/").status_code, 200)
        self.assertEqual(self.api.get('/api/patient/overview/').data['physician_notes'], [])

    def test_summary_without_login_account(self):
        patient = Patient.objects.create(name='Walk-in', age=50, gender='', height=170, weight=70)
        self.assertEqual(self.doc.get(f'/api/admin/patients/{patient.id}/summary/').status_code, 200)

    def test_patients_cannot_use_physician_endpoints(self):
        for path in ('program/', 'notes/', 'measurements/', 'summary/'):
            self.assertEqual(self.api.generic('GET' if path == 'summary/' else 'POST', self.url + path).status_code, 403)

    def test_shared_reports_count(self):
        for _ in range(5):
            self.assertEqual(self.api.post('/api/patient/reports/').status_code, 204)
        badges = {b['id']: b for b in self.api.get('/api/patient/badges/').data['badges']}
        self.assertTrue(badges['sharer']['earned'])

    def test_web_sessions_belong_to_the_patient(self):
        web = Client()
        web.force_login(self.patient.user)
        web.post('/interaction/', {'action': 'start', 'activity_type': 'PINCH'}, content_type='application/json')
        session = self.api.get('/api/patient/history/').data['sessions'][0]
        self.assertEqual((session['activity_type'], session['target_reps']), ('PINCH', 15))


class CameraStateTests(SimpleTestCase):
    def test_unknown_state_falls_back_to_the_initial_one(self):
        tracker = FrameTracker(Exercise(activity_type='SPREAD'), 'closed')
        self.assertEqual(tracker.rep_state, 'together')

    def test_measurements_do_not_depend_on_the_photo_shape(self):
        # The same hand, 100 px palm and 200 px fingers, in a tall and in a wide photo.
        for height, width in ((800, 400), (400, 800)):
            hand = [SimpleNamespace(x=0.0, y=0.0, z=0.0) for _ in range(21)]
            hand[9].y = 100 / height
            for tip in (8, 12, 16, 20):
                hand[tip].x = 200 / width
            tracker = FrameTracker(Exercise(activity_type='OPEN_CLOSE'))
            tracker.process_exercise(to_pixels(hand, np.zeros((height, width, 3))))
            self.assertAlmostEqual(tracker.measurement, 2.0)
