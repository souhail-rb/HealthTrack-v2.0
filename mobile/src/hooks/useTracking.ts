import type { CameraView } from 'expo-camera';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { AppState } from 'react-native';

import { api } from '../api';
import { getErrorMessage } from '../api/client';
import { USE_MOCK_API } from '../config';
import type { ActivityType, ExerciseSession } from '../types';

type Phase = 'idle' | 'starting' | 'running' | 'stopping';

/** Fast movement blurs a photo now and then; only report the hand as lost after this many in a row. */
const MAX_MISSES = 3;
const MOCK_FRAME_MS = 350;
const ERROR_BACKOFF_MS = 1000;
const CAPTURE_TIMEOUT_MS = 5000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function captureFrame(camera: CameraView): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const photo = await Promise.race([
      camera.takePictureAsync({ base64: true, quality: 0.4, skipProcessing: true, shutterSound: false }),
      // The promise can stay pending if the camera is interrupted (e.g. a phone call).
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('The camera stopped responding.')), CAPTURE_TIMEOUT_MS);
      }),
    ]);
    try {
      new File(photo.uri).delete(); // expo-camera also saves every photo to the cache
    } catch {
      // Already gone; the OS clears the cache anyway.
    }
    if (!photo.base64) throw new Error('The camera returned an empty image.');
    return photo.base64;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs one exercise set: start, a loop that sends camera frames to the server's
 * hand tracker in order, and stop.
 */
export function useTracking(activity: ActivityType, camera: RefObject<CameraView | null>, cameraReady: boolean) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [session, setSession] = useState<ExerciseSession | null>(null);
  const [state, setState] = useState<string | null>(null);
  const [measurement, setMeasurement] = useState<number | null>(null);
  const [landmarks, setLandmarks] = useState<[number, number][] | null>(null);
  const [handDetected, setHandDetected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useRef<{ session: ExerciseSession; startedAt: number } | null>(null);
  const loop = useRef<Promise<void>>(Promise.resolve());
  const starting = useRef(false);
  const mounted = useRef(true);
  const canCapture = useRef(cameraReady);
  useEffect(() => {
    canCapture.current = cameraReady;
  }, [cameraReady]);

  const stop = useCallback(async () => {
    const current = run.current;
    if (!current) return;
    run.current = null; // ends the frame loop
    const seconds = Math.round((Date.now() - current.startedAt) / 1000);
    setPhase('stopping');
    await loop.current; // a frame still in flight may count one more rep
    try {
      const stopped = await api.stopExercise(current.session.id, seconds);
      if (mounted.current) setSession(stopped);
    } catch (e) {
      if (mounted.current) setError(`The session time was not saved. ${getErrorMessage(e)}`);
    }
    if (mounted.current) setPhase('idle');
  }, []);

  /** Shows a new rep count, and ends the set when the target is reached. */
  const applyReps = useCallback((reps: number, completed: boolean) => {
    const current = run.current;
    if (!current || reps <= current.session.reps_count) return;
    current.session = { ...current.session, reps_count: reps, is_completed: completed };
    setSession(current.session);
    // Haptics reject on devices without a vibration motor.
    if (completed) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      void stop();
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
  }, [stop]);

  const trackFrames = useCallback(async (id: number) => {
    const active = () => run.current?.session.id === id;
    let handState = '';
    let failures = 0;
    let misses = MAX_MISSES;

    const failed = (e: unknown) => {
      // One dropped frame is normal on Wi-Fi; only report a run of them.
      if (++failures >= 3 && active()) {
        setError(getErrorMessage(e));
        setHandDetected(false);
      }
      return sleep(ERROR_BACKOFF_MS);
    };

    const send = async (image: string) => {
      try {
        const frame = await api.sendFrame(id, image, handState);
        failures = 0;
        handState = frame.state;
        if (!mounted.current) return;
        setError(null);
        setState(frame.state);
        misses = frame.hand_detected ? 0 : misses + 1;
        if (frame.hand_detected) {
          setMeasurement(frame.measurement);
          setLandmarks(frame.landmarks);
        }
        setHandDetected(misses < MAX_MISSES);
        applyReps(frame.reps_count, frame.is_completed);
      } catch (e) {
        await failed(e);
      }
    };

    // The next photo is taken while the last one is still being checked, which
    // catches quicker movements. Frames are sent in order: each needs the last state.
    let sending = Promise.resolve();
    while (active()) {
      let image = '';
      if (USE_MOCK_API) {
        await sleep(MOCK_FRAME_MS);
      } else if (canCapture.current && camera.current) {
        try {
          image = await captureFrame(camera.current);
        } catch (e) {
          await failed(e);
          continue;
        }
      } else {
        await sleep(300); // no camera: reps can still be added by hand
        continue;
      }
      await sending;
      if (active()) sending = send(image);
    }
    await sending;
  }, [applyReps, camera]);

  const start = useCallback(async () => {
    if (run.current || starting.current) return;
    starting.current = true;
    setPhase('starting');
    setError(null);
    setState(null);
    setMeasurement(null);
    setLandmarks(null);
    setHandDetected(false);
    try {
      const started = await api.startExercise(activity);
      if (!mounted.current) return;
      run.current = { session: started, startedAt: Date.now() };
      setSession(started);
      setPhase('running');
      loop.current = trackFrames(started.id);
    } catch (e) {
      if (!mounted.current) return;
      setError(getErrorMessage(e));
      setPhase('idle');
    } finally {
      starting.current = false;
    }
  }, [activity, trackFrames]);

  const addRep = useCallback(async () => {
    const current = run.current;
    if (!current) return;
    try {
      const updated = await api.setReps(current.session.id, current.session.reps_count + 1);
      applyReps(updated.reps_count, updated.is_completed);
    } catch (e) {
      if (mounted.current) setError(getErrorMessage(e));
    }
  }, [applyReps]);

  useEffect(() => {
    mounted.current = true;
    // The camera is unavailable in the background, so end the set there.
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') void stop();
    });
    return () => {
      mounted.current = false;
      subscription.remove();
      void stop();
    };
  }, [stop]);

  return { phase, session, state, measurement, landmarks, handDetected, error, start, stop, addRep };
}
