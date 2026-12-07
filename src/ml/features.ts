import {
  CANONICAL_BLENDSHAPES,
  computeEyeRoll,
  computeInterOcularDistance,
  computeMouthRatios,
  distance2D,
  FACE_FEATURE_INDICES,
  FACE_LANDMARKS,
  getPoint,
  HAND_LANDMARKS,
} from '../core/landmarks';
import type { Point2D } from '../types';

export const FACE_FEATURE_LENGTH = FACE_FEATURE_INDICES.length * 2 + CANONICAL_BLENDSHAPES.length + 3;
export const HAND_FEATURE_LENGTH = 21 * 2 + 1 + 10;

export function extractFaceFeatures(
  landmarks: readonly Point2D[],
  blendshapes: Readonly<Record<string, number>>,
): number[] {
  const origin = getPoint(landmarks, FACE_LANDMARKS.NOSE_BRIDGE);
  const scale = computeInterOcularDistance(landmarks);
  const roll = computeEyeRoll(landmarks);
  const cosR = Math.cos(-roll);
  const sinR = Math.sin(-roll);

  const features: number[] = [];
  for (const idx of FACE_FEATURE_INDICES) {
    const pt = getPoint(landmarks, idx);
    const dx = (pt.x - origin.x) / scale;
    const dy = (pt.y - origin.y) / scale;
    features.push(dx * cosR - dy * sinR, dx * sinR + dy * cosR);
  }

  for (const name of CANONICAL_BLENDSHAPES) {
    features.push(blendshapes[name] ?? 0);
  }

  const ratios = computeMouthRatios(landmarks);
  features.push(ratios.aspectRatio, ratios.widthRatio, ratios.jawOpenRatio);
  return features;
}

const FINGERTIP_INDICES = [
  HAND_LANDMARKS.THUMB_TIP,
  HAND_LANDMARKS.INDEX_TIP,
  HAND_LANDMARKS.MIDDLE_TIP,
  HAND_LANDMARKS.RING_TIP,
  HAND_LANDMARKS.PINKY_TIP,
] as const;

export function extractHandFeatures(
  landmarks: readonly Point2D[],
  handedness: 'Left' | 'Right',
): number[] {
  const wrist = getPoint(landmarks, HAND_LANDMARKS.WRIST);
  const palm = getPoint(landmarks, HAND_LANDMARKS.MIDDLE_MCP);
  const scale = Math.max(distance2D(wrist, palm), 0.02);

  const features: number[] = [];
  for (let i = 0; i < 21; i += 1) {
    const pt = getPoint(landmarks, i);
    features.push((pt.x - wrist.x) / scale, (pt.y - wrist.y) / scale);
  }

  features.push(handedness === 'Left' ? 0 : 1);

  for (let i = 0; i < FINGERTIP_INDICES.length; i += 1) {
    for (let j = i + 1; j < FINGERTIP_INDICES.length; j += 1) {
      const tipA = getPoint(landmarks, FINGERTIP_INDICES[i]!);
      const tipB = getPoint(landmarks, FINGERTIP_INDICES[j]!);
      features.push(distance2D(tipA, tipB) / scale);
    }
  }

  return features;
}
