import type { ActivityType } from '../types';

/**
 * A hand as 21 x,y pairs in one flat array, in MediaPipe's landmark order and in
 * a 100 x 100 box. Everything here also runs on the UI thread, hence 'worklet'.
 */
export type HandPoints = number[];

/** Bones as [from, to] landmark pairs; the same connections tracker/camera.py draws. */
const BONES: readonly (readonly [number, number])[] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [9, 10], [10, 11], [11, 12],
  [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];
const TIPS = [4, 8, 12, 16, 20];
const PALM = [0, 1, 2, 5, 9, 13, 17];

interface Finger {
  /** Knuckle position. */
  x: number;
  y: number;
  /** Degrees from upright: relaxed, together, and spread. */
  angles: readonly [number, number, number];
  lengths: readonly [number, number, number];
}

const FINGERS: readonly Finger[] = [
  { x: 38, y: 53, angles: [-9, -2, -20], lengths: [16, 11, 9] },
  { x: 48.5, y: 50, angles: [-2, 0, -6], lengths: [18, 12, 9.5] },
  { x: 59, y: 52, angles: [6, 1, 9], lengths: [16.5, 11, 9] },
  { x: 68.5, y: 58, angles: [15, 3, 27], lengths: [13, 8.5, 7.5] },
];
const WRIST = [52, 94] as const;

/** Thumb joints (CMC, MCP, IP, tip) as x,y pairs. */
const THUMB = {
  open: [41, 85, 30, 74, 22, 64, 16, 55],
  fist: [43, 85, 36, 74, 42, 66, 52, 64.5],
  pinch: [41, 85, 30, 73, 27.5, 57, 34, 43],
} as const;

const radians = (degrees: number) => {
  'worklet';
  return (degrees * Math.PI) / 180;
};

/** The pose of an exercise between its resting state (0) and its active state (1). */
export function handPose(activity: ActivityType, t: number): HandPoints {
  'worklet';
  const mix = (a: number, b: number) => a + (b - a) * t;
  const thumbTo = activity === 'OPEN_CLOSE' ? THUMB.fist : activity === 'PINCH' ? THUMB.pinch : THUMB.open;
  const points: number[] = [WRIST[0], WRIST[1]];
  for (let i = 0; i < 8; i++) points.push(mix(THUMB.open[i] ?? 0, thumbTo[i] ?? 0));

  for (let f = 0; f < FINGERS.length; f++) {
    const finger = FINGERS[f];
    if (!finger) continue;
    // How far each joint bends towards the viewer, in degrees.
    let bend: readonly [number, number, number] = [0, 0, 0];
    if (activity === 'OPEN_CLOSE') bend = [mix(4, 80), mix(6, 98), mix(4, 62)];
    else if (activity === 'CURL') bend = [mix(4, 28), mix(6, 104), mix(4, 68)];
    else if (activity === 'PINCH') bend = f === 0 ? [mix(6, 34), mix(8, 48), mix(4, 28)] : [mix(6, 14), mix(8, 20), mix(4, 10)];
    const angle = activity === 'SPREAD' ? mix(finger.angles[1], finger.angles[2]) : finger.angles[0];
    const dx = Math.sin(radians(angle));
    const dy = -Math.cos(radians(angle));

    let { x, y } = finger;
    let total = 0;
    points.push(x, y);
    for (let s = 0; s < 3; s++) {
      total += bend[s] ?? 0;
      // Seen from the front, a bent segment looks shorter and then folds back down.
      const visible = (finger.lengths[s] ?? 0) * Math.cos(radians(total));
      x += dx * visible;
      y += dy * visible;
      points.push(x, y);
    }
  }
  return points;
}

/**
 * Fits landmarks measured on a photo into the 100 x 100 box, keeping the palm the
 * same size, and mirrors them so the drawing moves like a reflection.
 */
export function fitLandmarks(landmarks: readonly (readonly [number, number])[]): HandPoints | null {
  const wrist = landmarks[0];
  const middle = landmarks[9];
  if (landmarks.length !== 21 || !wrist || !middle) return null;
  const palm = Math.hypot(middle[0] - wrist[0], middle[1] - wrist[1]);
  if (palm === 0) return null;
  const scale = 38 / palm;
  return landmarks.flatMap(([x, y]) => [50 - (x - middle[0]) * scale, 54 + (y - middle[1]) * scale]);
}

export function blend(from: HandPoints, to: HandPoints, t: number): HandPoints {
  'worklet';
  return to.map((value, i) => {
    const start = from[i] ?? value;
    return start + (value - start) * t;
  });
}

export function bonesPath(points: HandPoints): string {
  'worklet';
  let path = '';
  for (const [a, b] of BONES) {
    path += `M${points[a * 2]} ${points[a * 2 + 1]}L${points[b * 2]} ${points[b * 2 + 1]}`;
  }
  return path;
}

/** The palm as a closed shape, from the wrist round the thumb base and the knuckles. */
export function palmPath(points: HandPoints): string {
  'worklet';
  let path = '';
  for (const joint of PALM) path += `${path ? 'L' : 'M'}${points[joint * 2]} ${points[joint * 2 + 1]}`;
  return `${path}Z`;
}

/** Fingertip circles as one path, so a frame updates three shapes rather than 27. */
export function tipsPath(points: HandPoints, radius: number): string {
  'worklet';
  let path = '';
  for (const tip of TIPS) {
    const x = points[tip * 2] ?? 0;
    const y = points[tip * 2 + 1] ?? 0;
    path += `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0`;
  }
  return path;
}
