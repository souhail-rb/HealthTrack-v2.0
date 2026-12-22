from django.urls import include, path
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
    
    # --- JSON API (web admin dashboard + mobile app) ---
    path('api/', include('tracker.api.urls')),
]
