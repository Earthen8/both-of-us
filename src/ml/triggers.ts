import { computeMouthRatios } from '../core/landmarks';
import { EmaSmoother, HysteresisTrigger } from '../core/smoothing';
import type { DetectionThresholds, FrameResult, PoseConfig, TrackedFace, TriggerEvent } from '../types';

export interface TriggerEvaluation {
  confidence: number;
  holdProgress: number;
  isHolding: boolean;
  firedEvent: TriggerEvent | null;
}

// Multi-signal heuristic for "tongue_out" (melet) without a dedicated blendshape:
// requires open jaw + lowered lower lip + open mouth aspect ratio while penalizing
// wide laughs and startled eyebrow-raised gasps.
// TODO: Test tongue_out on your webcam; if lighting/angles are too noisy, tune tongueOutThreshold or plug in a Roboflow ONNX model.
export function computeTongueOutScore(face: TrackedFace): number {
  const b = face.blendshapes;
  const jawOpen = b.jawOpen ?? 0;
  const lowerDown = ((b.mouthLowerDownLeft ?? 0) + (b.mouthLowerDownRight ?? 0)) * 0.5;
  const mouthStretch = ((b.mouthStretchLeft ?? 0) + (b.mouthStretchRight ?? 0)) * 0.5;
  const funnel = b.mouthFunnel ?? 0;
  const smile = face.smileScore;
  const eyeWide = ((b.eyeWideLeft ?? 0) + (b.eyeWideRight ?? 0)) * 0.5;
  const browUp = b.browInnerUp ?? 0;

  const ratios = computeMouthRatios(face.landmarks);
  if (jawOpen < 0.22 || ratios.aspectRatio < 0.2) {
    return 0;
  }

  const jawSignal = clamp01((jawOpen - 0.18) / 0.35);
  const lipDropSignal = clamp01((lowerDown + mouthStretch * 0.4 + funnel * 0.3) / 0.55);
  const aspectSignal = clamp01((ratios.aspectRatio - 0.18) / 0.34);

  const laughPenalty = smile > 0.55 ? clamp01((smile - 0.55) / 0.35) * 0.55 : 0;
  const gaspPenalty = eyeWide > 0.5 && browUp > 0.45 ? 0.45 : 0;

  const raw = jawSignal * 0.4 + lipDropSignal * 0.35 + aspectSignal * 0.25;
  return clamp01(raw - laughPenalty - gaspPenalty);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export class TriggerEngine {
  private readonly ema = new EmaSmoother(0.35);
  private readonly trigger: HysteresisTrigger;
  private readonly thresholds: DetectionThresholds;

  constructor(thresholds: DetectionThresholds) {
    this.thresholds = thresholds;
    this.trigger = new HysteresisTrigger({
      enterThreshold: thresholds.confidenceEnter,
      exitThreshold: thresholds.confidenceExit,
      holdTimeMs: thresholds.holdTimeMs,
      cooldownMs: thresholds.cooldownMs,
    });
  }

  reset(): void {
    this.ema.reset();
    this.trigger.reset();
  }

  evaluate(pose: PoseConfig, frame: FrameResult, nowMs: number): TriggerEvaluation {
    const raw = this.computeRawConfidence(pose, frame);
    const smoothed = this.ema.update(pose.id, raw);
    const status = this.trigger.update(smoothed, nowMs);

    const firedEvent: TriggerEvent | null = status.fired
      ? {
          type: 'trigger',
          id: pose.trigger,
          label: pose.trigger,
          confidence: smoothed,
          timestamp: nowMs,
        }
      : null;

    return {
      confidence: smoothed,
      holdProgress: status.holdProgress,
      isHolding: status.isActive,
      firedEvent,
    };
  }

  private computeRawConfidence(pose: PoseConfig, frame: FrameResult): number {
    switch (pose.trigger) {
      case 'smile_both':
        return this.evalSmileBoth(frame);
      case 'kiss_cheek':
        return this.evalKissCheek(frame);
      case 'heart_hands':
        return this.evalHeartHands(frame);
      case 'tongue_out':
        return this.evalTongueOut(frame);
      case 'manual':
      case 'timer':
        return 0;
    }
  }

  private evalSmileBoth(frame: FrameResult): number {
    if (frame.faces.length === 0) return 0;
    const scores = frame.faces.map((face) =>
      clamp01(face.smileScore / Math.max(this.thresholds.smileThreshold, 0.2)),
    );
    return Math.min(...scores);
  }

  private evalKissCheek(frame: FrameResult): number {
    if (frame.faces.length < 2 || frame.kissDistanceNorm === null) return 0;
    const a = frame.faces[0]!;
    const b = frame.faces[1]!;
    const distScore =
      frame.kissDistanceNorm <= this.thresholds.kissDistanceThreshold
        ? clamp01(1.15 - (frame.kissDistanceNorm / this.thresholds.kissDistanceThreshold) * 0.35)
        : clamp01(1 - (frame.kissDistanceNorm - this.thresholds.kissDistanceThreshold) * 0.9);
    const facingEachOther = a.headYaw > 0.08 || b.headYaw < -0.08;
    const pucker = Math.max(a.blendshapes.mouthPucker ?? 0, b.blendshapes.mouthPucker ?? 0);
    const base = facingEachOther ? distScore : distScore * 0.65;
    return clamp01(Math.max(base, base * 0.75 + pucker * 0.35));
  }

  private evalHeartHands(frame: FrameResult): number {
    return clamp01(frame.heartHandsScore / Math.max(this.thresholds.heartHandsThreshold, 0.2));
  }

  private evalTongueOut(frame: FrameResult): number {
    if (frame.faces.length === 0) return 0;
    let best = 0;
    for (const face of frame.faces) {
      best = Math.max(best, computeTongueOutScore(face));
    }
    return clamp01(best / Math.max(this.thresholds.tongueOutThreshold, 0.3));
  }
}
