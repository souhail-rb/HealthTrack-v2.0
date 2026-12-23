import base64
import binascii

import cv2
import numpy as np
from django.contrib.auth.models import User
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from ..camera import FrameTracker
from ..models import Measurement, PasswordResetRequest, Patient, PhysicianNote
from . import services
from .permissions import IsPatientUser, get_patient
from .serializers import (ChangePasswordSerializer, ExerciseSerializer, ForgotPasswordSerializer, FrameSerializer,
                          LoginSerializer, MeasurementSerializer, NoteSerializer, PainSerializer, PatientSerializer,
                          ProgramSerializer, RefreshSerializer, RepsSerializer, StartSerializer, StopSerializer)


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'


class RefreshView(TokenRefreshView):
    serializer_class = RefreshSerializer


class ForgotPasswordView(APIView):
    """Asks a physician to set a new password; the Patients screen shows the request."""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'forgot_password'

    def post(self, request):
        data = ForgotPasswordSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        user = User.objects.filter(username=data.validated_data['username'], patient__isnull=False).first()
        if user:
            PasswordResetRequest.objects.get_or_create(user=user)
        # Same answer either way, so this cannot be used to find out usernames.
        return Response({'message': 'If this account exists, your physician has been asked to set a new password.'})


class ChangePasswordView(APIView):
    def post(self, request):
        data = ChangePasswordSerializer(data=request.data, context={'request': request})
        data.is_valid(raise_exception=True)
        user = request.user
        user.set_password(data.validated_data['new_password'])
        user.save(update_fields=['password'])
        PasswordResetRequest.objects.filter(user=user).delete()
        # Tokens issued for the old password stop working, so hand out new ones.
        refresh = RefreshToken.for_user(user)
        return Response({'access': str(refresh.access_token), 'refresh': str(refresh)})


# ==========================================
# PATIENT
# ==========================================

def start_of_today(request):
    now = timezone.now().astimezone(services.request_timezone(request))
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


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


class PainView(PatientAPIView):
    @transaction.atomic
    def post(self, request):
        """Log today's pain level; logging again the same day corrects it."""
        data = PainSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        patient = Patient.objects.select_for_update().get(pk=get_patient(request).pk)
        today = patient.measurements.filter(
            recorded_by=request.user, recorded_at__gte=start_of_today(request)).first()
        if today:
            today.pain_level = data.validated_data['pain_level']
            today.save(update_fields=['pain_level'])
        else:
            patient.measurements.create(recorded_by=request.user, **data.validated_data)
        return Response(services.build_metrics(patient, services.request_timezone(request)))


class ReportSharedView(PatientAPIView):
    def post(self, request):
        get_patient(request).report_shares.create()
        return Response(status=status.HTTP_204_NO_CONTENT)


class StartExerciseView(PatientAPIView):
    @transaction.atomic
    def post(self, request):
        """Begin a set, or pick up today's unfinished one for the same activity."""
        data = StartSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        activity_type = data.validated_data['activity_type']

        # Locking the patient stops a double tap from creating two sessions.
        patient = Patient.objects.select_for_update().get(pk=get_patient(request).pk)
        assignment = patient.assignments.filter(activity_type=activity_type, is_active=True).first()
        if assignment is None:
            raise ValidationError({'detail': 'This exercise is no longer part of your program.'})
        unfinished = patient.exercises.filter(
            activity_type=activity_type, is_completed=False, start_time__gte=start_of_today(request),
        ).order_by('-start_time').first()
        if unfinished:
            return Response(ExerciseSerializer(unfinished).data)

        exercise = patient.exercises.create(
            activity_type=activity_type, target_reps=assignment.target_reps,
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
            'measurement': None if tracker.measurement is None else round(float(tracker.measurement), 2),
            # For drawing the hand on the phone, in photo pixels.
            'landmarks': [[round(p.x), round(p.y)] for p in landmarks] if landmarks else None,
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
        patients = Patient.objects.select_related('user__password_reset_request').order_by('id')
        return Response({'patients': PatientSerializer(patients, many=True).data})

    def post(self, request):
        serializer = PatientSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        patient = serializer.save()
        return Response({'message': 'Created successfully', 'id': patient.id,
                         'patient': PatientSerializer(patient).data}, status=status.HTTP_201_CREATED)


class AdminPatientDetailView(AdminAPIView):
    def get_object(self, patient_id):
        return get_object_or_404(Patient.objects.select_related('user__password_reset_request'), pk=patient_id)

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


class AdminPatientSummaryView(AdminAPIView):
    """Everything the physician sees about one patient."""

    def get(self, request, patient_id):
        patient = get_object_or_404(Patient.objects.select_related('user__password_reset_request'), pk=patient_id)
        tz = services.request_timezone(request)
        return Response({
            'patient': PatientSerializer(patient).data,
            'overview': services.build_overview(patient, tz),
            'sessions': ExerciseSerializer(patient.exercises.order_by('-start_time')[:10], many=True).data,
            'notes': [services.note_data(n, tz) for n in patient.physician_notes.select_related('author')],
            'measurements': MeasurementSerializer(patient.measurements.all()[:20], many=True).data,
        })


class AdminProgramView(AdminAPIView):
    def put(self, request, patient_id):
        patient = get_object_or_404(Patient, pk=patient_id)
        serializer = ProgramSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(patient=patient)
        return Response({'message': 'Updated successfully'})


class AdminNoteListView(AdminAPIView):
    def post(self, request, patient_id):
        serializer = NoteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(patient=get_object_or_404(Patient, pk=patient_id), author=request.user)
        return Response({'message': 'Created successfully'}, status=status.HTTP_201_CREATED)


class AdminMeasurementListView(AdminAPIView):
    def post(self, request, patient_id):
        serializer = MeasurementSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(patient=get_object_or_404(Patient, pk=patient_id), recorded_by=request.user)
        return Response({'message': 'Created successfully'}, status=status.HTTP_201_CREATED)


class AdminNoteDetailView(AdminAPIView):
    def delete(self, request, pk):
        get_object_or_404(PhysicianNote, pk=pk).delete()
        return Response({'message': 'Deleted successfully'})


class AdminMeasurementDetailView(AdminAPIView):
    def delete(self, request, pk):
        get_object_or_404(Measurement, pk=pk).delete()
        return Response({'message': 'Deleted successfully'})
