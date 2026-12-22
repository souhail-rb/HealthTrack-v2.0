import type { ActivityType } from '../types';

/**
 * Ported from tracker/camera.py. The Django server runs the detection; these
 * values describe it to the user and must be kept in step with that file.
 *
 * Landmarks are MediaPipe's 21 hand points in the image, in pixels. Distances are 3D and divided by the
 * palm scale, so they do not depend on hand size or distance to the camera.
 */
export const LANDMARK = {
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_TIP: 20,
} as const;

/** Palm scale = distance between these two landmarks. */
export const PALM_SCALE = [LANDMARK.WRIST, LANDMARK.MIDDLE_MCP] as const;

export const FINGERTIPS = [
  LANDMARK.INDEX_TIP,
  LANDMARK.MIDDLE_TIP,
  LANDMARK.RING_TIP,
  LANDMARK.PINKY_TIP,
] as const;

/** [MCP, PIP, DIP, TIP] of each finger whose flexion is averaged for CURL. */
export const FINGER_JOINTS = [
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
] as const;

interface Threshold {
  /** State name as reported by the server. */
  state: string;
  comparison: '<' | '>';
  value: number;
  /** Tells the patient how to get into this state. */
  prompt: string;
}

export interface ExerciseDefinition {
  name: string;
  metric: string;
  unit: 'palm' | 'degrees';
  /** Resting state. A rep is counted on returning to it from `active`. */
  rest: Threshold;
  active: Threshold;
  instruction: string;
}

export const EXERCISES: Record<ActivityType, ExerciseDefinition> = {
  OPEN_CLOSE: {
    name: 'Open/Close Hand',
    metric: 'Average distance from fingertips (8, 12, 16, 20) to wrist (0)',
    unit: 'palm',
    rest: { state: 'open', comparison: '>', value: 1.8, prompt: 'Open your hand wide' },
    active: { state: 'closed', comparison: '<', value: 1.3, prompt: 'Close your hand' },
    instruction: 'Close your hand into a fist, then open it fully.',
  },
  PINCH: {
    name: 'Thumb-Index Pinch',
    metric: 'Distance between thumb tip (4) and index tip (8)',
    unit: 'palm',
    rest: { state: 'released', comparison: '>', value: 0.6, prompt: 'Release the pinch' },
    active: { state: 'pinched', comparison: '<', value: 0.3, prompt: 'Pinch thumb and index finger' },
    instruction: 'Touch your thumb to your index finger, then release.',
  },
  SPREAD: {
    name: 'Finger spread',
    metric: 'Distance between index tip (8) and pinky tip (20)',
    unit: 'palm',
    rest: { state: 'together', comparison: '<', value: 1.0, prompt: 'Bring your fingers together' },
    active: { state: 'spread', comparison: '>', value: 1.5, prompt: 'Spread your fingers wide' },
    instruction: 'Spread your fingers wide, then bring them together.',
  },
  CURL: {
    name: 'Finger curl',
    metric: 'Average interior angle at the PIP and DIP joints of 4 fingers',
    unit: 'degrees',
    rest: { state: 'straight', comparison: '>', value: 160, prompt: 'Straighten your fingers' },
    active: { state: 'curled', comparison: '<', value: 100, prompt: 'Curl your fingers in' },
    instruction: 'Curl your fingers in, then straighten them.',
  },
};

/** The movement the tracker is waiting for, and how far along it is (0 to 1). */
export function nextMovement(activity: ActivityType, state: string | null, measurement: number | null) {
  const { rest, active } = EXERCISES[activity];
  const [from, to] = state === active.state ? [active, rest] : [rest, active];
  const progress = measurement === null ? 0 : (measurement - from.value) / (to.value - from.value);
  return { prompt: to.prompt, progress: Math.min(Math.max(progress, 0), 1) };
}
