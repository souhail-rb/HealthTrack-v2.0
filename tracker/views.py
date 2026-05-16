from django.shortcuts import render, redirect
from django.http import StreamingHttpResponse, JsonResponse
from django.views.generic import ListView
from django.utils import timezone
from django.contrib.auth.decorators import login_required
from django.contrib.admin.views.decorators import staff_member_required
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib import messages

import json
import cv2
import mediapipe as mp

from .models import Exercise, Patient
from .camera import VideoCamera

# ==========================================
# ADMIN DASHBOARD & API VIEWS
# ==========================================

@staff_member_required
def admin_dashboard(request):
    """Renders the HTML page for the admin dashboard."""
    return render(request, 'tracker/admin_dashboard.html')

@staff_member_required
@require_http_methods(["GET"])
def admin_stats_api(request):
    """Returns high-level statistics for the dashboard visualization."""
    stats = {
        'total_patients': Patient.objects.count(),
        'total_exercises': Exercise.objects.count(),
    }
    return JsonResponse({'stats': stats})

@staff_member_required
@csrf_exempt # Note: In production, handle CSRF tokens in your JS fetch instead of exempting
def admin_patient_crud(request, patient_id=None):
    """Handles GET (List/Retrieve), POST (Create), PUT (Update), and DELETE for Patients."""
    
    if request.method == 'GET':
        if patient_id:
            patient = Patient.objects.filter(id=patient_id).values().first()
            return JsonResponse({'patient': patient}) if patient else JsonResponse({'error': 'Not found'}, status=404)
        
        patients = list(Patient.objects.values())
        return JsonResponse({'patients': patients})

    elif request.method == 'POST':
        try:
            data = json.loads(request.body)

            # Create the auth user if username and password are provided
            username = data.get('username')
            password = data.get('password')
            new_user = None
            if username and password:
                if User.objects.filter(username=username).exists():
                    return JsonResponse({'error': 'Username already exists'}, status=400)
                new_user = User.objects.create_user(username=username, password=password)

            new_patient = Patient.objects.create(
                user=new_user,
                name=data.get('name'),
                age=data.get('age'),
                gender=data.get('gender', ''),
                height=data.get('height'), 
                weight=data.get('weight')
            )
            return JsonResponse({'message': 'Created successfully', 'id': new_patient.id}, status=201)
        except Exception as e:
            return JsonResponse({'error': str(e)}, status=400)

    elif request.method == 'PUT':
        if not patient_id:
            return JsonResponse({'error': 'Patient ID required for update'}, status=400)
        try:
            data = json.loads(request.body)
            
            patient = Patient.objects.get(id=patient_id)
            username = data.pop('username', None)
            password = data.pop('password', None)
            
            if patient.user:
                if username and username != patient.user.username:
                    if User.objects.filter(username=username).exists():
                        return JsonResponse({'error': 'Username already exists'}, status=400)
                    patient.user.username = username
                if password: 
                    patient.user.set_password(password)
                if username or password:
                    patient.user.save()
                    
            Patient.objects.filter(id=patient_id).update(**data)
            return JsonResponse({'message': 'Updated successfully'})
        except Exception as e:
            return JsonResponse({'error': str(e)}, status=400)

    elif request.method == 'DELETE':
        if not patient_id:
            return JsonResponse({'error': 'Patient ID required for deletion'}, status=400)
        
        patient = Patient.objects.filter(id=patient_id).first()
        if patient:
            user = patient.user
            patient.delete()
            if user: 
                user.delete()
            return JsonResponse({'message': 'Deleted successfully'})
        return JsonResponse({'error': 'Patient not found'}, status=404)


# ==========================================
# STANDARD APP VIEWS
# ==========================================

def welcome(request):
    return render(request, 'tracker/home.html')

@login_required
def home(request):
    if hasattr(request.user, 'patient'):
        exercises = request.user.patient.exercises.all().order_by('-start_time')
    else:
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

@login_required
def handle_interaction(request):
    if request.method == 'POST':
        data = json.loads(request.body)
        action = data.get('action')

        if action == 'start':
            activity_type = data.get('activity_type', 'OPEN_CLOSE')
            target_reps = data.get('target_reps', 10)
            exercise = Exercise.objects.create(activity_type=activity_type, target_reps=target_reps)
            
            if hasattr(request.user, 'patient'):
                request.user.patient.exercises.add(exercise)
                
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
