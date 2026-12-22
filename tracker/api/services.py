"""Read-side calculations shared by the patient and admin endpoints."""
from collections import defaultdict
from datetime import timedelta
from zoneinfo import ZoneInfo

from django.db.models import Avg, Count
from django.utils import timezone

from ..models import Exercise, Patient
from .program import PROGRAM

ACTIVITY_NAMES = dict(Exercise.ACTIVITY_CHOICES)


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


def program_for_day(todays_sessions):
    items = []
    for item in PROGRAM:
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


def build_overview(patient, tz):
    now = timezone.now().astimezone(tz)
    today = now.date()
    sessions = list(patient.exercises.order_by('-start_time'))
    days = sessions_by_day(sessions, tz)
    active = active_days(sessions, tz)

    started = patient.user.date_joined.astimezone(tz).date()
    if sessions:
        started = min(started, local_date(sessions[-1], tz))

    calendar = []
    for day in sorted(d for d in days if (d.year, d.month) == (today.year, today.month)):
        if day in active:
            complete = all(s.is_completed for s in days[day])
            calendar.append({'date': day.isoformat(), 'status': 'done' if complete else 'partial'})

    ratios = [completion_ratio(s) for s in sessions]
    return {
        'patient': {'id': patient.id, 'name': patient.name},
        'date': today.isoformat(),
        'recovery_week': max((today - started).days, 0) // 7 + 1,
        'kpis': {
            'sessions_done': sum(1 for s in sessions if s.is_completed),
            'current_streak': current_streak(active, today),
            'avg_completion': round(100 * sum(ratios) / len(ratios)) if ratios else 0,
            'total_reps': sum(s.reps_count for s in sessions),
        },
        'todays_exercises': program_for_day(days.get(today, [])),
        'calendar': calendar,
        'physician_notes': [
            {'id': s.id, 'text': s.notes, 'date': local_date(s, tz).isoformat()}
            for s in sessions if s.notes and s.notes.strip()
        ][:3],
        # Nothing records these yet; null means "no measurement", never zero.
        'metrics': {'grip_strength': None, 'range_of_motion': None, 'pain_level': None},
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

    # (id, name, emoji, description, current value, goal). A value of None means
    # the app does not record the data that badge needs, so it cannot be earned yet.
    rows = [
        ('on_fire', 'On Fire', '🔥', '7-day streak', streak, 7),
        ('consistent', 'Consistent', '⚡', '30 sessions done', len(completed), 30),
        ('first_week', 'First Week', '🏅', 'Complete week 1', first_week_days, 7),
        ('grip_master', 'Grip Master', '💪', '500 grip reps', grip_reps, 500),
        ('perfectionist', 'Perfectionist', '🎯', '100% on 5 days', len(perfect_days), 5),
        ('early_bird', 'Early Bird', '🌅', '10 morning sessions', sum(1 for h in hours if 4 <= h < 12), 10),
        ('improver', 'Improver', '📈', '+10% grip in 4 weeks', None, 10),
        ('champion', 'Champion', '🏆', 'Complete 100 sessions', len(completed), 100),
        ('diamond', 'Diamond', '💎', '30-day streak', streak, 30),
        ('rocket', 'Rocket', '🚀', 'Finish program', None, 1),
        ('mindful', 'Mindful', '🧠', 'Log pain 14 days', None, 14),
        ('sharer', 'Sharer', '🤝', 'Share 5 reports', None, 5),
        ('night_owl', 'Night Owl', '🌙', '10 evening sessions', sum(1 for h in hours if h >= 18), 10),
        ('all_star', 'All-Star', '⭐', 'Perfect week', longest_run(perfect_days), 7),
        ('graduate', 'Graduate', '🎓', 'Level up 3 exercises', None, 3),
    ]
    badges = [
        {
            'id': id_, 'name': name, 'emoji': emoji, 'description': description,
            'earned': value is not None and value >= goal,
            'progress': min(value or 0, goal), 'goal': goal, 'available': value is not None,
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
