import { Check, Play } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useThemedStyles, type Colors } from '../context/ThemeContext';
import type { ProgramExercise } from '../types';
import { HandDemo } from './Hand';
import { Text } from './Text';
import { Button, Card, Pill, ProgressBar, type Tone } from './ui';

const DIFFICULTY_TONE: Record<ProgramExercise['difficulty'], Tone> = {
  Easy: 'accent',
  Medium: 'gold',
  Hard: 'danger',
};

export function ExerciseCard({ exercise, onStart }: { exercise: ProgramExercise; onStart: () => void }) {
  const styles = useThemedStyles(createStyles);
  const done = exercise.status === 'completed';
  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.tile}>
          <HandDemo activity={exercise.activity_type} size={66} still={done} />
        </View>
        <View style={styles.info}>
          <Text style={styles.name}>{exercise.name}</Text>
          <Text style={styles.meta}>
            {exercise.estimated_minutes} min · {exercise.sets} sets · {exercise.target_reps} reps per set
          </Text>
          <Pill label={exercise.difficulty} tone={DIFFICULTY_TONE[exercise.difficulty]} />
        </View>
      </View>
      <ProgressBar value={exercise.progress} />
      <View style={styles.bottom}>
        <Text style={styles.meta}>{exercise.completed_sets} of {exercise.sets} sets done</Text>
        {done ? (
          <Button title="Completed" icon={Check} variant="secondary" disabled onPress={onStart} />
        ) : (
          <Button title={exercise.status === 'in_progress' ? 'Resume' : 'Start'} icon={Play} onPress={onStart} />
        )}
      </View>
    </Card>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  card: { gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tile: {
    width: 82, height: 82, borderRadius: 16, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center',
  },
  info: { flex: 1, gap: 6 },
  name: { color: c.text, fontSize: 17, fontWeight: '700' },
  meta: { color: c.textMuted, fontSize: 13 },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
