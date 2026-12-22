import base64
import binascii

import cv2
import numpy as np
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.views import TokenObtainPairView

from ..camera import FrameTracker
from ..models import Patient
from . import services
from .permissions import IsPatientUser, get_patient
from .program import PROGRAM_BY_TYPE
from .serializers import (ExerciseSerializer, FrameSerializer, LoginSerializer, PatientSerializer,
                          RepsSerializer, StartSerializer, StopSerializer)


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer


# ==========================================
# PATIENT
# ==========================================

class PatientAPIView(APIView):
    permission_classes = [IsPatientUser]


class OverviewView(PatientAPIView):
    def get(self, request):
        return Response(services.build_overview(get_patient(request), services.request_timezone(request)))


class HistoryView(PatientAPIView):
    def get(self, request):
        sessions = get_patient(request).exercises.order_by('-start_time')
        return Response({'sessions': ExerciseSerializer(sessions, many=True).data})


class BadgesView(PatientAPIView):
    def get(self, request):
        return Response(services.build_badges(get_patient(request), services.request_timezone(request)))


class StartExerciseView(PatientAPIView):
    @transaction.atomic
    def post(self, request):
        """Begin a set, or pick up today's unfinished one for the same activity."""
        data = StartSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        activity_type = data.validated_data['activity_type']

        # Locking the patient stops a double tap from creating two sessions.
        patient = Patient.objects.select_for_update().get(pk=get_patient(request).pk)
        tz = services.request_timezone(request)
        midnight = timezone.now().astimezone(tz).replace(hour=0, minute=0, second=0, microsecond=0)
        unfinished = patient.exercises.filter(
            activity_type=activity_type, is_completed=False, start_time__gte=midnight,
        ).order_by('-start_time').first()
        if unfinished:
            return Response(ExerciseSerializer(unfinished).data)

        exercise = patient.exercises.create(
            activity_type=activity_type, target_reps=PROGRAM_BY_TYPE[activity_type]['target_reps'],
        )
        return Response(ExerciseSerializer(exercise).data, status=status.HTTP_201_CREATED)


class RepsView(PatientAPIView):
    @transaction.atomic
    def patch(self, request, pk):
        data = RepsSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        exercise = get_object_or_404(get_patient(request).exercises.select_for_update(), pk=pk)
        exercise.reps_count = data.validated_data['reps_count']
        exercise.is_completed = exercise.reps_count >= exercise.target_reps
        exercise.save(update_fields=['reps_count', 'is_completed'])
        return Response(ExerciseSerializer(exercise).data)


class StopExerciseView(PatientAPIView):
    @transaction.atomic
    def post(self, request, pk):
        data = StopSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        exercise = get_object_or_404(get_patient(request).exercises.select_for_update(), pk=pk)
        seconds = data.validated_data.get('duration_seconds')
        if seconds is None:
            exercise.duration_minutes = int((timezone.now() - exercise.start_time).total_seconds() / 60)
        elif seconds > 0:
            exercise.duration_minutes += max(1, round(seconds / 60))
        exercise.save(update_fields=['duration_minutes'])
        return Response(ExerciseSerializer(exercise).data)


class FrameView(PatientAPIView):
    """Run one phone camera frame through the hand tracker in `tracker/camera.py`.

    Stateless: the phone sends back the `state` it was last given, so frames can
    be served by any worker process.
    """

    def post(self, request, pk):
        data = FrameSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        exercises = get_patient(request).exercises
        exercise = get_object_or_404(exercises, pk=pk)

        try:
            # Some platforms return a data: URL or add line breaks (b64decode skips those).
            encoded = data.validated_data['image'].rpartition(',')[2]
            raw = np.frombuffer(base64.b64decode(encoded), np.uint8)
            image = cv2.imdecode(raw, cv2.IMREAD_COLOR) if raw.size else None
        except (binascii.Error, ValueError, cv2.error):
            image = None
        if image is None:
            raise ValidationError({'image': ['Not a readable image.']})

        tracker = FrameTracker(exercise, data.validated_data.get('state'))
        landmarks = tracker.detect(image)
        rep_completed = False
        if landmarks:
            with transaction.atomic():
                # Re-read under lock: detection is slow enough for reps to have moved on.
                current = get_object_or_404(exercises.select_for_update(), pk=pk)
                tracker.rep_counter = current.reps_count
                tracker.process_exercise(landmarks)
                rep_completed = tracker.rep_counter > current.reps_count
        exercise.refresh_from_db()
        return Response({
            'hand_detected': bool(landmarks),
            'state': tracker.rep_state,
            'rep_completed': rep_completed,
            'reps_count': exercise.reps_count,
            'target_reps': exercise.target_reps,
            'is_completed': exercise.is_completed,
        })


# ==========================================
# ADMIN
# ==========================================

class AdminAPIView(APIView):
    # Session auth keeps the web dashboard working; unlike the old csrf_exempt
    # views it enforces a CSRF token. The mobile app uses the JWT.
    authentication_classes = [JWTAuthentication, SessionAuthentication]
    permission_classes = [IsAdminUser]


class AdminStatsView(AdminAPIView):
    def get(self, request):
        return Response({'stats': services.build_admin_stats(services.request_timezone(request))})


class AdminPatientListView(AdminAPIView):
    def get(self, request):
        patients = Patient.objects.select_related('user').order_by('id')
        return Response({'patients': PatientSerializer(patients, many=True).data})

    def post(self, request):
        serializer = PatientSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        patient = serializer.save()
        return Response({'message': 'Created successfully', 'id': patient.id,
                         'patient': PatientSerializer(patient).data}, status=status.HTTP_201_CREATED)


class AdminPatientDetailView(AdminAPIView):
    def get_object(self, patient_id):
        return get_object_or_404(Patient.objects.select_related('user'), pk=patient_id)

    def get(self, request, patient_id):
        return Response({'patient': PatientSerializer(self.get_object(patient_id)).data})

    def put(self, request, patient_id):
        # Partial on purpose: the web form does not send every field (e.g. gender).
        serializer = PatientSerializer(self.get_object(patient_id), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        patient = serializer.save()
        return Response({'message': 'Updated successfully', 'patient': PatientSerializer(patient).data})

    @transaction.atomic
    def delete(self, request, patient_id):
        patient = self.get_object(patient_id)
        user = patient.user
        patient.delete()
        if user:
            user.delete()
        return Response({'message': 'Deleted successfully'})
