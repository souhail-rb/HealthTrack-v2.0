from django.contrib.auth.models import User
from django.db import transaction
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from ..models import Exercise, Patient


class LoginSerializer(TokenObtainPairSerializer):
    """JWT login with the same Patient / Physician check as `views.custom_login`."""

    login_role = serializers.ChoiceField(choices=['patient', 'physician'], write_only=True)

    def validate(self, attrs):
        role = attrs.pop('login_role')
        data = super().validate(attrs)
        if self.user.is_staff != (role == 'physician'):
            raise PermissionDenied('Account type mismatch. Please select the correct tab.')
        patient = Patient.objects.filter(user=self.user).first()
        data['user'] = {
            'id': self.user.id,
            'username': self.user.username,
            'is_staff': self.user.is_staff,
            'name': patient.name if patient else (self.user.get_full_name() or self.user.username),
        }
        return data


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
                'username': instance.user.username if instance.user else None}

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
        return super().update(instance, validated_data)
