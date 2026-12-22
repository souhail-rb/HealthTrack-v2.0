// Mirrors the JSON returned by tracker/api/ in the Django project.

export type ActivityType = 'OPEN_CLOSE' | 'PINCH' | 'SPREAD' | 'CURL';
export type LoginRole = 'patient' | 'physician';

export interface User {
  id: number;
  username: string;
  name: string;
  is_staff: boolean;
}

export interface Tokens {
  access: string;
  refresh: string;
}

export interface LoginResponse extends Tokens {
  user: User;
}

/** One `Exercise` row: a single set performed by a patient. */
export interface ExerciseSession {
  id: number;
  activity_type: ActivityType;
  activity_name: string;
  start_time: string;
  duration_minutes: number;
  reps_count: number;
  target_reps: number;
  is_completed: boolean;
  notes: string | null;
}

export interface ProgramExercise {
  activity_type: ActivityType;
  name: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  estimated_minutes: number;
  sets: number;
  target_reps: number;
  completed_sets: number;
  /** 0 to 1, across all of today's sets. */
  progress: number;
  status: 'not_started' | 'in_progress' | 'completed';
}

export interface CalendarDay {
  date: string;
  status: 'done' | 'partial';
}

export interface Overview {
  patient: { id: number; name: string };
  date: string;
  recovery_week: number;
  kpis: {
    sessions_done: number;
    current_streak: number;
    avg_completion: number;
    total_reps: number;
  };
  todays_exercises: ProgramExercise[];
  calendar: CalendarDay[];
  physician_notes: { id: number; text: string; date: string }[];
  /** null = never measured. */
  metrics: {
    grip_strength: number | null;
    range_of_motion: number | null;
    pain_level: number | null;
  };
}

export interface Badge {
  id: string;
  name: string;
  emoji: string;
  description: string;
  earned: boolean;
  progress: number;
  goal: number;
  /** false when the data this badge depends on is not recorded yet. */
  available: boolean;
}

export interface BadgesResponse {
  badges: Badge[];
  earned: number;
  total: number;
}

export interface FrameResult {
  hand_detected: boolean;
  state: string;
  rep_completed: boolean;
  reps_count: number;
  target_reps: number;
  is_completed: boolean;
}

export interface AdminStats {
  total_patients: number;
  total_exercises: number;
  avg_session_minutes: number;
  system_status: string;
  patient_growth: { month: string; count: number }[];
  exercise_distribution: { activity_type: ActivityType; name: string; count: number }[];
}

export interface Patient {
  id: number;
  user_id: number | null;
  username: string | null;
  name: string;
  age: number;
  gender: string;
  /** cm / kg. Django serialises decimals as strings. */
  height: string;
  weight: string;
}

export interface PatientInput {
  name: string;
  age: number;
  gender: string;
  height: string;
  weight: string;
  username?: string;
  password?: string;
}
