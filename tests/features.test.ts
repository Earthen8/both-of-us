import { describe, expect, it } from 'vitest';
import { FACE_LANDMARKS, HAND_LANDMARKS } from '../src/core/landmarks';
import {
  extractFaceFeatures,
  extractHandFeatures,
  FACE_FEATURE_LENGTH,
  HAND_FEATURE_LENGTH,
} from '../src/ml/features';
import type { Point2D } from '../src/types';

function makeSyntheticFace(scale: number, angleRad: number, tx: number, ty: number): Point2D[] {
  const base: Point2D[] = Array.from({ length: 478 }, (_, i) => ({
    x: ((i % 20) - 10) * 0.005,
    y: (Math.floor(i / 20) - 12) * 0.004,
  }));

  base[FACE_LANDMARKS.NOSE_BRIDGE] = { x: 0, y: 0 };
  base[FACE_LANDMARKS.NOSE_TIP] = { x: 0, y: 0.05 };
  base[FACE_LANDMARKS.LEFT_EYE_OUTER] = { x: -0.1, y: -0.02 };
  base[FACE_LANDMARKS.RIGHT_EYE_OUTER] = { x: 0.1, y: -0.02 };
  base[FACE_LANDMARKS.UPPER_LIP_TOP] = { x: 0, y: 0.09 };
  base[FACE_LANDMARKS.LOWER_LIP_BOTTOM] = { x: 0, y: 0.12 };
  base[FACE_LANDMARKS.MOUTH_LEFT] = { x: -0.05, y: 0.105 };
  base[FACE_LANDMARKS.MOUTH_RIGHT] = { x: 0.05, y: 0.105 };
  base[FACE_LANDMARKS.CHIN] = { x: 0, y: 0.18 };

  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return base.map((p) => ({
    x: tx + (p.x * cos - p.y * sin) * scale,
    y: ty + (p.x * sin + p.y * cos) * scale,
  }));
}

function makeSyntheticHand(scale: number, tx: number, ty: number): Point2D[] {
  const pts: Point2D[] = Array.from({ length: 21 }, (_, i) => ({
    x: (i % 5) * 0.03,
    y: -Math.floor(i / 5) * 0.04,
  }));
  pts[HAND_LANDMARKS.WRIST] = { x: 0, y: 0 };
  pts[HAND_LANDMARKS.MIDDLE_MCP] = { x: 0, y: -0.1 };
  pts[HAND_LANDMARKS.THUMB_TIP] = { x: -0.08, y: -0.12 };
  pts[HAND_LANDMARKS.INDEX_TIP] = { x: -0.04, y: -0.22 };
  pts[HAND_LANDMARKS.MIDDLE_TIP] = { x: 0, y: -0.24 };
  pts[HAND_LANDMARKS.RING_TIP] = { x: 0.04, y: -0.22 };
  pts[HAND_LANDMARKS.PINKY_TIP] = { x: 0.08, y: -0.18 };
  return pts.map((p) => ({ x: tx + p.x * scale, y: ty + p.y * scale }));
}

describe('ml/features', () => {
  it('extractFaceFeatures is invariant to translation, uniform scale, and head roll', () => {
    const f1 = extractFaceFeatures(makeSyntheticFace(1.0, 0.0, 0.35, 0.4), { mouthSmileLeft: 0.7 });
    const f2 = extractFaceFeatures(makeSyntheticFace(1.65, 0.32, 0.72, 0.62), { mouthSmileLeft: 0.7 });

    expect(f1.length).toBe(FACE_FEATURE_LENGTH);
    expect(f2.length).toBe(FACE_FEATURE_LENGTH);

    for (let i = 0; i < f1.length; i += 1) {
      expect(f1[i]).toBeCloseTo(f2[i]!, 4);
    }
  });

  it('extractHandFeatures is invariant to wrist translation and palm scale', () => {
    const h1 = extractHandFeatures(makeSyntheticHand(1.0, 0.25, 0.6), 'Right');
    const h2 = extractHandFeatures(makeSyntheticHand(1.8, 0.75, 0.3), 'Right');

    expect(h1.length).toBe(HAND_FEATURE_LENGTH);
    for (let i = 0; i < h1.length; i += 1) {
      expect(h1[i]).toBeCloseTo(h2[i]!, 4);
    }
  });
});
