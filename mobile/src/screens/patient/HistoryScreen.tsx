import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../api';
import { LoadState, ScreenHeader } from '../../components/Screen';
import { Card, Pill } from '../../components/ui';
import { useTheme, useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useQuery } from '../../hooks/useQuery';
import type { ExerciseSession } from '../../types';

function StatusPill({ session }: { session: ExerciseSession }) {
  if (session.is_completed) return <Pill label="Completed" tone="accent" />;
  return session.reps_count > 0 ? <Pill label="Partial" tone="gold" /> : <Pill label="Skipped" tone="muted" />;
}

function SessionRow({ session }: { session: ExerciseSession }) {
  const styles = useThemedStyles(createStyles);
  const start = new Date(session.start_time);
  return (
    <Card style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.name}>{session.activity_name}</Text>
        <Text style={styles.meta}>
          {start.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
          {' · '}
          {start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
        </Text>
        <Text style={styles.meta}>
          {session.reps_count}/{session.target_reps} reps · {session.duration_minutes} min
        </Text>
      </View>
      <StatusPill session={session} />
    </Card>
  );
}

export function HistoryScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const { data, error, refreshing, refresh } = useQuery(api.history);

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: top + 12 }]}
      data={data ?? []}
      keyExtractor={(session) => String(session.id)}
      renderItem={({ item }) => <SessionRow session={item} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <ScreenHeader title="History" subtitle={data ? `${data.length} sessions` : undefined} />
          <LoadState loaded={!!data} error={error} onRetry={refresh} />
        </View>
      }
      ListEmptyComponent={
        data ? <Text style={styles.empty}>No sessions yet. Start an exercise to see it here.</Text> : undefined
      }
    />
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  header: { gap: 12, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  rowText: { flex: 1, gap: 3 },
  name: { color: c.text, fontSize: 15, fontWeight: '700' },
  meta: { color: c.textMuted, fontSize: 13 },
  empty: { color: c.textMuted, fontSize: 15, textAlign: 'center', paddingVertical: 48 },
});
