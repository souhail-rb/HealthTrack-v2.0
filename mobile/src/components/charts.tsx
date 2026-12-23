import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { fonts, Text } from './Text';
import { useTheme, useThemedStyles, type Colors } from '../context/ThemeContext';

export interface ChartPoint {
  label: string;
  /** null = no data for this point (not zero). */
  value: number | null;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface ChartProps {
  /** What the chart shows, for screen readers. */
  summary: string;
  points: ChartPoint[];
  unit?: string;
  max?: number;
}

const PLOT_HEIGHT = 160;
const TOP = 20; // room for a value above the tallest bar
const LEFT = 34; // y axis labels
const HEIGHT = TOP + PLOT_HEIGHT + 24;
const SECTIONS = 4;
const MAX_LABELS = 5;
const FONT_SIZE = 11;

/** Smallest round axis maximum that fits, divisible into whole-number sections. */
function axisMax(points: ChartPoint[]): number {
  const step = Math.max(...points.map((p) => p.value ?? 0), 1) / SECTIONS;
  const magnitude = 10 ** Math.floor(Math.log10(step));
  const nice = [1, 2, 5, 10].map((n) => n * magnitude).find((n) => n >= step) ?? step;
  return Math.ceil(nice) * SECTIONS;
}

/** A bar with rounded top corners and a square base. */
function barPath(x: number, y: number, width: number, height: number): string {
  'worklet';
  const r = Math.min(4, width / 2, height);
  return `M${x} ${y + height}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + height}Z`;
}

function linePath(positions: ({ x: number; y: number } | null)[]): string {
  let path = '';
  let drawing = false; // a missing point leaves a gap instead of a made-up value
  for (const position of positions) {
    if (position) path += `${drawing ? 'L' : 'M'}${position.x} ${position.y}`;
    drawing = position !== null;
  }
  return path;
}

function lineLength(positions: ({ x: number; y: number } | null)[]): number {
  let length = 0;
  positions.forEach((to, i) => {
    const from = positions[i - 1];
    if (from && to) length += Math.hypot(to.x - from.x, to.y - from.y);
  });
  return Math.max(length, 1);
}

/** Runs from 0 to 1 when the chart appears or switches to another period. */
function useReveal(trigger: string) {
  const reveal = useSharedValue(0);
  useEffect(() => {
    reveal.value = 0;
    reveal.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [trigger, reveal]);
  return reveal;
}

const BASE = TOP + PLOT_HEIGHT;

function Bar({ x, y, width, color, dimmed, reveal, delay }: {
  x: number; y: number; width: number; color: string; dimmed: boolean; reveal: SharedValue<number>; delay: number;
}) {
  const animated = useAnimatedProps(() => {
    // Bars rise one after another, all inside the same 0 to 1 run.
    const t = Math.min(Math.max((reveal.value - delay) / (1 - delay), 0), 1);
    const height = Math.max((BASE - y) * t, 0.01);
    return { d: barPath(x, BASE - height, width, height) };
  });
  return <AnimatedPath animatedProps={animated} fill={color} opacity={dimmed ? 0.4 : 1} />;
}

function TrendLine({ d, length, color, reveal }: { d: string; length: number; color: string; reveal: SharedValue<number> }) {
  const animated = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - reveal.value) }));
  return (
    <AnimatedPath
      animatedProps={animated} d={d} stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round"
      strokeDasharray={[length, length]} fill="none"
    />
  );
}

function Dot({ x, y, radius, color, ring, at, reveal }: {
  x: number; y: number; radius: number; color: string; ring: string | null; at: number; reveal: SharedValue<number>;
}) {
  const animated = useAnimatedProps(() => ({ opacity: reveal.value >= at ? 1 : 0 }));
  return (
    <AnimatedCircle animatedProps={animated} cx={x} cy={y} r={radius} fill={color} stroke={ring ?? color} strokeWidth={ring ? 2 : 0} />
  );
}

/** Fades the numbers in once the bars have mostly risen. */
function BarValues({ reveal, children }: { reveal: SharedValue<number>; children: ReactNode }) {
  const animated = useAnimatedProps(() => ({ opacity: Math.max((reveal.value - 0.8) / 0.2, 0) }));
  return <AnimatedG animatedProps={animated}>{children}</AnimatedG>;
}

