import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useThemedStyles, type Colors } from '../context/ThemeContext';
import type { CalendarDay } from '../types';
import { dayKey } from '../utils/dates';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function StreakCalendar({ days }: { days: CalendarDay[] }) {
  const styles = useThemedStyles(createStyles);
  const now = new Date();
  const today = dayKey(now);
  const statuses = new Map(days.map((d) => [d.date, d.status]));
  const offset = (new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 6) % 7; // Monday first
  const count = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: count }, (_, i) => new Date(now.getFullYear(), now.getMonth(), i + 1)),
  ];

  return (
    <View>
      <View style={styles.grid}>
        {WEEKDAYS.map((label, i) => (
          <View key={i} style={styles.cell}><Text style={styles.weekday}>{label}</Text></View>
        ))}
        {cells.map((date, i) => {
          if (!date) return <View key={i} style={styles.cell} />;
          const key = dayKey(date);
          const status = statuses.get(key);
          return (
            <View key={i} style={styles.cell}>
              <View
                accessible
                accessibilityLabel={`${date.toLocaleDateString()}: ${status ?? 'no session'}`}
                style={[styles.day, status && styles[status], key === today && styles.today]}
              >
                <Text style={[styles.number, status === 'done' && styles.numberDone]}>{date.getDate()}</Text>
              </View>
            </View>
          );
        })}
      </View>
      <View style={styles.legend}>
        <View style={[styles.swatch, styles.done]} /><Text style={styles.legendText}>Completed</Text>
        <View style={[styles.swatch, styles.partial]} /><Text style={styles.legendText}>Partial</Text>
      </View>
    </View>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3 },
  weekday: { color: c.textMuted, fontSize: 12, fontWeight: '600' },
  day: {
    width: 32, height: 32, borderRadius: 8, borderWidth: 1.5, borderColor: 'transparent',
    backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center',
  },
  done: { backgroundColor: c.accent },
  partial: { backgroundColor: c.accentDim, borderColor: c.accent, borderStyle: 'dashed' },
  today: { borderColor: c.text, borderStyle: 'solid' },
  number: { color: c.text, fontSize: 12, fontWeight: '600' },
  numberDone: { color: c.onAccent },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  swatch: { width: 12, height: 12, borderRadius: 3, borderWidth: 1, borderColor: 'transparent' },
  legendText: { color: c.textMuted, fontSize: 12, marginRight: 10 },
});
