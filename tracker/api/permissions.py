from rest_framework.exceptions import NotFound
from rest_framework.permissions import BasePermission

from ..models import Patient


class IsPatientUser(BasePermission):
    """Authenticated, non-staff accounts only (staff use the admin endpoints)."""

    message = 'This endpoint is only available to patient accounts.'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and not request.user.is_staff)


def get_patient(request):
    try:
        return request.user.patient
    except Patient.DoesNotExist:
        raise NotFound('No patient profile is linked to this account. Ask your physician to create one.')
