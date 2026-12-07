import { EmaSmoother, HysteresisTrigger } from '../core/smoothing';
import type { DetectionThresholds, FrameResult, PoseConfig, TriggerEvent } from '../types';

export interface TriggerEvaluation {
  confidence: number;
  holdProgress: number;
  isHolding: boolean;
  firedEvent: TriggerEvent | null;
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
          label: pose.customLabel ?? pose.trigger,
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
        return this.evalCustomOrFaceClass(frame, 'tongue_out');
      case 'custom_label':
        return this.evalCustomOrFaceClass(frame, pose.customLabel ?? 'smile');
      case 'manual':
      case 'timer':
        return 0;
    }
  }

  private evalSmileBoth(frame: FrameResult): number {
    if (frame.faces.length === 0) return 0;
    const faceScores = frame.faces.map((face, i) => {
      const mlSmile = Math.max(
        frame.facePredictions[i]?.smile ?? 0,
        frame.facePredictions[i]?.big_smile ?? 0,
      );
      const blendSmile = Math.min(1, face.smileScore / Math.max(this.thresholds.smileThreshold, 0.2));
      return Math.max(mlSmile, blendSmile);
    });
    return Math.min(...faceScores);
  }

  private evalKissCheek(frame: FrameResult): number {
    if (frame.faces.length < 2 || frame.kissDistanceNorm === null) return 0;
    const a = frame.faces[0]!;
    const b = frame.faces[1]!;
    const distScore =
      frame.kissDistanceNorm <= this.thresholds.kissDistanceThreshold
        ? Math.min(1, 1.15 - (frame.kissDistanceNorm / this.thresholds.kissDistanceThreshold) * 0.35)
        : Math.max(0, 1 - (frame.kissDistanceNorm - this.thresholds.kissDistanceThreshold) * 0.9);
    // Person A (left) turns toward right (+yaw) OR Person B (right) turns toward left (-yaw)
    const facingEachOther = a.headYaw > 0.08 || b.headYaw < -0.08;
    const mlKiss = Math.max(
      frame.facePredictions[0]?.kiss_lips ?? 0,
      frame.facePredictions[1]?.kiss_lips ?? 0,
    );
    const geom = facingEachOther ? distScore : distScore * 0.65;
    return Math.max(geom, Math.min(1, (geom + mlKiss) * 0.65));
  }

  private evalHeartHands(frame: FrameResult): number {
    const geom = frame.heartHandsScore;
    const handBonus = frame.handPredictions.reduce(
      (max, preds) => Math.max(max, preds.heart_half ?? 0),
      0,
    );
    return Math.min(1, Math.max(geom, geom * 0.65 + handBonus * 0.55));
  }

  private evalCustomOrFaceClass(frame: FrameResult, label: string): number {
    if (frame.facePredictions.length === 0) return 0;
    let best = 0;
    for (const pred of frame.facePredictions) {
      best = Math.max(best, pred[label] ?? 0);
    }
    return best;
  }
}
