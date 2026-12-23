import { StyleSheet, View } from 'react-native';

import { useThemedStyles, type Colors } from '../context/ThemeContext';
import type { Metric, Metrics } from '../types';
import { formatShortDate, parseDay } from '../utils/dates';
import { Card } from './ui';
import { Text } from './Text';

const signed = (value: number, unit: string) => `${value > 0 ? '+' : ''}${value}${unit}`;

function MetricCard({ label, metric, format, change }: {
  label: string; metric: Metric | null; format: (value: number) => string; change: (metric: Metric) => string;
}) {
  const styles = useThemedStyles(createStyles);
  let caption = 'Not measured yet';
  if (metric) {
    caption = metric.count > 1
      ? `${change(metric)} since first measurement`
      : 'First measurement';
    caption += ` · ${formatShortDate(parseDay(metric.date))}`;
  }
  return (
    <Card style={styles.card}>
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.caption}>{caption}</Text>
      </View>
      <Text style={styles.value}>{metric ? format(metric.value) : '–'}</Text>
    </Card>
  );
}

export function MetricCards({ metrics }: { metrics: Metrics }) {
  return (
    <View style={{ gap: 12 }}>
      <MetricCard
        label="Grip Strength" metric={metrics.grip_strength} format={(v) => `${v} kg`}
        change={({ value, baseline }) =>
          baseline > 0 ? signed(Math.round((100 * (value - baseline)) / baseline), '%') : signed(value, ' kg')}
      />
      <MetricCard
        label="Range of Motion" metric={metrics.range_of_motion} format={(v) => `${v}°`}
        change={({ value, baseline }) => signed(value - baseline, '°')}
      />
      <MetricCard
        label="Pain Level" metric={metrics.pain_level} format={(v) => `${v}/10`}
        change={({ value, baseline }) => signed(value - baseline, '')}
      />
    </View>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1 },
  label: { color: c.text, fontSize: 15, fontWeight: '700' },
  caption: { color: c.textMuted, fontSize: 13, marginTop: 2 },
  value: { color: c.text, fontSize: 24, fontWeight: '700' },
});
