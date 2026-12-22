import { StyleSheet, Text, View } from 'react-native';

import { api } from '../../api';
import { Screen } from '../../components/Screen';
import { ProgressBar } from '../../components/ui';
import { useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useQuery } from '../../hooks/useQuery';
import type { Badge } from '../../types';

function BadgeCard({ badge }: { badge: Badge }) {
  const styles = useThemedStyles(createStyles);
  const status = badge.earned ? 'Earned' : badge.available ? `${badge.progress} / ${badge.goal}` : 'Coming soon';
  return (
    <View accessible style={[styles.badge, badge.earned && styles.earned]}>
      <Text style={[styles.emoji, !badge.earned && styles.locked]}>{badge.emoji}</Text>
      <Text style={styles.name}>{badge.name}</Text>
      <Text style={styles.description}>{badge.description}</Text>
      <View style={styles.footer}>
        {!badge.earned && badge.available && <ProgressBar value={badge.progress / badge.goal} />}
        <Text style={[styles.status, badge.earned && styles.statusEarned]}>{status}</Text>
      </View>
    </View>
  );
}

export function BadgesScreen() {
  const styles = useThemedStyles(createStyles);
  const { data, error, refreshing, refresh } = useQuery(api.badges);
  return (
    <Screen
      title="Achievements"
      subtitle={data ? `${data.earned} / ${data.total} badges earned` : undefined}
      loaded={!!data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {data && (
        <>
          <ProgressBar value={data.earned / data.total} />
          <View style={styles.grid}>
            {data.badges.map((badge) => <BadgeCard key={badge.id} badge={badge} />)}
          </View>
        </>
      )}
    </Screen>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  badge: {
    width: '48.5%', backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 14,
    padding: 14, alignItems: 'center',
  },
  earned: { borderColor: c.accent, backgroundColor: c.accentDim },
  emoji: { fontSize: 32 },
  locked: { opacity: 0.35 },
  name: { color: c.text, fontSize: 15, fontWeight: '700', marginTop: 6 },
  description: { color: c.textMuted, fontSize: 12, textAlign: 'center', marginTop: 2 },
  footer: { alignSelf: 'stretch', marginTop: 'auto', paddingTop: 10, gap: 6 },
  status: { color: c.textMuted, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  statusEarned: { color: c.accent },
});
