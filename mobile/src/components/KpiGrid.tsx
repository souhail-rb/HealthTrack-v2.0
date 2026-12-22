import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme, useThemedStyles, type Colors } from '../context/ThemeContext';
import { toneColors, type Tone } from './ui';

export interface Kpi {
  label: string;
  value: string;
  unit?: string;
  caption: string;
  icon: LucideIcon;
  tone: Tone;
}

export function KpiGrid({ items }: { items: Kpi[] }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.grid}>
      {items.map(({ label, value, unit, caption, icon: Icon, tone }) => {
        const { color, background } = toneColors(colors, tone);
        return (
          <View key={label} accessible style={styles.card}>
            <View style={styles.top}>
              <Text style={styles.label}>{label}</Text>
              <View style={[styles.icon, { backgroundColor: background }]}>
                <Icon size={16} color={color} />
              </View>
            </View>
            <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
              {value}
              {unit && <Text style={styles.unit}>{unit}</Text>}
            </Text>
            <Text style={styles.caption}>{caption}</Text>
          </View>
        );
      })}
    </View>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    flexBasis: '45%', flexGrow: 1, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1,
    borderRadius: 14, padding: 14,
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  label: { flex: 1, color: c.textMuted, fontSize: 13, fontWeight: '600' },
  icon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  value: { color: c.text, fontSize: 28, fontWeight: '800', marginTop: 6, letterSpacing: -0.5 },
  unit: { color: c.textMuted, fontSize: 16, fontWeight: '600' },
  caption: { color: c.textMuted, fontSize: 12, marginTop: 2 },
});
