from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction
from django.contrib.auth.models import User

# Create your models here.

class Exercise(models.Model):
    ACTIVITY_CHOICES = [
        ('OPEN_CLOSE', 'Open/Close Hand'),
        ('PINCH', 'Thumb-Index Pinch'),
        ('SPREAD', 'Finger spread'),
        ('CURL', 'Finger curl'),
       
    ]
    #
    activity_type = models.CharField(max_length=50, choices=ACTIVITY_CHOICES)
    start_time = models.DateTimeField(auto_now_add=True)
    duration_minutes = models.IntegerField(default=0)
    reps_count = models.IntegerField(default=0)
    target_reps = models.IntegerField(default=10)
    is_completed = models.BooleanField(default=False)
    notes = models.TextField(blank=True, null=True)

    def __str__(self):
        return f"Workout - {self.start_time.strftime('%Y-%m-%d %H:%M')}"



class Patient(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, null=True, blank=True)
    name = models.CharField(max_length=100)
    age = models.IntegerField()
    gender = models.CharField(max_length=10)
    height = models.DecimalField(max_digits=5, decimal_places=2)
    weight = models.DecimalField(max_digits=5, decimal_places=2)
    exercises = models.ManyToManyField(Exercise)
    program_weeks = models.PositiveIntegerField(default=12)

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        is_new = self._state.adding
        with transaction.atomic():
            super().save(*args, **kwargs)
            if is_new:
                Assignment.objects.bulk_create(
                    Assignment(patient=self, **item) for item in DEFAULT_PROGRAM
                )


# What a new patient starts with; the physician adjusts it per patient.
DEFAULT_PROGRAM = [
    {'activity_type': 'OPEN_CLOSE', 'difficulty': 'Easy', 'estimated_minutes': 3, 'sets': 3, 'target_reps': 10},
    {'activity_type': 'PINCH', 'difficulty': 'Medium', 'estimated_minutes': 5, 'sets': 3, 'target_reps': 15},
    {'activity_type': 'SPREAD', 'difficulty': 'Medium', 'estimated_minutes': 4, 'sets': 2, 'target_reps': 12},
    {'activity_type': 'CURL', 'difficulty': 'Hard', 'estimated_minutes': 6, 'sets': 3, 'target_reps': 20},
]


class Assignment(models.Model):
    """An exercise prescribed to a patient. Each Exercise row is one performed set of it."""
    DIFFICULTY_CHOICES = [('Easy', 'Easy'), ('Medium', 'Medium'), ('Hard', 'Hard')]

    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name='assignments')
    activity_type = models.CharField(max_length=50, choices=Exercise.ACTIVITY_CHOICES)
    difficulty = models.CharField(max_length=10, choices=DIFFICULTY_CHOICES)
    estimated_minutes = models.PositiveIntegerField()
    sets = models.PositiveIntegerField()
    target_reps = models.PositiveIntegerField()  # per set
    # Removed exercises are kept inactive so their level_ups history survives.
    is_active = models.BooleanField(default=True)
    level_ups = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['id']
        constraints = [
            models.UniqueConstraint(fields=['patient', 'activity_type'], name='one_assignment_per_activity'),
        ]


class PhysicianNote(models.Model):
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name='physician_notes')
    author = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']


class Measurement(models.Model):
    """A check-in. Patients log pain; physicians can record all three values."""
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name='measurements')
    recorded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    recorded_at = models.DateTimeField(auto_now_add=True)
    pain_level = models.PositiveSmallIntegerField(null=True, blank=True, validators=[MaxValueValidator(10)])
    grip_strength = models.DecimalField(  # kg
        max_digits=4, decimal_places=1, null=True, blank=True, validators=[MinValueValidator(0)])
    range_of_motion = models.PositiveSmallIntegerField(  # degrees of flexion
        null=True, blank=True, validators=[MaxValueValidator(360)])

    class Meta:
        ordering = ['-recorded_at', '-id']


class ReportShare(models.Model):
    """One progress report shared from the mobile app."""
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name='report_shares')
    created_at = models.DateTimeField(auto_now_add=True)


class PasswordResetRequest(models.Model):
    """Patients have no email address, so a physician sets the new password."""
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='password_reset_request')
    created_at = models.DateTimeField(auto_now_add=True)
