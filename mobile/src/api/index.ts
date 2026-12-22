import { USE_MOCK_API } from '../config';
import type {
  ActivityType, AdminStats, BadgesResponse, ExerciseSession, FrameResult, LoginResponse, LoginRole,
  Overview, Patient, PatientInput,
} from '../types';
import { client } from './client';
import { mockApi } from './mock';

export interface Api {
  login(username: string, password: string, role: LoginRole): Promise<LoginResponse>;
  overview(): Promise<Overview>;
  history(): Promise<ExerciseSession[]>;
  badges(): Promise<BadgesResponse>;
  /** Starts a set, or returns today's unfinished one. */
  startExercise(activity: ActivityType): Promise<ExerciseSession>;
  setReps(id: number, reps: number): Promise<ExerciseSession>;
  stopExercise(id: number, seconds: number): Promise<ExerciseSession>;
  /** Sends one base64 JPEG to the server's hand tracker, with the last state it returned. */
  sendFrame(id: number, image: string, state: string): Promise<FrameResult>;
  adminStats(): Promise<AdminStats>;
  patients(): Promise<Patient[]>;
  createPatient(input: PatientInput): Promise<void>;
  updatePatient(id: number, input: PatientInput): Promise<void>;
  deletePatient(id: number): Promise<void>;
}

const httpApi: Api = {
  login: async (username, password, role) =>
    (await client.post<LoginResponse>('/api/auth/login/', { username, password, login_role: role })).data,
  overview: async () => (await client.get<Overview>('/api/patient/overview/')).data,
  history: async () =>
    (await client.get<{ sessions: ExerciseSession[] }>('/api/patient/history/')).data.sessions,
  badges: async () => (await client.get<BadgesResponse>('/api/patient/badges/')).data,
  startExercise: async (activity) =>
    (await client.post<ExerciseSession>('/api/exercises/start/', { activity_type: activity })).data,
  setReps: async (id, reps) =>
    (await client.patch<ExerciseSession>(`/api/exercises/${id}/reps/`, { reps_count: reps })).data,
  stopExercise: async (id, seconds) =>
    (await client.post<ExerciseSession>(`/api/exercises/${id}/stop/`, { duration_seconds: seconds })).data,
  sendFrame: async (id, image, state) =>
    (await client.post<FrameResult>(`/api/exercises/${id}/frame/`, { image, state })).data,
  adminStats: async () => (await client.get<{ stats: AdminStats }>('/api/admin/stats/')).data.stats,
  patients: async () => (await client.get<{ patients: Patient[] }>('/api/admin/patients/')).data.patients,
  createPatient: async (input) => {
    await client.post('/api/admin/patients/', input);
  },
  updatePatient: async (id, input) => {
    await client.put(`/api/admin/patients/${id}/`, input);
  },
  deletePatient: async (id) => {
    await client.delete(`/api/admin/patients/${id}/`);
  },
};

export const api: Api = USE_MOCK_API ? mockApi : httpApi;
