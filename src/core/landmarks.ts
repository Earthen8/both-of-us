import type { Point2D, TrackedHand } from '../types';

// Named MediaPipe Face Landmarker (478-point) indices used for anchors, features, and mesh reveal.
export const FACE_LANDMARKS = {
  FOREHEAD_CENTER: 10,
  FOREHEAD_LEFT: 67,
  FOREHEAD_RIGHT: 297,
  NOSE_BRIDGE: 168,
  NOSE_TIP: 1,
  LEFT_EYE_OUTER: 33,
  LEFT_EYE_INNER: 133,
  RIGHT_EYE_INNER: 362,
  RIGHT_EYE_OUTER: 263,
  LEFT_CHEEK: 234,
  RIGHT_CHEEK: 454,
  LEFT_BLUSH_CENTER: 117,
  RIGHT_BLUSH_CENTER: 346,
  UPPER_LIP_TOP: 13,
  LOWER_LIP_BOTTOM: 14,
  MOUTH_LEFT: 61,
  MOUTH_RIGHT: 291,
  CHIN: 152,
} as const;

// Hand Landmarker (21-point) indices.
export const HAND_LANDMARKS = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_TIP: 20,
} as const;

// Selected subset (84 points) covering lips, eyes, brows, nose, and jawline for compact ML features.
export const FACE_FEATURE_INDICES: readonly number[] = [
  // Face oval / jaw (17)
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400,
  377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
  // Left & right eyebrows (10)
  70, 63, 105, 66, 107, 336, 296, 334, 293, 300,
  // Left & right eyes (12)
  33, 160, 158, 133, 153, 144, 362, 385, 387, 263, 373, 380,
  // Nose (6)
  168, 6, 197, 195, 5, 1,
  // Outer & inner lips (20)
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185,
];

// Clean closed loops for the tasteful meshReveal scanning animation.
export const FACE_REVEAL_PATHS: readonly (readonly number[])[] = [
  [
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
    148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10,
  ],
  [70, 63, 105, 66, 107],
  [336, 296, 334, 293, 300],
  [33, 160, 158, 133, 153, 144, 33],
  [362, 385, 387, 263, 373, 380, 362],
  [168, 6, 197, 195, 5, 1],
  [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 61],
];

export const CANONICAL_BLENDSHAPES: readonly string[] = [
  '_neutral',
  'browDownLeft',
  'browDownRight',
  'browInnerUp',
  'browOuterUpLeft',
  'browOuterUpRight',
  'cheekPuff',
  'cheekSquintLeft',
  'cheekSquintRight',
  'eyeBlinkLeft',
  'eyeBlinkRight',
  'eyeLookDownLeft',
  'eyeLookDownRight',
  'eyeLookInLeft',
  'eyeLookInRight',
  'eyeLookOutLeft',
  'eyeLookOutRight',
  'eyeLookUpLeft',
  'eyeLookUpRight',
  'eyeSquintLeft',
  'eyeSquintRight',
  'eyeWideLeft',
  'eyeWideRight',
  'jawForward',
  'jawLeft',
  'jawOpen',
  'jawRight',
  'mouthClose',
  'mouthDimpleLeft',
  'mouthDimpleRight',
  'mouthFrownLeft',
  'mouthFrownRight',
  'mouthFunnel',
  'mouthLeft',
  'mouthLowerDownLeft',
  'mouthLowerDownRight',
  'mouthPressLeft',
  'mouthPressRight',
  'mouthPucker',
  'mouthRight',
  'mouthRollLower',
  'mouthRollUpper',
  'mouthShrugLower',
  'mouthShrugUpper',
  'mouthSmileLeft',
  'mouthSmileRight',
  'mouthStretchLeft',
  'mouthStretchRight',
  'mouthUpperUpLeft',
  'mouthUpperUpRight',
  'noseSneerLeft',
  'noseSneerRight',
];

export function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint2D(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
}

export function getPoint(landmarks: readonly Point2D[], index: number): Point2D {
  return landmarks[index] ?? { x: 0.5, y: 0.5, z: 0 };
}

export function computeEyeRoll(landmarks: readonly Point2D[]): number {
  const left = getPoint(landmarks, FACE_LANDMARKS.LEFT_EYE_OUTER);
  const right = getPoint(landmarks, FACE_LANDMARKS.RIGHT_EYE_OUTER);
  return Math.atan2(right.y - left.y, right.x - left.x);
}

