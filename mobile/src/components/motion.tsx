import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing, FadeInDown, interpolate, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay,
  withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '../context/ThemeContext';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Slides content up into place; siblings follow one another by `index`. */
export function Appear({ index = 0, children, style }: {
  index?: number; children: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 60).duration(420).easing(Easing.out(Easing.cubic))} style={style}>
      {children}
    </Animated.View>
  );
}

type TouchableProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scaleTo?: number };

/** A pressable that gives under the finger, with a light tap on release. */
export function Touchable({ style, scaleTo = 0.96, onPress, onPressIn, onPressOut, ...props }: TouchableProps) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...props}
      onPressIn={(event) => {
        scale.value = withTiming(scaleTo, { duration: 90 });
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.value = withSpring(1, { damping: 14, stiffness: 320 });
        onPressOut?.(event);
      }}
      onPress={(event) => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.(event);
      }}
      style={[style, animated]}
    />
  );
}

/** Counts from the previous number to the new one. */
export function useCountUp(target: number, duration = 900): number {
  const [shown, setShown] = useState(0);
  const latest = useRef(0);
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    const from = latest.current;
    const began = Date.now();
    let frame = 0;
    const step = () => {
      const t = reducedMotion ? 1 : Math.min((Date.now() - began) / duration, 1);
      const value = from + (target - from) * (1 - (1 - t) ** 3);
      latest.current = t === 1 ? target : value;
      setShown(latest.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, reducedMotion]);
  return shown;
}

/** Circular progress with content in the middle. */
export function ProgressRing({ value, size, thickness = 10, color, trackColor, children }: {
  value: number; size: number; thickness?: number; color?: string; trackColor?: string; children?: ReactNode;
}) {
  const { colors } = useTheme();
  const radius = (size - thickness) / 2;
  const length = 2 * Math.PI * radius;
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(Math.min(Math.max(value, 0), 1), { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [value, progress]);
  const arc = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - progress.value),
    opacity: progress.value > 0.002 ? 1 : 0, // a round cap would still leave a dot at zero
  }));
  const circle = { cx: size / 2, cy: size / 2, r: radius, strokeWidth: thickness, fill: 'none' } as const;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle {...circle} stroke={trackColor ?? colors.surface2} />
        <AnimatedCircle
          {...circle} animatedProps={arc} stroke={color ?? colors.accent} strokeLinecap="round" strokeDasharray={[length, length]}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

/** Grey placeholder that breathes while content loads. */
export function Placeholder({ height, style }: { height: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.45, { duration: 750, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ height, borderRadius: 18, backgroundColor: colors.surface }, style, animated]} />;
}

/** Pops its children each time `trigger` changes, but not on first render. */
export function Pop({ trigger, children }: { trigger: number; children: ReactNode }) {
  const scale = useSharedValue(1);
  const previous = useRef(trigger);
  useEffect(() => {
    if (previous.current === trigger) return;
    previous.current = trigger;
    scale.value = withSequence(withTiming(1.28, { duration: 90 }), withSpring(1, { damping: 9, stiffness: 240 }));
  }, [trigger, scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={animated}>{children}</Animated.View>;
}

interface Piece {
  x: number;
  delay: number;
  drift: number;
  spin: number;
  size: number;
  color: string;
}

function ConfettiPiece({ piece, height }: { piece: Piece; height: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(piece.delay, withTiming(1, { duration: 2200, easing: Easing.in(Easing.quad) }));
  }, [piece.delay, t]);
  const animated = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.03, 0.8, 1], [0, 1, 1, 0]),
    transform: [
      { translateX: Math.sin(t.value * 7 + piece.x) * piece.drift },
      { translateY: t.value * height },
      { rotate: `${t.value * piece.spin}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        styles.piece, { left: piece.x, width: piece.size, height: piece.size * 1.8, backgroundColor: piece.color }, animated,
      ]}
    />
  );
}

/** One burst of falling confetti over the whole screen. Mount it to fire it. */
export function Confetti() {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [pieces] = useState<Piece[]>(() => {
    const palette = [colors.accent, colors.gold, colors.indigo, colors.warn];
    return Array.from({ length: 36 }, (_, i) => ({
      x: Math.random() * width,
      delay: Math.random() * 500,
      drift: 12 + Math.random() * 26,
      spin: (Math.random() - 0.5) * 1400,
      size: 6 + Math.random() * 5,
      color: palette[i % palette.length] ?? colors.accent,
    }));
  });
  if (reducedMotion) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((piece, i) => <ConfettiPiece key={i} piece={piece} height={height} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  piece: { position: 'absolute', top: -20, borderRadius: 2 },
});
