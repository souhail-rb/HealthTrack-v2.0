from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.utils import get_md5_hash_password

from ..models import Assignment, Exercise, Measurement, PasswordResetRequest, Patient, PhysicianNote


class LoginSerializer(TokenObtainPairSerializer):
    """JWT login with the same Patient / Physician check as `views.custom_login`."""

    login_role = serializers.ChoiceField(choices=['patient', 'physician'], write_only=True)

    def validate(self, attrs):
        role = attrs.pop('login_role')
        data = super().validate(attrs)
        if self.user.is_staff != (role == 'physician'):
            raise PermissionDenied('Account type mismatch. Please select the correct tab.')
        PasswordResetRequest.objects.filter(user=self.user).delete()  # they remembered it
        patient = Patient.objects.filter(user=self.user).first()
        data['user'] = {
            'id': self.user.id,
            'username': self.user.username,
            'is_staff': self.user.is_staff,
            'name': patient.name if patient else (self.user.get_full_name() or self.user.username),
        }
        return data


class RefreshSerializer(TokenRefreshSerializer):
    """Also rejects tokens of deleted users and tokens issued before a password change."""

    def validate(self, attrs):
        token = self.token_class(attrs['refresh'])
        user = User.objects.filter(pk=token.get(jwt_settings.USER_ID_CLAIM)).first()
        if user is None or token.get(jwt_settings.REVOKE_TOKEN_CLAIM) != get_md5_hash_password(user.password):
            raise InvalidToken('Your session has ended. Please sign in again.')
        return super().validate(attrs)


class ForgotPasswordSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(max_length=128, trim_whitespace=False)
    new_password = serializers.CharField(max_length=128, trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context['request'].user.check_password(value):
            raise serializers.ValidationError('Your current password is not correct.')
        return value

    def validate_new_password(self, value):
        validate_password(value, self.context['request'].user)
        return value


class MeasurementSerializer(serializers.ModelSerializer):
    class Meta:
        model = Measurement
        fields = ['id', 'recorded_at', 'pain_level', 'grip_strength', 'range_of_motion']

    def validate(self, attrs):
        if all(value is None for value in attrs.values()):
            raise serializers.ValidationError('Enter at least one measurement.')
        return attrs


class PainSerializer(serializers.Serializer):
    pain_level = serializers.IntegerField(min_value=0, max_value=10)


class NoteSerializer(serializers.ModelSerializer):
    text = serializers.CharField(max_length=2000)

    class Meta:
        model = PhysicianNote
        fields = ['text']


class AssignmentSerializer(serializers.ModelSerializer):
    estimated_minutes = serializers.IntegerField(min_value=1, max_value=120)
    sets = serializers.IntegerField(min_value=1, max_value=20)
    target_reps = serializers.IntegerField(min_value=1, max_value=200)

    class Meta:
        model = Assignment
        fields = ['activity_type', 'difficulty', 'estimated_minutes', 'sets', 'target_reps']


class ProgramSerializer(serializers.Serializer):
    """Replaces a patient's whole programme."""
    program_weeks = serializers.IntegerField(min_value=1, max_value=104)
    exercises = AssignmentSerializer(many=True)

    def validate_exercises(self, value):
        types = [item['activity_type'] for item in value]
        if len(types) != len(set(types)):
            raise serializers.ValidationError('Each exercise can only be assigned once.')
        return value

    @transaction.atomic
    def save(self, patient):
        patient.program_weeks = self.validated_data['program_weeks']
        patient.save(update_fields=['program_weeks'])
        existing = {a.activity_type: a for a in patient.assignments.select_for_update()}
        levels = [value for value, _ in Assignment.DIFFICULTY_CHOICES]
        for item in self.validated_data['exercises']:
            assignment = existing.pop(item['activity_type'], None)
            if assignment is None:
                assignment = Assignment(patient=patient)
            elif levels.index(item['difficulty']) > levels.index(assignment.difficulty):
                assignment.level_ups += 1
            for field, value in item.items():
                setattr(assignment, field, value)
            assignment.is_active = True
            assignment.save()
        for assignment in existing.values():
            assignment.is_active = False
            assignment.save(update_fields=['is_active'])


class ExerciseSerializer(serializers.ModelSerializer):
    activity_name = serializers.CharField(source='get_activity_type_display', read_only=True)

    class Meta:
        model = Exercise
        fields = ['id', 'activity_type', 'activity_name', 'start_time', 'duration_minutes',
                  'reps_count', 'target_reps', 'is_completed', 'notes']
        read_only_fields = fields


class StartSerializer(serializers.Serializer):
    activity_type = serializers.ChoiceField(choices=Exercise.ACTIVITY_CHOICES)


class RepsSerializer(serializers.Serializer):
    reps_count = serializers.IntegerField(min_value=0, max_value=10000)


class StopSerializer(serializers.Serializer):
    # Time spent exercising. Without it the wall clock since start_time is used,
    # which would be wrong for a session resumed later the same day.
    duration_seconds = serializers.IntegerField(min_value=0, max_value=86400, required=False)


class FrameSerializer(serializers.Serializer):
    image = serializers.CharField(max_length=8 * 1024 * 1024)  # base64 JPEG
    state = serializers.CharField(max_length=20, required=False, allow_blank=True)


class PatientSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(read_only=True)
    # Lives on the linked User; to_representation adds it back (None without one).
    username = serializers.CharField(max_length=150, required=False, write_only=True)
    password = serializers.CharField(max_length=128, required=False, write_only=True, trim_whitespace=False)
    age = serializers.IntegerField(min_value=0, max_value=130)
    gender = serializers.CharField(max_length=10, required=False, allow_blank=True)

    class Meta:
        model = Patient
        fields = ['id', 'user_id', 'name', 'age', 'gender', 'height', 'weight', 'username', 'password']
        extra_kwargs = {'height': {'min_value': 0}, 'weight': {'min_value': 0}}

    def to_representation(self, instance):
        return {**super().to_representation(instance),
                'username': instance.user.username if instance.user else None,
                'reset_requested': bool(instance.user and hasattr(instance.user, 'password_reset_request'))}

    def validate_username(self, value):
        User.username_validator(value)
        users = User.objects.filter(username=value)
        if self.instance and self.instance.user_id:
            users = users.exclude(pk=self.instance.user_id)
        if users.exists():
            raise serializers.ValidationError('Username already exists')
        return value

    def validate(self, attrs):
        has_user = bool(self.instance and self.instance.user_id)
        if not has_user and ('username' in attrs) != ('password' in attrs):
            raise serializers.ValidationError('Username and password must be provided together.')
        if 'password' in attrs:
            user = self.instance.user if has_user else User(username=attrs.get('username', ''))
            try:
                validate_password(attrs['password'], user)
            except DjangoValidationError as error:
                raise serializers.ValidationError({'password': error.messages})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        username = validated_data.pop('username', None)
        password = validated_data.pop('password', None)
        user = User.objects.create_user(username=username, password=password) if username else None
        return Patient.objects.create(user=user, **validated_data)

    @transaction.atomic
    def update(self, instance, validated_data):
        username = validated_data.pop('username', None)
        password = validated_data.pop('password', None)
        if instance.user is None:
            if username:
                instance.user = User.objects.create_user(username=username, password=password)
        elif username or password:
            if username:
                instance.user.username = username
            if password:
                instance.user.set_password(password)
            instance.user.save()
            if password:
                PasswordResetRequest.objects.filter(user=instance.user).delete()
                instance.user.refresh_from_db()
        return super().update(instance, validated_data)
