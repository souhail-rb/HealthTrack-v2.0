import { Activity, ShieldCheck, Timer, Users } from 'lucide-react-native';

import { api } from '../../api';
import { CategoryBarChart, TrendLineChart } from '../../components/charts';
import { KpiGrid } from '../../components/KpiGrid';
import { Screen } from '../../components/Screen';
import { Card, SectionTitle } from '../../components/ui';
import { useQuery } from '../../hooks/useQuery';
import { parseDay } from '../../utils/dates';

export function AdminOverviewScreen() {
  const { data, error, refreshing, refresh } = useQuery(api.adminStats);
  return (
    <Screen
      title="Admin Dashboard"
      subtitle="Platform usage and patient statistics"
      loaded={!!data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {data && (
        <>
          <KpiGrid
            items={[
              { label: 'Total Patients', value: data.total_patients.toLocaleString(), caption: 'registered', icon: Users, tone: 'accent' },
              { label: 'Total Exercises', value: data.total_exercises.toLocaleString(), caption: 'sessions recorded', icon: Activity, tone: 'gold' },
              { label: 'Avg Session Time', value: String(data.avg_session_minutes), unit: ' min', caption: 'per session', icon: Timer, tone: 'indigo' },
              { label: 'System Status', value: data.system_status, caption: 'API and database', icon: ShieldCheck, tone: 'warn' },
            ]}
          />
          <Card>
            <SectionTitle>Patient Growth</SectionTitle>
            <TrendLineChart
              summary="Total patients per month"
              points={data.patient_growth.map(({ month, count }) => ({
                label: parseDay(`${month}-01`).toLocaleDateString(undefined, { month: 'short' }),
                value: count,
              }))}
            />
          </Card>
          <Card>
            <SectionTitle>Exercise Distribution</SectionTitle>
            <CategoryBarChart points={data.exercise_distribution.map(({ name, count }) => ({ label: name, value: count }))} />
          </Card>
        </>
      )}
    </Screen>
  );
}
