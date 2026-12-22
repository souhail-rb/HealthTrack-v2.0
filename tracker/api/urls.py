from django.urls import path

from . import views

urlpatterns = [
    path('auth/login/', views.LoginView.as_view(), name='api_login'),
    path('auth/refresh/', views.RefreshView.as_view(), name='api_refresh'),
    path('auth/forgot-password/', views.ForgotPasswordView.as_view(), name='api_forgot_password'),
    path('auth/change-password/', views.ChangePasswordView.as_view(), name='api_change_password'),

    path('patient/overview/', views.OverviewView.as_view(), name='api_overview'),
    path('patient/history/', views.HistoryView.as_view(), name='api_history'),
    path('patient/badges/', views.BadgesView.as_view(), name='api_badges'),
    path('patient/pain/', views.PainView.as_view(), name='api_pain'),
    path('patient/reports/', views.ReportSharedView.as_view(), name='api_report_shared'),

    path('exercises/start/', views.StartExerciseView.as_view(), name='api_exercise_start'),
    path('exercises/<int:pk>/reps/', views.RepsView.as_view(), name='api_exercise_reps'),
    path('exercises/<int:pk>/stop/', views.StopExerciseView.as_view(), name='api_exercise_stop'),
    path('exercises/<int:pk>/frame/', views.FrameView.as_view(), name='api_exercise_frame'),

    path('admin/stats/', views.AdminStatsView.as_view(), name='admin_stats_api'),
    path('admin/patients/', views.AdminPatientListView.as_view(), name='admin_patient_crud_list'),
    path('admin/patients/<int:patient_id>/', views.AdminPatientDetailView.as_view(),
         name='admin_patient_crud_detail'),
    path('admin/patients/<int:patient_id>/summary/', views.AdminPatientSummaryView.as_view(),
         name='admin_patient_summary'),
    path('admin/patients/<int:patient_id>/program/', views.AdminProgramView.as_view(),
         name='admin_patient_program'),
    path('admin/patients/<int:patient_id>/notes/', views.AdminNoteListView.as_view(),
         name='admin_patient_notes'),
    path('admin/patients/<int:patient_id>/measurements/', views.AdminMeasurementListView.as_view(),
         name='admin_patient_measurements'),
    path('admin/notes/<int:pk>/', views.AdminNoteDetailView.as_view(), name='admin_note'),
    path('admin/measurements/<int:pk>/', views.AdminMeasurementDetailView.as_view(), name='admin_measurement'),
]
