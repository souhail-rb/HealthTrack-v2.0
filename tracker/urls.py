from django.urls import path
from . import views
from django.contrib.auth import views as auth_views

app_name = 'tracker'

urlpatterns = [
    path('', views.welcome, name='welcome'),
    
    # --- UPDATED: Using our custom login view to handle the tabs ---
    path('login/', views.custom_login, name='login'),
    
    path('logout/', auth_views.LogoutView.as_view(), name='logout'),
    path('dashboard/', views.home, name='home'),
    path('dispatch/', views.dispatch_user, name='dispatch_user'),
    
    # --- NEW: The route for the actual Admin Dashboard HTML page ---
    path('admin-dashboard/', views.admin_dashboard, name='admin_dashboard'),
    
    path('hand_tracking/', views.hand_tracking, name='hand_tracking'),
    path('video_feed/<int:exercise_id>/', views.video_feed, name='video_feed'),
    path('rep_count/<int:exercise_id>/', views.get_rep_count, name='get_rep_count'),
    path('interaction/', views.handle_interaction, name='handle_interaction'),
    
    # --- ADMIN API ENDPOINTS ---
    # Stats API
    path('api/admin/stats/', views.admin_stats_api, name='admin_stats_api'),
    
    # Patient CRUD API (one without ID, one with ID)
    path('api/admin/patients/', views.admin_patient_crud, name='admin_patient_crud_list'),
    path('api/admin/patients/<int:patient_id>/', views.admin_patient_crud, name='admin_patient_crud_detail'),
]
