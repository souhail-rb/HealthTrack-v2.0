/** YYYY-MM-DD in the device's own time zone. */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

/** Midnight on the Monday of the date's week. */
export function startOfWeek(date: Date): Date {
  const monday = addDays(date, -((date.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

/** Parses YYYY-MM-DD as a local date (new Date() would read it as UTC). */
export function parseDay(key: string): Date {
  const [year = 0, month = 1, day = 1] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export const formatShortDate = (date: Date) =>
  date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
