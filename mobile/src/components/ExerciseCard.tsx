import { Check, Play } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { useThemedStyles, type Colors } from '../context/ThemeContext';
import type { ProgramExercise } from '../types';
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
        <Text style={styles.name}>{exercise.name}</Text>
        <Pill label={exercise.difficulty} tone={DIFFICULTY_TONE[exercise.difficulty]} />
      </View>
      <Text style={styles.meta}>
        {exercise.estimated_minutes} min · {exercise.sets} sets · {exercise.target_reps} reps per set
      </Text>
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
  card: { gap: 12 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { flex: 1, color: c.text, fontSize: 17, fontWeight: '700' },
  meta: { color: c.textMuted, fontSize: 13 },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
