from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

urlpatterns = [
    path('auth/login/', views.LoginView.as_view(), name='api_login'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='api_refresh'),

    path('patient/overview/', views.OverviewView.as_view(), name='api_overview'),
    path('patient/history/', views.HistoryView.as_view(), name='api_history'),
    path('patient/badges/', views.BadgesView.as_view(), name='api_badges'),

    path('exercises/start/', views.StartExerciseView.as_view(), name='api_exercise_start'),
    path('exercises/<int:pk>/reps/', views.RepsView.as_view(), name='api_exercise_reps'),
    path('exercises/<int:pk>/stop/', views.StopExerciseView.as_view(), name='api_exercise_stop'),
    path('exercises/<int:pk>/frame/', views.FrameView.as_view(), name='api_exercise_frame'),

    path('admin/stats/', views.AdminStatsView.as_view(), name='admin_stats_api'),
    path('admin/patients/', views.AdminPatientListView.as_view(), name='admin_patient_crud_list'),
    path('admin/patients/<int:patient_id>/', views.AdminPatientDetailView.as_view(),
         name='admin_patient_crud_detail'),
]
