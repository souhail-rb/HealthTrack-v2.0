import type { ChartPoint } from '../components/charts';
import type { ExerciseSession } from '../types';
import { addDays, dayKey, formatShortDate, startOfWeek } from './dates';

export type Timeframe = '4' | '8' | 'all';

/** Sessions per week and average completion per week, oldest first, ending this week. */
export function weeklyProgress(history: ExerciseSession[], timeframe: Timeframe) {
  const buckets = new Map<string, number[]>();
  let earliest = new Date();
  for (const session of history) {
    const start = new Date(session.start_time);
    if (start < earliest) earliest = start;
    const ratio = session.target_reps > 0 ? Math.min(session.reps_count / session.target_reps, 1) : 0;
    const key = dayKey(startOfWeek(start));
    buckets.set(key, [...(buckets.get(key) ?? []), ratio]);
  }

  const lastWeek = startOfWeek(new Date());
  let week = addDays(lastWeek, -7 * ((timeframe === '8' ? 8 : 4) - 1));
  if (timeframe === 'all' && startOfWeek(earliest) < week) week = startOfWeek(earliest);

  const sessions: ChartPoint[] = [];
  const completion: ChartPoint[] = [];
  for (; week <= lastWeek; week = addDays(week, 7)) {
    const ratios = buckets.get(dayKey(week)) ?? [];
    const label = formatShortDate(week);
    sessions.push({ label, value: ratios.length });
    completion.push({
      label,
      value: ratios.length ? Math.round((100 * ratios.reduce((a, b) => a + b, 0)) / ratios.length) : null,
    });
  }
  return { sessions, completion };
}
