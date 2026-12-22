import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Play, Plus, Square, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Button, IconButton, ProgressBar } from '../../components/ui';
import { USE_MOCK_API } from '../../config';
import { EXERCISES, nextMovement } from '../../constants/exercises';
import { useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useTracking } from '../../hooks/useTracking';
import type { RootStackParamList } from '../../navigation/types';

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
  const { phase, session, state, measurement, handDetected, error, start, stop, addRep } =
    useTracking(exercise.activity_type, camera, cameraReady);

  const running = phase === 'running';
  const reps = session?.reps_count ?? 0;
  const target = session?.target_reps ?? exercise.target_reps;
  const finished = phase === 'idle' && !!session?.is_completed;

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

  let status = 'READY';
  if (finished) status = 'SET COMPLETE';
  else if (running) status = handDetected && state ? state.toUpperCase() : 'SHOW YOUR HAND';

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text accessibilityRole="header" style={styles.title}>{exercise.name}</Text>
          <Text style={styles.instruction}>{definition.instruction}</Text>
        </View>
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
              <Text style={styles.permissionText}>
                HealthTrack counts your reps by watching your hand. Frames are sent to your HealthTrack
                server and are not saved there.
              </Text>
              <Button title="Allow camera" onPress={askForCamera} />
            </View>
          )
        )}
        <View style={styles.stateBadge}>
          <View style={[styles.dot, running && handDetected && styles.dotActive]} />
          <Text accessibilityLiveRegion="polite" style={styles.stateText}>{status}</Text>
        </View>
      </View>

      {running && (
        <View style={styles.movement}>
          <Text style={styles.prompt}>{handDetected ? movement.prompt : 'Hold your whole hand in view, palm to the camera'}</Text>
          <ProgressBar value={handDetected ? movement.progress : 0} tone="gold" />
        </View>
      )}
      {USE_MOCK_API && <Banner tone="gold" message="Demo mode: these reps are simulated, not read from the camera." />}
      {(error ?? cameraError) && <Banner message={error ?? cameraError ?? ''} />}

      <View style={styles.counter}>
        <Text style={styles.reps} accessibilityLabel={`${reps} of ${target} reps`}>
          {reps}
          <Text style={styles.target}> / {target} reps</Text>
        </Text>
        <ProgressBar value={reps / target} />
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
        ) : (
          <>
            {finished && (
              <Button title="Done" variant="secondary" style={styles.control} onPress={() => navigation.goBack()} />
            )}
            <Button
              title={finished ? 'Next set' : 'Start'} icon={Play} style={styles.control}
              loading={phase === 'starting'} onPress={() => void start()}
            />
          </>
        )}
      </View>
    </View>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background, paddingHorizontal: 16, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  headerText: { flex: 1 },
  title: { color: c.text, fontSize: 22, fontWeight: '800' },
  instruction: { color: c.textMuted, fontSize: 14, lineHeight: 20, marginTop: 2 },
  preview: { flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: c.surface2, justifyContent: 'center' },
  permission: { padding: 24, gap: 16 },
  permissionText: { color: c.text, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  // Fixed colours: this sits on the camera image in both themes.
  stateBadge: {
    position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8,
  },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#8A97A8' },
  dotActive: { backgroundColor: '#00E5C3' },
  stateText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', letterSpacing: 0.6 },
  movement: { gap: 8 },
  prompt: { color: c.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  counter: { gap: 10 },
  reps: { color: c.text, fontSize: 52, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
  target: { color: c.textMuted, fontSize: 20, fontWeight: '600' },
  controls: { flexDirection: 'row', gap: 12 },
  control: { flex: 1 },
});
