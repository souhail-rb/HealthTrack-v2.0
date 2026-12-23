import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '../../api';
import { Appear, Pop, ProgressRing, Touchable } from '../../components/motion';
import { Screen } from '../../components/Screen';
import { ProgressBar } from '../../components/ui';
import { Text } from '../../components/Text';
import { useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useQuery } from '../../hooks/useQuery';
import type { Badge } from '../../types';

function BadgeCard({ badge, index }: { badge: Badge; index: number }) {
  const styles = useThemedStyles(createStyles);
  const [taps, setTaps] = useState(0);
  const status = badge.earned ? 'Earned' : `${badge.progress} / ${badge.goal}`;
  return (
    <Appear index={index} style={styles.cell}>
      <Touchable
        accessibilityLabel={`${badge.name}. ${badge.description}. ${status}`}
        onPress={() => setTaps((n) => n + 1)}
        style={[styles.badge, badge.earned && styles.earned]}
      >
        <Pop trigger={taps}>
          <ProgressRing value={badge.progress / badge.goal} size={78} thickness={6}>
            <Text style={[styles.emoji, !badge.earned && styles.locked]}>{badge.emoji}</Text>
          </ProgressRing>
        </Pop>
        <Text style={styles.name}>{badge.name}</Text>
        <Text style={styles.description}>{badge.description}</Text>
        <Text style={[styles.status, badge.earned && styles.statusEarned]}>{status}</Text>
      </Touchable>
    </Appear>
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
            {data.badges.map((badge, i) => <BadgeCard key={badge.id} badge={badge} index={i} />)}
          </View>
        </>
      )}
    </Screen>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  cell: { width: '48.5%' },
  badge: {
    flexGrow: 1, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 18,
    padding: 14, alignItems: 'center',
  },
  earned: { borderColor: c.accent, backgroundColor: c.accentDim },
  emoji: { fontSize: 32 },
  locked: { opacity: 0.35 },
  name: { color: c.text, fontSize: 15, fontWeight: '700', marginTop: 10 },
  description: { color: c.textMuted, fontSize: 12, textAlign: 'center', marginTop: 2 },
  status: { color: c.textMuted, fontSize: 12, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  statusEarned: { color: c.accent },
});
