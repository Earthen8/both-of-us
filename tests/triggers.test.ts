import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/config/config.default';
import { FACE_LANDMARKS } from '../src/core/landmarks';
import { computeTongueOutScore, TriggerEngine } from '../src/ml/triggers';
import type { FrameResult, Point2D, TrackedFace } from '../src/types';

function makeFace(
  personIndex: 0 | 1,
  opts: {
    jawOpen?: number;
    lowerDown?: number;
    mouthOpenGap?: number;
    smile?: number;
    eyeWide?: number;
    browInnerUp?: number;
    headYaw?: number;
  } = {},
): TrackedFace {
  const landmarks: Point2D[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  landmarks[FACE_LANDMARKS.NOSE_BRIDGE] = { x: 0.5, y: 0.42 };
  landmarks[FACE_LANDMARKS.LEFT_EYE_OUTER] = { x: 0.4, y: 0.4 };
  landmarks[FACE_LANDMARKS.RIGHT_EYE_OUTER] = { x: 0.6, y: 0.4 };
  landmarks[FACE_LANDMARKS.MOUTH_LEFT] = { x: 0.45, y: 0.55 };
  landmarks[FACE_LANDMARKS.MOUTH_RIGHT] = { x: 0.55, y: 0.55 };
  const gap = opts.mouthOpenGap ?? 0.008;
  landmarks[FACE_LANDMARKS.UPPER_LIP_TOP] = { x: 0.5, y: 0.55 - gap * 0.5 };
  landmarks[FACE_LANDMARKS.LOWER_LIP_BOTTOM] = { x: 0.5, y: 0.55 + gap * 0.5 };
  landmarks[FACE_LANDMARKS.CHIN] = { x: 0.5, y: 0.68 };

  const smile = opts.smile ?? 0;
  return {
    personIndex,
    landmarks,
    smoothedAnchors: {
      forehead: { x: 0.5, y: 0.3 },
      leftCheek: { x: 0.42, y: 0.5 },
      rightCheek: { x: 0.58, y: 0.5 },
      leftEye: { x: 0.4, y: 0.4 },
      rightEye: { x: 0.6, y: 0.4 },
      mouthCenter: { x: 0.5, y: 0.55 },
      noseTip: { x: 0.5, y: 0.48 },
    },
    blendshapes: {
      jawOpen: opts.jawOpen ?? 0,
      mouthLowerDownLeft: opts.lowerDown ?? 0,
      mouthLowerDownRight: opts.lowerDown ?? 0,
      mouthSmileLeft: smile,
      mouthSmileRight: smile,
      eyeWideLeft: opts.eyeWide ?? 0,
      eyeWideRight: opts.eyeWide ?? 0,
      browInnerUp: opts.browInnerUp ?? 0,
    },
    headYaw: opts.headYaw ?? 0,
    headRoll: 0,
    faceWidth: 0.2,
    centroid: { x: personIndex === 0 ? 0.35 : 0.65, y: 0.5 },
    smileScore: smile,
  };
}

function makeFrame(faces: TrackedFace[], extras?: Partial<FrameResult>): FrameResult {
  return {
    timestamp: 100,
    dt: 0.033,
    videoWidth: 1280,
    videoHeight: 720,
    faces,
    hands: [],
    segmentation: null,
    luminance: 130,
    motionEnergy: 0,
    kissDistanceNorm: null,
    heartHandsScore: 0,
    fps: 30,
    autoDegraded: false,
    ...extras,
  };
}

describe('ml/triggers geometric heuristics', () => {
  it('computeTongueOutScore scores playful tongue-out high and rejects neutral, laugh, and gasp', () => {
    const neutral = makeFace(0);
    const tongueOut = makeFace(0, { jawOpen: 0.48, lowerDown: 0.55, mouthOpenGap: 0.045, smile: 0.15 });
    const bigLaugh = makeFace(0, { jawOpen: 0.45, lowerDown: 0.35, mouthOpenGap: 0.04, smile: 0.88 });
    const gasp = makeFace(0, {
      jawOpen: 0.42,
      lowerDown: 0.2,
      mouthOpenGap: 0.038,
      eyeWide: 0.8,
      browInnerUp: 0.75,
    });

    expect(computeTongueOutScore(neutral)).toBe(0);
    expect(computeTongueOutScore(tongueOut)).toBeGreaterThan(0.75);
    expect(computeTongueOutScore(bigLaugh)).toBeLessThan(0.5);
    expect(computeTongueOutScore(gasp)).toBeLessThan(0.45);
  });

  it('TriggerEngine fires tongue_out after holdTimeMs', () => {
    const engine = new TriggerEngine(DEFAULT_CONFIG.detection);
    const pose = DEFAULT_CONFIG.poses[3];
    const tongueFace = makeFace(0, { jawOpen: 0.5, lowerDown: 0.58, mouthOpenGap: 0.05 });

    let fired = false;
    for (let t = 0; t <= 900; t += 50) {
      const res = engine.evaluate(pose, makeFrame([tongueFace]), t);
      if (res.firedEvent) fired = true;
    }
    expect(fired).toBe(true);
  });

  it('TriggerEngine fires smile_both only when both faces smile', () => {
    const engine = new TriggerEngine(DEFAULT_CONFIG.detection);
    const pose = DEFAULT_CONFIG.poses[0];
    const oneSmiling = makeFrame([makeFace(0, { smile: 0.8 }), makeFace(1, { smile: 0.1 })]);
    const bothSmiling = makeFrame([makeFace(0, { smile: 0.8 }), makeFace(1, { smile: 0.75 })]);

    const resOne = engine.evaluate(pose, oneSmiling, 100);
    expect(resOne.isHolding).toBe(false);

    let fired = false;
    for (let t = 200; t <= 1100; t += 50) {
      const res = engine.evaluate(pose, bothSmiling, t);
      if (res.firedEvent) fired = true;
    }
    expect(fired).toBe(true);
  });
});
