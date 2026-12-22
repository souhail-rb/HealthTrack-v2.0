"""Read-side calculations shared by the patient and admin endpoints."""
from collections import defaultdict
from datetime import timedelta
from zoneinfo import ZoneInfo

from django.db.models import Avg, Count
from django.utils import timezone

from ..models import Exercise, Patient

ACTIVITY_NAMES = dict(Exercise.ACTIVITY_CHOICES)
PROGRAM_FIELDS = ('activity_type', 'difficulty', 'estimated_minutes', 'sets', 'target_reps')


def request_timezone(request):
    """The device's IANA zone (X-Timezone header), so "today" matches the patient's day."""
    name = request.headers.get('X-Timezone')
    if name:
        try:
            return ZoneInfo(name)
        except (ValueError, OSError, LookupError):
            pass
    return timezone.get_default_timezone()


def completion_ratio(session):
    if session.target_reps <= 0:
        return 1.0 if session.is_completed else 0.0
    return min(session.reps_count / session.target_reps, 1.0)


def local_date(session, tz):
    return session.start_time.astimezone(tz).date()


def sessions_by_day(sessions, tz):
    days = defaultdict(list)
    for session in sessions:
        days[local_date(session, tz)].append(session)
    return days


def longest_run(dates):
    """Length of the longest run of consecutive dates."""
    best = run = 0
    previous = None
    for day in sorted(dates):
        run = run + 1 if previous and day - previous == timedelta(days=1) else 1
        best = max(best, run)
        previous = day
    return best


def current_streak(active_days, today):
    # Today not being done yet does not break a streak that ran through yesterday.
    day = today if today in active_days else today - timedelta(days=1)
    streak = 0
    while day in active_days:
        streak += 1
        day -= timedelta(days=1)
    return streak


def active_days(sessions, tz):
    return {local_date(s, tz) for s in sessions if s.reps_count > 0}


def program_for_day(patient, todays_sessions):
    items = []
    for assignment in patient.assignments.filter(is_active=True):
        item = {field: getattr(assignment, field) for field in PROGRAM_FIELDS}
        sessions = [s for s in todays_sessions if s.activity_type == item['activity_type']]
        completed_sets = sum(1 for s in sessions if s.is_completed)
        open_session = next((s for s in sessions if not s.is_completed), None)
        done = min(completed_sets + (completion_ratio(open_session) if open_session else 0), item['sets'])
        if completed_sets >= item['sets']:
            status = 'completed'
        elif done > 0:
            status = 'in_progress'
        else:
            status = 'not_started'
        items.append({
            **item,
            'name': ACTIVITY_NAMES[item['activity_type']],
            'completed_sets': min(completed_sets, item['sets']),
            'progress': round(done / item['sets'], 3),
            'status': status,
        })
    return items


def program_start(patient, sessions, tz):
    """Day 1 of recovery: account creation or first session, whichever came first."""
    days = [local_date(s, tz) for s in sessions]
    if patient.user:
        days.append(patient.user.date_joined.astimezone(tz).date())
    return min(days, default=timezone.now().astimezone(tz).date())


def recovery_week(day, started):
    return max((day - started).days, 0) // 7 + 1


def build_metrics(patient, tz):
    """Latest and first value of each measurement; null when it was never recorded."""
    measurements = list(patient.measurements.order_by('recorded_at', 'id'))
    metrics = {}
    for field in ('grip_strength', 'range_of_motion', 'pain_level'):
        recorded = [m for m in measurements if getattr(m, field) is not None]
        metrics[field] = {
            'value': float(getattr(recorded[-1], field)),
            'baseline': float(getattr(recorded[0], field)),
            'count': len(recorded),
            'date': recorded[-1].recorded_at.astimezone(tz).date().isoformat(),
        } if recorded else None
    return metrics


def note_data(note, tz):
    author = note.author and (note.author.get_full_name() or note.author.username)
    return {'id': note.id, 'text': note.text, 'author': author or 'Physician',
            'date': note.created_at.astimezone(tz).date().isoformat()}


def best_grip_gain(patient, window=timedelta(weeks=4)):
    """Largest grip improvement in % between two measurements at most four weeks apart."""
    rows = list(patient.measurements.filter(grip_strength__gt=0).order_by('recorded_at', 'id')
                .values_list('recorded_at', 'grip_strength'))
    gains = [
        100 * (later - earlier) / earlier
        for i, (start, earlier) in enumerate(rows)
        for end, later in rows[i + 1:] if end - start <= window
    ]
    return max(int(max(gains, default=0)), 0)


