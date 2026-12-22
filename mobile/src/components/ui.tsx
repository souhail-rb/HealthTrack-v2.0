import { Minus, Plus, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';

import { useTheme, useThemedStyles, type Colors } from '../context/ThemeContext';

export type Tone = 'accent' | 'gold' | 'indigo' | 'warn' | 'danger' | 'muted';

export function toneColors(colors: Colors, tone: Tone): { color: string; background: string } {
  switch (tone) {
    case 'accent': return { color: colors.accent, background: colors.accentDim };
    case 'gold': return { color: colors.gold, background: colors.goldDim };
    case 'indigo': return { color: colors.indigo, background: colors.indigoDim };
    case 'warn': return { color: colors.warn, background: colors.warnDim };
    case 'danger': return { color: colors.danger, background: colors.dangerDim };
    case 'muted': return { color: colors.textMuted, background: colors.surface2 };
  }
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useThemedStyles(createStyles);
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.sectionRow}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{children}</Text>
      {action}
    </View>
  );
}

export function Pill({ label, tone }: { label: string; tone: Tone }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { color, background } = toneColors(colors, tone);
  return (
    <View style={[styles.pill, { backgroundColor: background }]}>
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

export function ProgressBar({ value, tone = 'accent' }: { value: number; tone?: Tone }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const percent = Math.round(Math.min(Math.max(value, 0), 1) * 100);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={styles.track}
    >
      <View style={[styles.fill, { width: `${percent}%`, backgroundColor: toneColors(colors, tone).color }]} />
    </View>
  );
}

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ title, onPress, variant = 'primary', icon: Icon, loading, disabled, style }: ButtonProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const color = { primary: colors.onAccent, secondary: colors.text, danger: colors.danger }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, styles[variant], pressed && styles.pressed, inactive && styles.disabled, style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={color} /> : Icon && <Icon size={18} color={color} />}
      <Text style={[styles.buttonText, { color }]}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon: Icon, label, onPress, tone = 'muted' }: {
  icon: LucideIcon; label: string; onPress: () => void; tone?: Tone;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { color, background } = toneColors(colors, tone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: background }, pressed && styles.pressed]}
    >
      <Icon size={18} color={color} />
    </Pressable>
  );
}

interface FieldProps extends TextInputProps {
  label: string;
  error?: string;
}

export function Field({ label, error, style, ...props }: FieldProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, !!error && { borderColor: colors.danger }, style]}
        {...props}
      />
      {error && <Text style={styles.fieldError}>{error}</Text>}
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: {
  options: readonly { value: T; label: string }[]; value: T | null; onChange: (value: T) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View accessibilityRole="tablist" style={styles.segmented}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stepper({ label, value, min, max, onChange }: {
  label: string; value: number; min: number; max: number; onChange: (value: number) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <IconButton icon={Minus} label={`Decrease ${label}`} onPress={() => onChange(Math.max(min, value - 1))} />
      <Text accessibilityLiveRegion="polite" style={styles.stepperValue}>{value}</Text>
      <IconButton icon={Plus} label={`Increase ${label}`} onPress={() => onChange(Math.min(max, value + 1))} />
    </View>
  );
}

export function Banner({ message, tone = 'danger' }: { message: string; tone?: Tone }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { color, background } = toneColors(colors, tone);
  return (
    <View accessibilityLiveRegion="polite" style={[styles.banner, { backgroundColor: background }]}>
      <Text style={[styles.bannerText, { color }]}>{message}</Text>
    </View>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  card: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 14, padding: 16 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { color: c.text, fontSize: 17, fontWeight: '700' },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '600' },
  track: { height: 6, borderRadius: 3, backgroundColor: c.surface2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  button: {
    minHeight: 48, borderRadius: 10, paddingHorizontal: 16, borderWidth: 1, borderColor: 'transparent',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  primary: { backgroundColor: c.accent },
  secondary: { backgroundColor: c.surface2, borderColor: c.border },
  danger: { backgroundColor: c.dangerDim },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  iconButton: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  field: { marginBottom: 14 },
  label: { color: c.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2,
    color: c.text, paddingHorizontal: 14, fontSize: 16,
  },
  fieldError: { color: c.danger, fontSize: 12, marginTop: 4 },
  segmented: { flexDirection: 'row', backgroundColor: c.surface2, borderRadius: 10, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segmentSelected: { backgroundColor: c.accent },
  segmentText: { color: c.textMuted, fontSize: 14, fontWeight: '600' },
  segmentTextSelected: { color: c.onAccent },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepperLabel: { flex: 1, color: c.textMuted, fontSize: 14, fontWeight: '600' },
  stepperValue: {
    minWidth: 38, color: c.text, fontSize: 17, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'],
  },
  banner: { borderRadius: 10, padding: 12 },
  bannerText: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
});
