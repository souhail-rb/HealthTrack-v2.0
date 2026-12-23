import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '../api';
import { getErrorMessage } from '../api/client';
import { useThemedStyles, type Colors } from '../context/ThemeContext';
import type { Metric } from '../types';
import { Banner, Card, SectionTitle } from './ui';
import { Touchable } from './motion';
import { Text } from './Text';

const LEVELS = Array.from({ length: 11 }, (_, i) => i);

/** Daily pain check-in. Tapping another number later in the day corrects it. */
export function PainCard({ metric, today, onLogged }: {
  metric: Metric | null; today: string; onLogged: () => Promise<void>;
}) {
  const styles = useThemedStyles(createStyles);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const logged = metric?.date === today ? metric.value : null;
  const selected = saving ?? logged;

  const log = async (level: number) => {
    if (saving !== null) return;
    setSaving(level);
    setError(null);
    try {
      await api.logPain(level);
      await onLogged();
    } catch (e) {
      setError(getErrorMessage(e));
    }
    setSaving(null);
  };

  return (
    <Card>
      <SectionTitle>How is your pain today?</SectionTitle>
      <View style={styles.levels}>
        {LEVELS.map((level) => (
          <Touchable
            scaleTo={0.85}
            key={level}
            accessibilityRole="radio"
            accessibilityLabel={`Pain ${level} out of 10`}
            accessibilityState={{ checked: level === selected }}
            onPress={() => void log(level)}
            style={[styles.level, level === selected && styles.selected]}
          >
            <Text style={[styles.number, level === selected && styles.numberSelected]}>{level}</Text>
          </Touchable>
        ))}
      </View>
      <View style={styles.scale}>
        <Text style={styles.caption}>No pain</Text>
        <Text style={styles.caption}>{logged === null ? 'Tap a number' : `Logged: ${logged}/10`}</Text>
        <Text style={styles.caption}>Worst pain</Text>
      </View>
      {error && <Banner message={error} />}
    </Card>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  levels: { flexDirection: 'row', gap: 3 },
  level: {
    flex: 1, height: 44, borderRadius: 8, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center',
  },
  selected: { backgroundColor: c.accent },
  number: { color: c.text, fontSize: 14, fontWeight: '700' },
  numberSelected: { color: c.onAccent },
  scale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  caption: { color: c.textMuted, fontSize: 12 },
});
