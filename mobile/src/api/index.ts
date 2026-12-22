import { USE_MOCK_API } from '../config';
import type {
  ActivityType, AdminStats, BadgesResponse, ExerciseSession, FrameResult, LoginResponse, LoginRole,
  MeasurementInput, Overview, Patient, PatientInput, PatientSummary, Program, Tokens,
} from '../types';
import { client } from './client';
import { mockApi } from './mock';

export interface Api {
  login(username: string, password: string, role: LoginRole): Promise<LoginResponse>;
  forgotPassword(username: string): Promise<void>;
  /** Returns new tokens; the old ones stop working. */
  changePassword(current: string, next: string): Promise<Tokens>;
  overview(): Promise<Overview>;
  history(): Promise<ExerciseSession[]>;
  badges(): Promise<BadgesResponse>;
  /** Logs today's pain level, replacing an earlier one from today. */
  logPain(level: number): Promise<void>;
  reportShared(): Promise<void>;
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
  patientSummary(id: number): Promise<PatientSummary>;
  saveProgram(patientId: number, program: Program): Promise<void>;
  addNote(patientId: number, text: string): Promise<void>;
  deleteNote(id: number): Promise<void>;
  addMeasurement(patientId: number, input: MeasurementInput): Promise<void>;
  deleteMeasurement(id: number): Promise<void>;
}

const httpApi: Api = {
  login: async (username, password, role) =>
    (await client.post<LoginResponse>('/api/auth/login/', { username, password, login_role: role })).data,
  forgotPassword: async (username) => {
    await client.post('/api/auth/forgot-password/', { username });
  },
  changePassword: async (current, next) =>
    (await client.post<Tokens>('/api/auth/change-password/', { current_password: current, new_password: next })).data,
  overview: async () => (await client.get<Overview>('/api/patient/overview/')).data,
  history: async () =>
    (await client.get<{ sessions: ExerciseSession[] }>('/api/patient/history/')).data.sessions,
  badges: async () => (await client.get<BadgesResponse>('/api/patient/badges/')).data,
  logPain: async (level) => {
    await client.post('/api/patient/pain/', { pain_level: level });
  },
  reportShared: async () => {
    await client.post('/api/patient/reports/');
  },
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
  patientSummary: async (id) =>
    (await client.get<PatientSummary>(`/api/admin/patients/${id}/summary/`)).data,
  saveProgram: async (patientId, program) => {
    await client.put(`/api/admin/patients/${patientId}/program/`, program);
  },
  addNote: async (patientId, text) => {
    await client.post(`/api/admin/patients/${patientId}/notes/`, { text });
  },
  deleteNote: async (id) => {
    await client.delete(`/api/admin/notes/${id}/`);
  },
  addMeasurement: async (patientId, input) => {
    await client.post(`/api/admin/patients/${patientId}/measurements/`, input);
  },
  deleteMeasurement: async (id) => {
    await client.delete(`/api/admin/measurements/${id}/`);
  },
};

export const api: Api = USE_MOCK_API ? mockApi : httpApi;
