import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Check, Play, Plus, Square, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSequence, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HandDemo, LiveHand } from '../../components/Hand';
import { Confetti, Pop, ProgressRing } from '../../components/motion';
import { Text } from '../../components/Text';
import { Banner, Button, IconButton, ProgressBar } from '../../components/ui';
import { USE_MOCK_API } from '../../config';
import { EXERCISES, nextMovement } from '../../constants/exercises';
import { useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useTracking } from '../../hooks/useTracking';
import type { RootStackParamList } from '../../navigation/types';

const COUNTDOWN_FROM = 3;

/** Smallest offered size that is still sharp enough for hand detection; small frames upload faster. */
function pickPictureSize(sizes: string[]): string | undefined {
  return sizes
    .map((size) => ({ size, sides: size.split('x').map(Number) }))
    .filter(({ sides }) => sides.length === 2 && Math.min(...sides) >= 480)
    .sort((a, b) => Math.max(...a.sides) - Math.max(...b.sides))[0]?.size;
}

export function TrackingScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'Tracking'>) {
  const { exercise } = route.params;
  const definition = EXERCISES[exercise.activity_type];
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [pictureSize, setPictureSize] = useState<string>();
  const [countdown, setCountdown] = useState<number | null>(null);
  const { phase, session, state, measurement, landmarks, handDetected, error, start, stop, addRep } =
    useTracking(exercise.activity_type, camera, cameraReady);

  const running = phase === 'running';
  const reps = session?.reps_count ?? 0;
  const target = session?.target_reps ?? exercise.target_reps;
  const finished = phase === 'idle' && countdown === null && !!session?.is_completed;
  const waiting = phase === 'idle' && countdown === null && !finished;

  // Gives the patient time to get their hand into view.
  useEffect(() => {
    if (countdown === null) return;
    const timer = setTimeout(() => {
      if (countdown > 1) {
        Haptics.selectionAsync().catch(() => {});
        setCountdown(countdown - 1);
      } else {
        setCountdown(null);
        void start();
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [countdown, start]);

  const onCameraReady = async () => {
    try {
      setPictureSize(pickPictureSize((await camera.current?.getAvailablePictureSizesAsync()) ?? []));
    } catch {
      // Keep the default size: slower uploads, but tracking still works.
    }
    setCameraReady(true);
  };

  const askForCamera = () => {
    if (permission?.canAskAgain) void requestPermission();
    else void Linking.openSettings();
  };

  const movement = nextMovement(exercise.activity_type, state, measurement);
  const visible = running && handDetected;

  let status = 'READY';
  if (finished) status = 'SET COMPLETE';
  else if (countdown !== null) status = 'GET READY';
  else if (running) status = handDetected && state ? state.toUpperCase() : 'SHOW YOUR HAND';

  let headline = definition.instruction;
  if (finished) headline = 'Nicely done. Shake your hand loose before the next one.';
  else if (running) headline = handDetected ? movement.prompt : 'Hold your whole hand in view, palm to the camera';

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 14 }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{exercise.name}</Text>
        <IconButton icon={X} label="Close" onPress={() => navigation.goBack()} />
      </View>

      <View style={styles.preview}>
        {permission?.granted ? (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="front"
            animateShutter={false}
            pictureSize={pictureSize}
            onCameraReady={() => void onCameraReady()}
            onMountError={(event) => setCameraError(event.message)}
          />
        ) : (
          permission && (
            <View style={styles.permission}>
              <HandDemo activity={exercise.activity_type} size={120} />
              <Text style={styles.permissionText}>
                HealthTrack counts your reps by watching your hand. Photos go to your HealthTrack
                server and are not saved there.
              </Text>
              <Button title="Allow camera" onPress={askForCamera} />
            </View>
          )
        )}

        {permission?.granted && (waiting || countdown !== null) && (
          <Animated.View entering={FadeIn} exiting={FadeOut} pointerEvents="none" style={styles.scrim}>
            {countdown === null ? (
              <HandDemo activity={exercise.activity_type} size={210} color="#F0F4F8" tipColor="#00E5C3" />
            ) : (
              <Animated.View key={countdown} entering={ZoomIn.duration(260)}>
                <Text accessibilityLiveRegion="assertive" style={styles.countdown}>{countdown}</Text>
              </Animated.View>
            )}
          </Animated.View>
        )}

        {finished && (
          <Animated.View entering={FadeIn} pointerEvents="none" style={styles.scrim}>
            <Animated.View entering={ZoomIn.springify().damping(11).stiffness(170)} style={styles.medal}>
              <Check size={64} color="#0A0D12" strokeWidth={3} />
            </Animated.View>
            <Text style={styles.medalText}>{target} reps</Text>
          </Animated.View>
        )}

        <RepFlash reps={reps} active={running} />

        <View style={styles.stateBadge}>
          <View style={[styles.dot, visible && styles.dotActive]} />
          <Text accessibilityLiveRegion="polite" style={styles.stateText}>{status}</Text>
        </View>
        {visible && landmarks && (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.live}>
            <LiveHand landmarks={landmarks} size={104} />
          </Animated.View>
        )}
      </View>

      {USE_MOCK_API && <Banner tone="gold" message="Demo mode: these reps are simulated, not read from the camera." />}
      {(error ?? cameraError) && <Banner message={error ?? cameraError ?? ''} />}

      <View style={styles.panel}>
        <Pop trigger={reps}>
          <View accessible accessibilityLabel={`${reps} of ${target} reps`}>
            <ProgressRing value={reps / target} size={118} thickness={10}>
              <Text style={styles.reps}>{reps}</Text>
              <Text style={styles.target}>of {target}</Text>
            </ProgressRing>
          </View>
        </Pop>
        <View style={styles.guide}>
          <Text style={styles.prompt}>{headline}</Text>
          {running && <ProgressBar value={handDetected ? movement.progress : 0} tone="gold" />}
        </View>
      </View>

      <View style={styles.controls}>
        {running || phase === 'stopping' ? (
          <>
            <Button
              title="Add rep" icon={Plus} variant="secondary" style={styles.control} disabled={!running}
              onPress={() => void addRep()}
            />
            <Button
              title="Stop" icon={Square} variant="danger" style={styles.control} loading={phase === 'stopping'}
              onPress={() => void stop()}
            />
          </>
        ) : countdown !== null ? (
          <Button title="Cancel" variant="secondary" style={styles.control} onPress={() => setCountdown(null)} />
        ) : (
          <>
            {finished && (
              <Button title="Done" variant="secondary" style={styles.control} onPress={() => navigation.goBack()} />
            )}
            <Button
              title={finished ? 'Next set' : 'Start'} icon={Play} style={styles.control}
              loading={phase === 'starting'} onPress={() => setCountdown(COUNTDOWN_FROM)}
            />
          </>
        )}
      </View>

      {finished && <Confetti />}
    </View>
  );
}

/** Lights up the camera frame when a rep is counted, visible from across the room. */
function RepFlash({ reps, active }: { reps: number; active: boolean }) {
  const styles = useThemedStyles(createStyles);
  const glow = useSharedValue(0);
  const previous = useRef(reps);
  useEffect(() => {
    const counted = active && reps > previous.current;
    previous.current = reps;
    if (counted) glow.value = withSequence(withTiming(1, { duration: 80 }), withTiming(0, { duration: 520 }));
  }, [reps, active, glow]);
  const animated = useAnimatedStyle(() => ({ opacity: glow.value }));
  return <Animated.View pointerEvents="none" style={[styles.flash, animated]} />;
}

// Everything on top of the camera uses fixed colours: the picture looks the same in both themes.
const createStyles = (c: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background, paddingHorizontal: 16, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, color: c.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  preview: { flex: 1, borderRadius: 28, overflow: 'hidden', backgroundColor: c.surface2, justifyContent: 'center' },
  permission: { padding: 24, gap: 16, alignItems: 'center' },
  permissionText: { color: c.text, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  scrim: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,13,18,0.55)', alignItems: 'center', justifyContent: 'center',
  },
  countdown: { color: '#FFFFFF', fontSize: 128, fontWeight: '700', lineHeight: 150 },
  medal: {
    width: 124, height: 124, borderRadius: 62, backgroundColor: '#00E5C3', alignItems: 'center', justifyContent: 'center',
  },
  medalText: { color: '#FFFFFF', fontSize: 28, fontWeight: '700', marginTop: 18 },
  flash: { ...StyleSheet.absoluteFill, borderRadius: 28, borderWidth: 7, borderColor: '#00E5C3' },
  stateBadge: {
    position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(10,13,18,0.72)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9,
  },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#8A97A8' },
  dotActive: { backgroundColor: '#00E5C3' },
  stateText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', letterSpacing: 0.6 },
  live: {
    position: 'absolute', right: 14, bottom: 14, width: 122, height: 122, borderRadius: 24, overflow: 'hidden',
    backgroundColor: 'rgba(10,13,18,0.72)', alignItems: 'center', justifyContent: 'center',
  },
  panel: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  reps: { color: c.text, fontSize: 40, fontWeight: '700', lineHeight: 46, letterSpacing: -1 },
  target: { color: c.textMuted, fontSize: 13, fontWeight: '600' },
  guide: { flex: 1, gap: 12 },
  prompt: { color: c.text, fontSize: 19, fontWeight: '700', lineHeight: 25 },
  controls: { flexDirection: 'row', gap: 12 },
  control: { flex: 1 },
});
