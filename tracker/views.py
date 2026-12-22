from django.shortcuts import render, redirect
from django.http import StreamingHttpResponse, JsonResponse
from django.views.generic import ListView
from django.utils import timezone
from django.contrib.auth.decorators import login_required
from django.contrib.admin.views.decorators import staff_member_required
from django.contrib.auth import authenticate, login, logout
from django.contrib import messages

import json
import cv2
import mediapipe as mp

from .models import Exercise, Patient
from .camera import VideoCamera

# ==========================================
# ADMIN DASHBOARD VIEW (its API lives in tracker/api/)
# ==========================================

@staff_member_required
def admin_dashboard(request):
    """Renders the HTML page for the admin dashboard."""
    return render(request, 'tracker/admin_dashboard.html')

# ==========================================
# STANDARD APP VIEWS
# ==========================================

def welcome(request):
    return render(request, 'tracker/home.html')

@login_required
def home(request):
    exercises = Exercise.objects.all().order_by('-start_time')
    context = {
        'mp_version': mp.__version__,
        'cv2_version': cv2.__version__,
        'exercises': exercises,
    }
    return render(request, 'tracker/dashboard.html', context)

class PatientListView(ListView):
    model = Patient
    template_name = 'tracker/patient_list.html'
    context_object_name = 'patients'

# ==========================================
# CAMERA & TRACKING VIEWS
# ==========================================

def gen(camera):
    while True:
        frame = camera.get_frame()
        if frame:
            yield (b'--frame\r\n'
                   b'Content-Type: image/jpeg\r\n\r\n' + frame + b'\r\n\r\n')
        else:
            break

def video_feed(request, exercise_id):
    return StreamingHttpResponse(gen(VideoCamera(exercise_id=exercise_id)),
                                 content_type='multipart/x-mixed-replace; boundary=frame')

def hand_tracking(request):
    return render(request, 'tracker/hand_tracking.html')

def get_rep_count(request, exercise_id):
    try:
        exercise = Exercise.objects.get(pk=exercise_id)
        return JsonResponse({'status': 'success', 'rep_count': exercise.reps_count})
    except Exercise.DoesNotExist:
        return JsonResponse({'status': 'error', 'message': 'Exercise not found'}, status=404)

def handle_interaction(request):
    if request.method == 'POST':
        data = json.loads(request.body)
        action = data.get('action')

        if action == 'start':
            activity_type = data.get('activity_type', 'OPEN_CLOSE')
            patient = Patient.objects.filter(user=request.user).first() if request.user.is_authenticated else None
            assignment = patient and patient.assignments.filter(activity_type=activity_type, is_active=True).first()
            exercise = Exercise.objects.create(
                activity_type=activity_type,
                target_reps=assignment.target_reps if assignment else 10,
            )
            if patient:
                patient.exercises.add(exercise)  # so it also counts in the mobile app
            print(f"Started exercise {exercise.id}")
            return JsonResponse({'status': 'success', 'exercise_id': exercise.id})

        elif action == 'stop':
            exercise_id = data.get('exercise_id')
            if not exercise_id:
                return JsonResponse({'status': 'error', 'message': 'exercise_id not provided'}, status=400)
            try:
                exercise = Exercise.objects.get(pk=exercise_id)
                duration = timezone.now() - exercise.start_time
                exercise.duration_minutes = int(duration.total_seconds() / 60)
                exercise.save()
                print(f"Stopped exercise {exercise.id}. Reps: {exercise.reps_count}, Duration: {exercise.duration_minutes} mins")
                return JsonResponse({'status': 'success', 'message': f'Exercise {exercise.id} stopped.'})
            except Exercise.DoesNotExist:
                return JsonResponse({'status': 'error', 'message': 'Exercise not found'}, status=404)

    return JsonResponse({'status': 'error'}, status=400)


# ==========================================
# AUTHENTICATION & ROUTING VIEWS
# ==========================================

def custom_login(request):
    if request.method == 'POST':
        u = request.POST.get('username')
        p = request.POST.get('password')
        role_requested = request.POST.get('login_role', 'patient')
        
        user = authenticate(request, username=u, password=p)
        
        if user is not None:
            login(request, user)
            
            if role_requested == 'physician' and user.is_staff:
                return redirect('tracker:admin_dashboard') 
                
            elif role_requested == 'patient' and not user.is_staff:
                return redirect('tracker:home') 
                
            else:
                messages.error(request, "Account type mismatch. Please select the correct tab.")
                logout(request)
                return redirect('tracker:login')
                
        else:
            messages.error(request, "Invalid username or password. Please try again.")
            return redirect('tracker:login')

    return render(request, 'tracker/login.html')

@login_required
def dispatch_user(request):
    """Fallback redirect just in case users hit a raw login redirect"""
    if request.user.is_staff:
        return redirect('tracker:admin_dashboard')
    return redirect('tracker:home')
