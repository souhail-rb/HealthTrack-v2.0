"""The exercise programme prescribed to every patient.

There is no "assigned exercise" model: `Patient.exercises` stores *sessions*
that were performed. Until assignments are modelled, everybody follows this
programme, which has one entry per `Exercise.ACTIVITY_CHOICES` value (the only
movements `tracker/camera.py` can count).
"""

# target_reps is per set; one Exercise row is one set.
PROGRAM = [
    {'activity_type': 'OPEN_CLOSE', 'difficulty': 'Easy', 'estimated_minutes': 3, 'sets': 3, 'target_reps': 10},
    {'activity_type': 'PINCH', 'difficulty': 'Medium', 'estimated_minutes': 5, 'sets': 3, 'target_reps': 15},
    {'activity_type': 'SPREAD', 'difficulty': 'Medium', 'estimated_minutes': 4, 'sets': 2, 'target_reps': 12},
    {'activity_type': 'CURL', 'difficulty': 'Hard', 'estimated_minutes': 6, 'sets': 3, 'target_reps': 20},
]

PROGRAM_BY_TYPE = {item['activity_type']: item for item in PROGRAM}
