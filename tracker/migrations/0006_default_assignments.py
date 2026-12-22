from django.db import migrations

# Copied from tracker.models.DEFAULT_PROGRAM as it was when this migration was written.
PROGRAM = [
    ('OPEN_CLOSE', 'Easy', 3, 3, 10),
    ('PINCH', 'Medium', 5, 3, 15),
    ('SPREAD', 'Medium', 4, 2, 12),
    ('CURL', 'Hard', 6, 3, 20),
]


def assign_default_program(apps, schema_editor):
    """Patients created before assignments existed keep the programme they were following."""
    Patient = apps.get_model('tracker', 'Patient')
    Assignment = apps.get_model('tracker', 'Assignment')
    for patient in Patient.objects.filter(assignments__isnull=True):
        Assignment.objects.bulk_create(
            Assignment(patient=patient, activity_type=activity, difficulty=difficulty,
                       estimated_minutes=minutes, sets=sets, target_reps=reps)
            for activity, difficulty, minutes, sets, reps in PROGRAM
        )


class Migration(migrations.Migration):

    dependencies = [
        ('tracker', '0005_care_plan'),
    ]

    operations = [
        migrations.RunPython(assign_default_program, migrations.RunPython.noop),
    ]
