import { useIsFocused } from '@react-navigation/native';
import { useEffect, useMemo } from 'react';
import Animated, {
  Easing, useAnimatedProps, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '../context/ThemeContext';
import type { ActivityType } from '../types';
import { blend, bonesPath, fitLandmarks, handPose, palmPath, tipsPath, type HandPoints } from '../utils/hand';

const AnimatedPath = Animated.createAnimatedComponent(Path);

function HandDrawing({ points, size, color, tipColor }: {
  points: SharedValue<HandPoints>; size: number; color: string; tipColor: string;
}) {
  const palm = useAnimatedProps(() => ({ d: palmPath(points.value) }));
  const bones = useAnimatedProps(() => ({ d: bonesPath(points.value) }));
  const tips = useAnimatedProps(() => ({ d: tipsPath(points.value, 4.2) }));
  return (
    <Svg width={size} height={size} viewBox="1 3 96 96" pointerEvents="none">
      <AnimatedPath
        animatedProps={palm} fill={tipColor} fillOpacity={0.22} stroke={tipColor} strokeOpacity={0.22}
        strokeWidth={9} strokeLinejoin="round"
      />
      <AnimatedPath animatedProps={bones} stroke={color} strokeWidth={4.6} strokeLinecap="round" fill="none" />
      <AnimatedPath animatedProps={tips} fill={tipColor} />
    </Svg>
  );
}

/** Loops the movement of an exercise. `still` shows the active pose without moving. */
export function HandDemo({ activity, size, still = false, color, tipColor }: {
  activity: ActivityType; size: number; still?: boolean; color?: string; tipColor?: string;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const focused = useIsFocused(); // hidden tabs stay mounted; no need to animate them
  const moving = !still && !reducedMotion && focused;
  const t = useSharedValue(0);

  useEffect(() => {
    if (!moving) {
      t.value = activity === 'SPREAD' ? 1 : 0.45; // recognisable at a glance
      return;
    }
    const ease = { duration: 800, easing: Easing.inOut(Easing.cubic) };
    t.value = 0;
    t.value = withRepeat(
      withSequence(withDelay(500, withTiming(1, ease)), withDelay(400, withTiming(0, ease))), -1,
    );
  }, [activity, moving, t]);

  const points = useDerivedValue(() => handPose(activity, t.value), [activity]);
  return <HandDrawing points={points} size={size} color={color ?? colors.text} tipColor={tipColor ?? colors.accent} />;
}

/** Draws the hand as the tracker last saw it, gliding between frames. */
export function LiveHand({ landmarks, size }: { landmarks: [number, number][]; size: number }) {
  const fitted = useMemo(() => fitLandmarks(landmarks), [landmarks]);
  const from = useSharedValue<HandPoints>(fitted ?? handPose('OPEN_CLOSE', 0));
  const to = useSharedValue<HandPoints>(fitted ?? handPose('OPEN_CLOSE', 0));
  const t = useSharedValue(1);

  useEffect(() => {
    if (!fitted) return;
    from.value = blend(from.value, to.value, t.value); // start from wherever it is now
    to.value = fitted;
    t.value = 0;
    t.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) });
  }, [fitted, from, t, to]);

  const points = useDerivedValue(() => blend(from.value, to.value, t.value));
  return <HandDrawing points={points} size={size} color="#F0F4F8" tipColor="#00E5C3" />;
}
