import { useNavigation } from '@react-navigation/native';

import { api } from '../../api';
import { ExerciseCard } from '../../components/ExerciseCard';
import { Screen } from '../../components/Screen';
import { Banner } from '../../components/ui';
import { useQuery } from '../../hooks/useQuery';

export function ExercisesScreen() {
  const navigation = useNavigation();
  const { data, error, refreshing, refresh } = useQuery(api.overview);
  const exercises = data?.todays_exercises;
  const done = exercises?.filter((e) => e.status === 'completed').length;

  return (
    <Screen
      title="Exercises"
      subtitle={exercises && `${done} of ${exercises.length} completed today`}
      loaded={!!data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {exercises?.length === 0 && (
        <Banner tone="muted" message="Your physician has not assigned any exercises yet." />
      )}
      {exercises?.map((exercise) => (
        <ExerciseCard
          key={exercise.activity_type}
          exercise={exercise}
          onStart={() => navigation.navigate('Tracking', { exercise })}
        />
      ))}
    </Screen>
  );
}
