import { useNavigation } from '@react-navigation/native';
import { Check, Flame, Percent, Repeat } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { api } from '../../api';
import { ExerciseCard } from '../../components/ExerciseCard';
import { KpiGrid } from '../../components/KpiGrid';
import { PainCard } from '../../components/PainCard';
import { Screen } from '../../components/Screen';
import { StreakCalendar } from '../../components/StreakCalendar';
import { TodayCard } from '../../components/TodayCard';
import { Card, SectionTitle } from '../../components/ui';
import { Text } from '../../components/Text';
import { useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useQuery } from '../../hooks/useQuery';
import { formatShortDate, parseDay } from '../../utils/dates';

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  return hour < 18 ? 'Good afternoon' : 'Good evening';
}

export function OverviewScreen() {
  const styles = useThemedStyles(createStyles);
  const navigation = useNavigation();
  const { data, error, refreshing, refresh } = useQuery(api.overview);
  const today = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <Screen
      title={data ? `${greeting()}, ${data.patient.name.split(' ')[0]}` : greeting()}
      subtitle={data ? `${today} · Week ${data.recovery_week} of ${data.program_weeks}` : today}
      loaded={!!data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {data && (
        <>
          <TodayCard
            exercises={data.todays_exercises}
            onStart={(exercise) => navigation.navigate('Tracking', { exercise })}
          />

          <KpiGrid
            items={[
              { label: 'Sessions Done', value: data.kpis.sessions_done, caption: 'completed sets', icon: Check, tone: 'accent' },
              { label: 'Current Streak', value: data.kpis.current_streak, caption: 'days in a row', icon: Flame, tone: 'gold' },
              { label: 'Avg. Completion', value: data.kpis.avg_completion, unit: '%', caption: 'of target reps', icon: Percent, tone: 'indigo' },
              { label: 'Total Reps', value: data.kpis.total_reps, caption: 'all time', icon: Repeat, tone: 'warn' },
            ]}
          />

          <PainCard metric={data.metrics.pain_level} today={data.date} onLogged={refresh} />

          <View>
            <SectionTitle
              action={
                <Pressable
                  accessibilityRole="link"
                  hitSlop={10}
                  onPress={() => navigation.navigate('PatientTabs', { screen: 'Exercises' })}
                >
                  <Text style={styles.link}>View all</Text>
                </Pressable>
              }
            >
              {"Today's Exercises"}
            </SectionTitle>
            <View style={styles.list}>
              {data.todays_exercises.length === 0 && (
                <Card><Text style={styles.note}>Your physician has not assigned any exercises yet.</Text></Card>
              )}
              {data.todays_exercises.map((exercise) => (
                <ExerciseCard
                  key={exercise.activity_type}
                  exercise={exercise}
                  onStart={() => navigation.navigate('Tracking', { exercise })}
                />
              ))}
            </View>
          </View>

          <Card>
            <SectionTitle>
              {new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </SectionTitle>
            <StreakCalendar days={data.calendar} />
          </Card>

          <Card>
            <SectionTitle>Physician Notes</SectionTitle>
            {data.physician_notes.length === 0 ? (
              <Text style={styles.note}>No notes yet.</Text>
            ) : (
              <View style={styles.list}>
                {data.physician_notes.map((note) => (
                  <View key={note.id}>
                    <Text style={styles.note}>{note.text}</Text>
                    <Text style={styles.noteDate}>{note.author} · {formatShortDate(parseDay(note.date))}</Text>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  list: { gap: 12 },
  link: { color: c.accent, fontSize: 14, fontWeight: '600' },
  note: { color: c.textMuted, fontSize: 14, lineHeight: 21 },
  noteDate: { color: c.accent, fontSize: 12, fontWeight: '600', marginTop: 6 },
});