export function computeInterOcularDistance(landmarks: readonly Point2D[]): number {
  const left = getPoint(landmarks, FACE_LANDMARKS.LEFT_EYE_OUTER);
  const right = getPoint(landmarks, FACE_LANDMARKS.RIGHT_EYE_OUTER);
  return Math.max(distance2D(left, right), 0.01);
}

export function computeFaceWidth(landmarks: readonly Point2D[]): number {
  const left = getPoint(landmarks, FACE_LANDMARKS.LEFT_CHEEK);
  const right = getPoint(landmarks, FACE_LANDMARKS.RIGHT_CHEEK);
  return Math.max(distance2D(left, right), 0.02);
}

export function computeHeadYawEstimate(landmarks: readonly Point2D[]): number {
  const nose = getPoint(landmarks, FACE_LANDMARKS.NOSE_TIP);
  const leftCheek = getPoint(landmarks, FACE_LANDMARKS.LEFT_CHEEK);
  const rightCheek = getPoint(landmarks, FACE_LANDMARKS.RIGHT_CHEEK);
  const midX = (leftCheek.x + rightCheek.x) * 0.5;
  const halfWidth = Math.max(Math.abs(rightCheek.x - leftCheek.x) * 0.5, 0.01);
  return (nose.x - midX) / halfWidth;
}

export function computeMouthRatios(landmarks: readonly Point2D[]): {
  aspectRatio: number;
  widthRatio: number;
  jawOpenRatio: number;
} {
  const upper = getPoint(landmarks, FACE_LANDMARKS.UPPER_LIP_TOP);
  const lower = getPoint(landmarks, FACE_LANDMARKS.LOWER_LIP_BOTTOM);
  const left = getPoint(landmarks, FACE_LANDMARKS.MOUTH_LEFT);
  const right = getPoint(landmarks, FACE_LANDMARKS.MOUTH_RIGHT);
  const nose = getPoint(landmarks, FACE_LANDMARKS.NOSE_BRIDGE);
  const chin = getPoint(landmarks, FACE_LANDMARKS.CHIN);

  const mouthHeight = distance2D(upper, lower);
  const mouthWidth = Math.max(distance2D(left, right), 0.005);
  const faceHeight = Math.max(distance2D(nose, chin), 0.01);
  const interOcular = computeInterOcularDistance(landmarks);

  return {
    aspectRatio: mouthHeight / mouthWidth,
    widthRatio: mouthWidth / interOcular,
    jawOpenRatio: mouthHeight / faceHeight,
  };
}

export function computeHeartHandsScore(hands: readonly TrackedHand[]): number {
  if (hands.length < 2) return 0;

  let bestScore = 0;
  for (let i = 0; i < hands.length; i += 1) {
    for (let j = i + 1; j < hands.length; j += 1) {
      const a = hands[i];
      const b = hands[j];
      if (!a || !b) continue;
      const thumbA = getPoint(a.landmarks, HAND_LANDMARKS.THUMB_TIP);
      const thumbB = getPoint(b.landmarks, HAND_LANDMARKS.THUMB_TIP);
      const indexA = getPoint(a.landmarks, HAND_LANDMARKS.INDEX_TIP);
      const indexB = getPoint(b.landmarks, HAND_LANDMARKS.INDEX_TIP);
      const wristA = getPoint(a.landmarks, HAND_LANDMARKS.WRIST);
      const wristB = getPoint(b.landmarks, HAND_LANDMARKS.WRIST);

      const palmA = distance2D(wristA, getPoint(a.landmarks, HAND_LANDMARKS.MIDDLE_MCP));
      const palmB = distance2D(wristB, getPoint(b.landmarks, HAND_LANDMARKS.MIDDLE_MCP));
      const scale = Math.max((palmA + palmB) * 0.5, 0.05);

      const thumbDist = distance2D(thumbA, thumbB) / scale;
      const indexDist = distance2D(indexA, indexB) / scale;
      const verticalSpread = (thumbA.y + thumbB.y) * 0.5 - (indexA.y + indexB.y) * 0.5;
      const mirrored = Math.abs(wristA.x - wristB.x) > scale * 0.6;

      if (verticalSpread > 0 && mirrored) {
        const closeness = Math.max(0, 1 - (thumbDist + indexDist) * 0.45);
        bestScore = Math.max(bestScore, closeness);
      }
    }
  }
  return Math.min(1, bestScore);
}
