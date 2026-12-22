import type { ExerciseSession, Overview } from '../types';
import { weeklyProgress } from './progress';

/** Plain-text progress report for the system share sheet. */
export function buildReport(overview: Overview, history: ExerciseSession[]): string {
  const { kpis, metrics } = overview;
  const weeks = weeklyProgress(history, '4');
  const lines = [
    `HealthTrack progress report: ${overview.patient.name}`,
    `${new Date().toLocaleDateString()} · Week ${overview.recovery_week} of ${overview.program_weeks}`,
    '',
    `Sessions done: ${kpis.sessions_done}`,
    `Current streak: ${kpis.current_streak} days`,
    `Average completion: ${kpis.avg_completion}%`,
    `Total reps: ${kpis.total_reps}`,
    '',
    'Last 4 weeks (week starting: sessions, completion)',
    ...weeks.sessions.map(({ label, value }, i) => {
      const completion = weeks.completion[i]?.value;
      return `${label}: ${value}${completion == null ? '' : `, ${completion}%`}`;
    }),
  ];
  const measured = [
    metrics.grip_strength && `Grip strength: ${metrics.grip_strength.value} kg (first: ${metrics.grip_strength.baseline} kg)`,
    metrics.range_of_motion && `Range of motion: ${metrics.range_of_motion.value}° (first: ${metrics.range_of_motion.baseline}°)`,
    metrics.pain_level && `Pain: ${metrics.pain_level.value}/10 (first: ${metrics.pain_level.baseline}/10)`,
  ].filter((line) => line !== null);
  return [...lines, ...(measured.length ? ['', ...measured] : [])].join('\n');
}