function TimeChart({ kind, summary, points, unit = '', max }: ChartProps & { kind: 'bar' | 'line' }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  const top = max ?? axisMax(points);
  const slot = (width - LEFT) / points.length;
  const barWidth = Math.min(slot * 0.6, 32);
  const xOf = (index: number) => LEFT + slot * (index + 0.5);
  const yOf = (value: number) => TOP + PLOT_HEIGHT * (1 - Math.min(value / top, 1));
  const labelEvery = Math.ceil(points.length / MAX_LABELS);
  const describe = (point: ChartPoint) => `${point.label}: ${point.value === null ? 'no data' : point.value + unit}`;
  const selectedPoint = points.find((p) => p.label === selected);
  const reveal = useReveal(`${points.length}-${width > 0}`);
  const positions = points.map((p, i) => (p.value === null ? null : { x: xOf(i), y: yOf(p.value) }));

  return (
    <View>
      <Text style={styles.readout}>{selectedPoint ? describe(selectedPoint) : 'Tap the chart for exact values'}</Text>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${summary}. ${points.map(describe).join(', ')}`}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={styles.plot}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            {Array.from({ length: SECTIONS + 1 }, (_, i) => {
              const value = (top / SECTIONS) * i;
              return [
                <Line key={`g${i}`} x1={LEFT} x2={width} y1={yOf(value)} y2={yOf(value)} stroke={colors.border} strokeWidth={1} />,
                <SvgText key={`y${i}`} x={LEFT - 8} y={yOf(value) + 4} fontFamily={fonts.regular} fontSize={FONT_SIZE} fill={colors.textMuted} textAnchor="end">
                  {String(value)}
                </SvgText>,
              ];
            })}
            {kind === 'line' && (
              <TrendLine d={linePath(positions)} length={lineLength(positions)} color={colors.accent} reveal={reveal} />
            )}
            {points.map((point, i) => {
              if (!point.value && (kind === 'bar' || point.value === null)) return null;
              const y = yOf(point.value);
              return kind === 'bar' ? (
                <Bar
                  key={point.label} x={xOf(i) - barWidth / 2} y={y} width={barWidth} color={colors.accent}
                  dimmed={!!selectedPoint && selectedPoint !== point} reveal={reveal} delay={(0.4 * i) / points.length}
                />
              ) : (
                <Dot
                  key={point.label} x={xOf(i)} y={y} radius={selectedPoint === point ? 6 : slot < 16 ? 2.5 : 4}
                  color={colors.accent} ring={slot < 16 ? null : colors.surface} at={i / points.length} reveal={reveal}
                />
              );
            })}
            {kind === 'bar' && points.length <= 8 && <BarValues reveal={reveal}>{points.map((point, i) => (
              !!point.value && (
                <SvgText
                  key={point.label} x={xOf(i)} y={yOf(point.value) - 6} fontFamily={fonts.bold} fontSize={12}
                  fill={colors.text} textAnchor="middle"
                >
                  {String(point.value)}
                </SvgText>
              )
            ))}</BarValues>}
            {points.map((point, i) => (
              // Counted from the end so the most recent point is always labelled.
              (points.length - 1 - i) % labelEvery === 0 && (
                <SvgText
                  key={point.label} x={slot < 40 && i === points.length - 1 ? width : xOf(i)} y={HEIGHT - 6}
                  textAnchor={slot < 40 && i === points.length - 1 ? 'end' : 'middle'}
                  fontFamily={fonts.regular} fontSize={FONT_SIZE} fill={colors.textMuted}
                >
                  {point.label}
                </SvgText>
              )
            ))}
          </Svg>
        )}
        <View style={styles.touchLayer}>
          {points.map((point) => (
            <Pressable
              key={point.label}
              style={styles.touchColumn}
              onPress={() => setSelected(point.label === selected ? null : point.label)}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

export const WeeklyBarChart = (props: ChartProps) => <TimeChart kind="bar" {...props} />;
export const TrendLineChart = (props: ChartProps) => <TimeChart kind="line" {...props} />;

function CategoryBar({ percent, index }: { percent: number; index: number }) {
  const styles = useThemedStyles(createStyles);
  const width = useSharedValue(0);
  useEffect(() => {
    width.value = withDelay(index * 90, withTiming(percent, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [percent, index, width]);
  const animated = useAnimatedStyle(() => ({ width: `${width.value}%` }));
  return <Animated.View style={[styles.categoryBar, animated]} />;
}

/** Bar chart for categories, laid out sideways so long names stay readable. */
export function CategoryBarChart({ points }: { points: { label: string; value: number }[] }) {
  const styles = useThemedStyles(createStyles);
  const max = Math.max(...points.map((p) => p.value), 1);
  return (
    <View style={styles.categories}>
      {points.map(({ label, value }, i) => (
        <View key={label} accessible accessibilityLabel={`${label}: ${value}`}>
          <View style={styles.categoryRow}>
            <Text style={styles.categoryLabel}>{label}</Text>
            <Text style={styles.categoryValue}>{value.toLocaleString()}</Text>
          </View>
          <CategoryBar percent={(100 * value) / max} index={i} />
        </View>
      ))}
    </View>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  readout: { color: c.textMuted, fontSize: 13, marginTop: -6, marginBottom: 6 },
  plot: { height: HEIGHT },
  touchLayer: { position: 'absolute', top: 0, bottom: 0, right: 0, left: LEFT, flexDirection: 'row' },
  touchColumn: { flex: 1 },
  categories: { gap: 14 },
  categoryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  categoryLabel: { color: c.textMuted, fontSize: 13 },
  categoryValue: { color: c.text, fontSize: 13, fontWeight: '700' },
  categoryBar: {
    height: 14, backgroundColor: c.accent, borderTopRightRadius: 4, borderBottomRightRadius: 4,
  },
});