def build_overview(patient, tz):
    now = timezone.now().astimezone(tz)
    today = now.date()
    sessions = list(patient.exercises.order_by('-start_time'))
    days = sessions_by_day(sessions, tz)
    active = active_days(sessions, tz)

    started = program_start(patient, sessions, tz)

    calendar = []
    for day in sorted(d for d in days if (d.year, d.month) == (today.year, today.month)):
        if day in active:
            complete = all(s.is_completed for s in days[day])
            calendar.append({'date': day.isoformat(), 'status': 'done' if complete else 'partial'})

    ratios = [completion_ratio(s) for s in sessions]
    return {
        'patient': {'id': patient.id, 'name': patient.name},
        'date': today.isoformat(),
        'recovery_week': recovery_week(today, started),
        'program_weeks': patient.program_weeks,
        'kpis': {
            'sessions_done': sum(1 for s in sessions if s.is_completed),
            'current_streak': current_streak(active, today),
            'avg_completion': round(100 * sum(ratios) / len(ratios)) if ratios else 0,
            'total_reps': sum(s.reps_count for s in sessions),
        },
        'todays_exercises': program_for_day(patient, days.get(today, [])),
        'calendar': calendar,
        'physician_notes': [note_data(n, tz) for n in patient.physician_notes.select_related('author')[:3]],
        'metrics': build_metrics(patient, tz),
    }


def build_badges(patient, tz):
    sessions = list(patient.exercises.order_by('start_time'))
    completed = [s for s in sessions if s.is_completed]
    days = sessions_by_day(sessions, tz)
    streak = longest_run(active_days(sessions, tz))
    perfect_days = {d for d, items in days.items() if all(s.is_completed for s in items)}
    hours = [s.start_time.astimezone(tz).hour for s in completed]
    grip_reps = sum(s.reps_count for s in sessions if s.activity_type == 'OPEN_CLOSE')

    first_week_days = 0
    if completed:
        first = local_date(completed[0], tz)
        elapsed = (timezone.now().astimezone(tz).date() - first).days + 1
        first_week_days = min(elapsed, 7)

    started = program_start(patient, sessions, tz)
    weeks = {recovery_week(local_date(s, tz), started) for s in completed}
    pain_days = {
        m.recorded_at.astimezone(tz).date() for m in patient.measurements.filter(pain_level__isnull=False)
    }

    # (id, name, emoji, description, current value, goal)
    rows = [
        ('on_fire', 'On Fire', '🔥', '7-day streak', streak, 7),
        ('consistent', 'Consistent', '⚡', '30 sessions done', len(completed), 30),
        ('first_week', 'First Week', '🏅', 'Complete week 1', first_week_days, 7),
        ('grip_master', 'Grip Master', '💪', '500 grip reps', grip_reps, 500),
        ('perfectionist', 'Perfectionist', '🎯', '100% on 5 days', len(perfect_days), 5),
        ('early_bird', 'Early Bird', '🌅', '10 morning sessions', sum(1 for h in hours if 4 <= h < 12), 10),
        ('improver', 'Improver', '📈', '+10% grip in 4 weeks', best_grip_gain(patient), 10),
        ('champion', 'Champion', '🏆', 'Complete 100 sessions', len(completed), 100),
        ('diamond', 'Diamond', '💎', '30-day streak', streak, 30),
        ('rocket', 'Rocket', '🚀', f'Train in {patient.program_weeks} program weeks', len(weeks), patient.program_weeks),
        ('mindful', 'Mindful', '🧠', 'Log pain 14 days', len(pain_days), 14),
        ('sharer', 'Sharer', '🤝', 'Share 5 reports', patient.report_shares.count(), 5),
        ('night_owl', 'Night Owl', '🌙', '10 evening sessions', sum(1 for h in hours if h >= 18), 10),
        ('all_star', 'All-Star', '⭐', 'Perfect week', longest_run(perfect_days), 7),
        ('graduate', 'Graduate', '🎓', 'Level up 3 exercises', patient.assignments.filter(level_ups__gt=0).count(), 3),
    ]
    badges = [
        {
            'id': id_, 'name': name, 'emoji': emoji, 'description': description,
            'earned': value >= goal,
            'progress': min(value, goal), 'goal': goal,
        }
        for id_, name, emoji, description, value, goal in rows
    ]
    return {'badges': badges, 'earned': sum(b['earned'] for b in badges), 'total': len(badges)}


def build_admin_stats(tz, months=6):
    today = timezone.now().astimezone(tz).date()
    # Patient has no creation date; its login account's date_joined is the closest
    # record. Patients without an account count towards every month.
    joined = [
        d.astimezone(tz).date() if d else None
        for d in Patient.objects.values_list('user__date_joined', flat=True)
    ]
    growth = []
    for offset in range(months - 1, -1, -1):
        year, month = divmod(today.year * 12 + today.month - 1 - offset, 12)
        month += 1
        count = sum(1 for d in joined if d is None or (d.year, d.month) <= (year, month))
        growth.append({'month': f'{year}-{month:02d}', 'count': count})

    counts = dict(
        Exercise.objects.order_by().values_list('activity_type').annotate(n=Count('id'))
    )
    average = Exercise.objects.filter(duration_minutes__gt=0).aggregate(v=Avg('duration_minutes'))['v']
    return {
        'total_patients': len(joined),
        'total_exercises': sum(counts.values()),
        'avg_session_minutes': round(float(average or 0), 1),
        'system_status': 'Online',
        'patient_growth': growth,
        'exercise_distribution': [
            {'activity_type': key, 'name': name, 'count': counts.get(key, 0)}
            for key, name in Exercise.ACTIVITY_CHOICES
        ],
    }
