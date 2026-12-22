import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '../../api';
import { WeeklyBarChart, TrendLineChart } from '../../components/charts';
import { Screen } from '../../components/Screen';
import { Card, ProgressBar, SectionTitle, Segmented, type Tone } from '../../components/ui';
import { useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useQuery } from '../../hooks/useQuery';
import { weeklyProgress, type Timeframe } from '../../utils/progress';

const TIMEFRAMES = [
  { value: '4', label: '4 Weeks' },
  { value: '8', label: '8 Weeks' },
  { value: 'all', label: 'All time' },
] as const;

const fetchProgress = async () => {
  const [overview, history] = await Promise.all([api.overview(), api.history()]);
  return { overview, history };
};

const signed = (value: number, unit: string) => `${value > 0 ? '+' : ''}${value}${unit}`;

export function ProgressScreen() {
  const styles = useThemedStyles(createStyles);
  const [timeframe, setTimeframe] = useState<Timeframe>('4');
  const { data, error, refreshing, refresh } = useQuery(fetchProgress);
  const charts = useMemo(() => data && weeklyProgress(data.history, timeframe), [data, timeframe]);
  const metrics = data?.overview.metrics;

  return (
    <Screen
      title="My Progress"
      subtitle={data ? `Week ${data.overview.recovery_week} of recovery` : undefined}
      loaded={!!data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {charts && metrics && (
        <>
          <Segmented options={TIMEFRAMES} value={timeframe} onChange={setTimeframe} />
          <Card>
            <SectionTitle>Sessions per Week</SectionTitle>
            <WeeklyBarChart summary="Sessions per week" points={charts.sessions} />
          </Card>
          <Card>
            <SectionTitle>Completion Rate %</SectionTitle>
            {charts.completion.some((p) => p.value !== null) ? (
              <TrendLineChart summary="Completion rate per week" points={charts.completion} unit="%" max={100} />
            ) : (
              <Text style={styles.caption}>No sessions in this period.</Text>
            )}
          </Card>
          <View>
            <SectionTitle>Strength Metrics</SectionTitle>
            <View style={styles.metrics}>
              <Metric
                label="Grip Strength" tone="accent" caption="vs. baseline" value={metrics.grip_strength} max={25}
                format={(v) => signed(v, '%')}
              />
              <Metric
                label="Range of Motion" tone="indigo" caption="flexion improvement" value={metrics.range_of_motion}
                max={30} format={(v) => signed(v, '°')}
              />
              <Metric
                label="Pain Level" tone="warn" caption="0 is no pain" value={metrics.pain_level} max={10}
                format={(v) => `${v}/10`}
              />
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

function Metric({ label, value, max, format, caption, tone }: {
  label: string; value: number | null; max: number; format: (value: number) => string; caption: string; tone: Tone;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <Card style={styles.metric}>
      <View style={styles.metricRow}>
        <View>
          <Text style={styles.metricLabel}>{label}</Text>
          <Text style={styles.caption}>{value === null ? 'Not measured yet' : caption}</Text>
        </View>
        <Text style={styles.metricValue}>{value === null ? '–' : format(value)}</Text>
      </View>
      {value !== null && <ProgressBar value={value / max} tone={tone} />}
    </Card>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  metrics: { gap: 12 },
  metric: { gap: 12 },
  metricRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metricLabel: { color: c.text, fontSize: 15, fontWeight: '700' },
  metricValue: { color: c.text, fontSize: 26, fontWeight: '800' },
  caption: { color: c.textMuted, fontSize: 13, marginTop: 2 },
});
