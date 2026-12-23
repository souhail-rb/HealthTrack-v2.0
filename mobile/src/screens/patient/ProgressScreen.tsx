import { Share2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Alert, Share, StyleSheet, View } from 'react-native';

import { api } from '../../api';
import { getErrorMessage } from '../../api/client';
import { WeeklyBarChart, TrendLineChart } from '../../components/charts';
import { MetricCards } from '../../components/MetricCards';
import { Screen } from '../../components/Screen';
import { Button, Card, SectionTitle, Segmented } from '../../components/ui';
import { Text } from '../../components/Text';
import { useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useQuery } from '../../hooks/useQuery';
import { weeklyProgress, type Timeframe } from '../../utils/progress';
import { buildReport } from '../../utils/report';

const TIMEFRAMES = [
  { value: '4', label: '4 Weeks' },
  { value: '8', label: '8 Weeks' },
  { value: 'all', label: 'All time' },
] as const;

const fetchProgress = async () => {
  const [overview, history] = await Promise.all([api.overview(), api.history()]);
  return { overview, history };
};

export function ProgressScreen() {
  const styles = useThemedStyles(createStyles);
  const [timeframe, setTimeframe] = useState<Timeframe>('4');
  const { data, error, refreshing, refresh } = useQuery(fetchProgress);
  const charts = useMemo(() => data && weeklyProgress(data.history, timeframe), [data, timeframe]);

  const share = async () => {
    if (!data) return;
    try {
      const result = await Share.share({ message: buildReport(data.overview, data.history) });
      if (result.action === Share.sharedAction) await api.reportShared(); // counts towards a badge
    } catch (e) {
      Alert.alert('Could not share the report', getErrorMessage(e));
    }
  };

  return (
    <Screen
      title="My Progress"
      subtitle={data ? `Week ${data.overview.recovery_week} of ${data.overview.program_weeks}` : undefined}
      loaded={!!data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {data && charts && (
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
            <MetricCards metrics={data.overview.metrics} />
          </View>
          <Button title="Share progress report" icon={Share2} variant="secondary" onPress={() => void share()} />
        </>
      )}
    </Screen>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  caption: { color: c.textMuted, fontSize: 13, marginTop: 2 },
});
