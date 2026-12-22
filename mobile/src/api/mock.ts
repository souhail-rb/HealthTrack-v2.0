import { EXERCISES } from '../constants/exercises';
import type { ActivityType, Badge, ExerciseSession, Patient, PatientInput, ProgramExercise } from '../types';
import { addDays, dayKey } from '../utils/dates';
import type { Api } from './index';

/** In-memory stand-in for the Django server. Changes last until the app reloads. */

export const DEMO_ACCOUNTS = {
  patient: { username: 'sara', password: 'demo1234' },
  physician: { username: 'dr.idrissi', password: 'demo1234' },
} as const;

const PROGRAM: Pick<ProgramExercise, 'activity_type' | 'difficulty' | 'estimated_minutes' | 'sets' | 'target_reps'>[] = [
  { activity_type: 'OPEN_CLOSE', difficulty: 'Easy', estimated_minutes: 3, sets: 3, target_reps: 10 },
  { activity_type: 'PINCH', difficulty: 'Medium', estimated_minutes: 5, sets: 3, target_reps: 15 },
  { activity_type: 'SPREAD', difficulty: 'Medium', estimated_minutes: 4, sets: 2, target_reps: 12 },
  { activity_type: 'CURL', difficulty: 'Hard', estimated_minutes: 6, sets: 3, target_reps: 20 },
];

let nextId = 1;

function makeSession(activity: ActivityType, start: Date, ratio: number, minutes: number): ExerciseSession {
  const target = PROGRAM.find((p) => p.activity_type === activity)?.target_reps ?? 10;
  const reps = Math.round(target * ratio);
  return {
    id: nextId++,
    activity_type: activity,
    activity_name: EXERCISES[activity].name,
    start_time: start.toISOString(),
    duration_minutes: minutes,
    reps_count: reps,
    target_reps: target,
    is_completed: reps >= target,
    notes: null,
  };
}

function seedSessions(): ExerciseSession[] {
  const result: ExerciseSession[] = [];
  const activities = PROGRAM.map((p) => p.activity_type);
  for (let ago = 52; ago >= 1; ago--) {
    // Skips some days early on, then none: gives a 12-day streak and a rising trend.
    if (ago > 12 && (ago % 4 === 1 || ago === 13)) continue;
    const start = addDays(new Date(), -ago);
    start.setHours(8 + (ago % 3) * 5, 15, 0, 0);
    const perDay = ago > 28 ? 1 : 2;
    for (let n = 0; n < perDay; n++) {
      const activity = activities[(ago + n) % activities.length] ?? 'OPEN_CLOSE';
      const ratio = (ago + n) % 5 === 0 ? Math.max(0.4, 0.85 - ago / 100) : 1;
      result.push(makeSession(activity, new Date(start.getTime() + n * 600_000), ratio, 3 + (ago % 4)));
    }
  }
  const last = result.at(-1);
  if (last) last.notes = 'Great consistency this week. Focus on the pinch exercise and keep your wrist straight.';
  const now = Date.now();
  for (let n = 0; n < 3; n++) result.push(makeSession('OPEN_CLOSE', new Date(now - (4 - n) * 1000), 1, 3));
  result.push(makeSession('PINCH', new Date(now), 0.55, 2));
  return result;
}

const sessions = seedSessions();

const patients: Patient[] = [
  { id: 1, user_id: 2, username: 'sara', name: 'Sara Alami', age: 42, gender: 'Female', height: '165.00', weight: '61.50' },
  { id: 2, user_id: 3, username: 'omar', name: 'Omar Benali', age: 58, gender: 'Male', height: '178.00', weight: '82.00' },
  { id: 3, user_id: 4, username: 'lina', name: 'Lina Haddad', age: 35, gender: 'Female', height: '170.00', weight: '64.00' },
  { id: 4, user_id: null, username: null, name: 'Youssef Tazi', age: 67, gender: 'Male', height: '172.50', weight: '76.20' },
];

const wait = (ms = 250) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function reply<T>(value: T): Promise<T> {
  await wait();
  return JSON.parse(JSON.stringify(value)) as T; // callers must not share our objects
}

