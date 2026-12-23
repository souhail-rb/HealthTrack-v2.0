import { Play } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTheme, useThemedStyles, type Colors } from '../context/ThemeContext';
import type { ProgramExercise } from '../types';
import { HandDemo } from './Hand';
import { ProgressRing } from './motion';
import { Text } from './Text';
import { Button, Card } from './ui';

/** Today's goal at a glance: a ring for the day's sets around the next exercise's movement. */
export function TodayCard({ exercises, onStart }: {
  exercises: ProgramExercise[]; onStart: (exercise: ProgramExercise) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const total = exercises.reduce((sum, e) => sum + e.sets, 0);
  const done = exercises.reduce((sum, e) => sum + e.completed_sets, 0);
  // Something already started comes before something new.
  const next = exercises.find((e) => e.status === 'in_progress') ?? exercises.find((e) => e.status === 'not_started');
  if (total === 0) return null;

  return (
    <Card style={styles.card}>
      <View accessible accessibilityLabel={`${done} of ${total} sets done today`}>
        <ProgressRing value={done / total} size={136} thickness={11} trackColor={colors.surface2}>
          <HandDemo activity={next?.activity_type ?? 'OPEN_CLOSE'} size={92} still={!next} />
        </ProgressRing>
      </View>
      <View style={styles.side}>
        <Text style={styles.count}>
          {done}<Text style={styles.total}> / {total} sets</Text>
        </Text>
        <Text style={styles.next}>
          {next ? `${next.status === 'in_progress' ? 'Continue with' : 'Next up:'} ${next.name}` : 'All done for today. Rest your hand.'}
        </Text>
        {next && <Button title={next.status === 'in_progress' ? 'Continue' : 'Begin'} icon={Play} onPress={() => onStart(next)} style={styles.button} />}
      </View>
    </Card>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 18, borderRadius: 24, padding: 18 },
  side: { flex: 1, gap: 4 },
  count: { color: c.text, fontSize: 34, fontWeight: '700', letterSpacing: -1 },
  total: { color: c.textMuted, fontSize: 16, fontWeight: '600', letterSpacing: 0 },
  next: { color: c.textMuted, fontSize: 14, lineHeight: 20 },
  button: { marginTop: 10, alignSelf: 'flex-start', minHeight: 44 },
});