function findSession(id: number): ExerciseSession {
  const session = sessions.find((s) => s.id === id);
  if (!session) throw new Error('Session not found.');
  return session;
}

const isToday = (session: ExerciseSession) => dayKey(new Date(session.start_time)) === dayKey(new Date());

function setSessionReps(session: ExerciseSession, reps: number) {
  session.reps_count = reps;
  session.is_completed = reps >= session.target_reps;
}

function todaysExercises(): ProgramExercise[] {
  return PROGRAM.map((item) => {
    const today = sessions.filter((s) => s.activity_type === item.activity_type && isToday(s));
    const completed = Math.min(today.filter((s) => s.is_completed).length, item.sets);
    const open = today.find((s) => !s.is_completed);
    const done = Math.min(completed + (open ? open.reps_count / open.target_reps : 0), item.sets);
    return {
      ...item,
      name: EXERCISES[item.activity_type].name,
      completed_sets: completed,
      progress: done / item.sets,
      status: completed >= item.sets ? 'completed' : done > 0 ? 'in_progress' : 'not_started',
    };
  });
}

function streak(): number {
  const days = new Set(sessions.filter((s) => s.reps_count > 0).map((s) => dayKey(new Date(s.start_time))));
  let day = new Date();
  if (!days.has(dayKey(day))) day = addDays(day, -1);
  let count = 0;
  for (; days.has(dayKey(day)); day = addDays(day, -1)) count++;
  return count;
}

function badges(): Badge[] {
  const done = sessions.filter((s) => s.is_completed).length;
  const gripReps = sessions
    .filter((s) => s.activity_type === 'OPEN_CLOSE')
    .reduce((sum, s) => sum + s.reps_count, 0);
  const rows: [string, string, string, string, number | null, number][] = [
    ['on_fire', 'On Fire', '🔥', '7-day streak', streak(), 7],
    ['consistent', 'Consistent', '⚡', '30 sessions done', done, 30],
    ['first_week', 'First Week', '🏅', 'Complete week 1', 7, 7],
    ['grip_master', 'Grip Master', '💪', '500 grip reps', gripReps, 500],
    ['perfectionist', 'Perfectionist', '🎯', '100% on 5 days', 5, 5],
    ['early_bird', 'Early Bird', '🌅', '10 morning sessions', 10, 10],
    ['improver', 'Improver', '📈', '+10% grip in 4 weeks', null, 10],
    ['champion', 'Champion', '🏆', 'Complete 100 sessions', done, 100],
    ['diamond', 'Diamond', '💎', '30-day streak', streak(), 30],
    ['rocket', 'Rocket', '🚀', 'Finish program', null, 1],
    ['mindful', 'Mindful', '🧠', 'Log pain 14 days', null, 14],
    ['sharer', 'Sharer', '🤝', 'Share 5 reports', null, 5],
    ['night_owl', 'Night Owl', '🌙', '10 evening sessions', 6, 10],
    ['all_star', 'All-Star', '⭐', 'Perfect week', 4, 7],
    ['graduate', 'Graduate', '🎓', 'Level up 3 exercises', null, 3],
  ];
  return rows.map(([id, name, emoji, description, value, goal]) => ({
    id, name, emoji, description, goal,
    earned: value !== null && value >= goal,
    progress: Math.min(value ?? 0, goal),
    available: value !== null,
  }));
}

function checkUsername(username: string | undefined, ownId?: number) {
  if (username && patients.some((p) => p.username === username && p.id !== ownId)) {
    throw new Error('username: Username already exists');
  }
}

let framesInState = 0;

export const mockApi: Api = {
  async login(username, password, role) {
    await wait(500);
    const isStaff = username === DEMO_ACCOUNTS.physician.username;
    if ((!isStaff && username !== DEMO_ACCOUNTS.patient.username) || password !== 'demo1234') {
      throw new Error('No active account found with the given credentials');
    }
    if (isStaff !== (role === 'physician')) {
      throw new Error('Account type mismatch. Please select the correct tab.');
    }
    return {
      access: 'mock', refresh: 'mock',
      user: isStaff
        ? { id: 1, username, name: 'Dr. Idrissi', is_staff: true }
        : { id: 2, username, name: 'Sara Alami', is_staff: false },
    };
  },

  overview() {
    const now = new Date();
    const calendar = new Map<string, 'done' | 'partial'>();
    for (const session of sessions) {
      const start = new Date(session.start_time);
      if (start.getMonth() !== now.getMonth() || start.getFullYear() !== now.getFullYear()) continue;
      const key = dayKey(start);
      calendar.set(key, session.is_completed && calendar.get(key) !== 'partial' ? 'done' : 'partial');
    }
    const ratios = sessions.map((s) => Math.min(s.reps_count / s.target_reps, 1));
    return reply({
      patient: { id: 1, name: 'Sara Alami' },
      date: dayKey(now),
      recovery_week: 8,
      kpis: {
        sessions_done: sessions.filter((s) => s.is_completed).length,
        current_streak: streak(),
        avg_completion: Math.round((100 * ratios.reduce((a, b) => a + b, 0)) / ratios.length),
        total_reps: sessions.reduce((sum, s) => sum + s.reps_count, 0),
      },
      todays_exercises: todaysExercises(),
      calendar: [...calendar].map(([date, status]) => ({ date, status })),
      physician_notes: sessions.flatMap((s) =>
        s.notes ? [{ id: s.id, text: s.notes, date: dayKey(new Date(s.start_time)) }] : []),
      metrics: { grip_strength: 18, range_of_motion: 24, pain_level: 2 },
    });
  },

  history: () => reply([...sessions].reverse()),

  badges() {
    const all = badges();
    return reply({ badges: all, earned: all.filter((b) => b.earned).length, total: all.length });
  },

  startExercise(activity) {
    let session = sessions.find((s) => s.activity_type === activity && isToday(s) && !s.is_completed);
    if (!session) {
      session = makeSession(activity, new Date(), 0, 0);
      sessions.push(session);
    }
    framesInState = 0;
    return reply(session);
  },

  setReps(id, reps) {
    const session = findSession(id);
    setSessionReps(session, reps);
    return reply(session);
  },

  stopExercise(id, seconds) {
    const session = findSession(id);
    if (seconds > 0) session.duration_minutes += Math.max(1, Math.round(seconds / 60));
    return reply(session);
  },

  /** Ignores the image and pretends the hand changes state every few frames. */
  sendFrame(id, _image, state) {
    const session = findSession(id);
    const { rest, active } = EXERCISES[session.activity_type];
    let next = state || rest.state;
    let repCompleted = false;
    if (++framesInState >= 3) {
      framesInState = 0;
      repCompleted = next === active.state;
      next = repCompleted ? rest.state : active.state;
      if (repCompleted) setSessionReps(session, session.reps_count + 1);
    }
    return reply({
      hand_detected: true, state: next, rep_completed: repCompleted,
      reps_count: session.reps_count, target_reps: session.target_reps, is_completed: session.is_completed,
    });
  },

  adminStats() {
    const now = new Date();
    return reply({
      total_patients: patients.length,
      total_exercises: sessions.length,
      avg_session_minutes: 4.4,
      system_status: 'Demo',
      patient_growth: [0, 1, 1, 2, 3, patients.length].map((count, i) => ({
        month: dayKey(new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)).slice(0, 7), count,
      })),
      exercise_distribution: PROGRAM.map(({ activity_type }) => ({
        activity_type,
        name: EXERCISES[activity_type].name,
        count: sessions.filter((s) => s.activity_type === activity_type).length,
      })),
    });
  },

  patients: () => reply(patients),

  async createPatient({ password: _password, username, ...input }: PatientInput) {
    await wait();
    checkUsername(username);
    const id = Math.max(0, ...patients.map((p) => p.id)) + 1;
    patients.push({ ...input, id, user_id: username ? 100 + id : null, username: username ?? null });
  },

  async updatePatient(id, { password: _password, username, ...input }) {
    await wait();
    checkUsername(username, id);
    const patient = patients.find((p) => p.id === id);
    if (!patient) throw new Error('Patient not found');
    Object.assign(patient, input, username ? { username, user_id: patient.user_id ?? 100 + id } : {});
  },

  async deletePatient(id) {
    await wait();
    const index = patients.findIndex((p) => p.id === id);
    if (index >= 0) patients.splice(index, 1);
  },
};
