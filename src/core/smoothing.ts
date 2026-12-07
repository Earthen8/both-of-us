import type { Point2D } from '../types';

function smoothingAlpha(cutoff: number, dt: number): number {
  const tau = 1.0 / (2 * Math.PI * cutoff);
  return 1.0 / (1.0 + tau / Math.max(dt, 1e-4));
}

export class OneEuroFilter {
  private xPrev: number | null = null;
  private dxPrev = 0;
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;

  constructor(minCutoff = 1.4, beta = 0.08, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  filter(value: number, dt: number): number {
    if (this.xPrev === null) {
      this.xPrev = value;
      this.dxPrev = 0;
      return value;
    }

    const safeDt = Math.max(dt, 1e-4);
    const dx = (value - this.xPrev) / safeDt;
    const alphaD = smoothingAlpha(this.dCutoff, safeDt);
    const dxHat = alphaD * dx + (1 - alphaD) * this.dxPrev;

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const alpha = smoothingAlpha(cutoff, safeDt);
    const xHat = alpha * value + (1 - alpha) * this.xPrev;

    this.xPrev = xHat;
    this.dxPrev = dxHat;
    return xHat;
  }

  reset(): void {
    this.xPrev = null;
    this.dxPrev = 0;
  }
}

export class OneEuroPointFilter {
  private readonly fx: OneEuroFilter;
  private readonly fy: OneEuroFilter;

  constructor(minCutoff = 1.5, beta = 0.1) {
    this.fx = new OneEuroFilter(minCutoff, beta);
    this.fy = new OneEuroFilter(minCutoff, beta);
  }

  filter(point: Point2D, dt: number): Point2D {
    return {
      x: this.fx.filter(point.x, dt),
      y: this.fy.filter(point.y, dt),
      z: point.z,
    };
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
  }
}

export class EmaSmoother {
  private values = new Map<string, number>();
  private readonly alpha: number;

  constructor(alpha = 0.35) {
    this.alpha = alpha;
  }

  update(key: string, nextValue: number): number {
    const prev = this.values.get(key);
    const smoothed = prev === undefined ? nextValue : this.alpha * nextValue + (1 - this.alpha) * prev;
    this.values.set(key, smoothed);
    return smoothed;
  }

  get(key: string): number {
    return this.values.get(key) ?? 0;
  }

  reset(): void {
    this.values.clear();
  }
}

export interface HysteresisConfig {
  enterThreshold: number;
  exitThreshold: number;
  holdTimeMs: number;
  cooldownMs: number;
}

export class HysteresisTrigger {
  private active = false;
  private holdStartedAt: number | null = null;
  private lastFiredAt = -Infinity;
  private readonly config: HysteresisConfig;

  constructor(config: HysteresisConfig) {
    this.config = config;
  }

  update(confidence: number, nowMs: number): {
    isActive: boolean;
    holdProgress: number;
    fired: boolean;
  } {
    if (nowMs - this.lastFiredAt < this.config.cooldownMs) {
      this.holdStartedAt = null;
      this.active = false;
      return { isActive: false, holdProgress: 0, fired: false };
    }

    if (!this.active && confidence >= this.config.enterThreshold) {
      this.active = true;
      this.holdStartedAt = nowMs;
    } else if (this.active && confidence < this.config.exitThreshold) {
      this.active = false;
      this.holdStartedAt = null;
    }

    if (!this.active || this.holdStartedAt === null) {
      return { isActive: false, holdProgress: 0, fired: false };
    }

    const elapsed = nowMs - this.holdStartedAt;
    const progress = Math.min(1, elapsed / Math.max(1, this.config.holdTimeMs));
    if (elapsed >= this.config.holdTimeMs) {
      this.lastFiredAt = nowMs;
      this.active = false;
      this.holdStartedAt = null;
      return { isActive: false, holdProgress: 1, fired: true };
    }

    return { isActive: true, holdProgress: progress, fired: false };
  }

  reset(): void {
    this.active = false;
    this.holdStartedAt = null;
  }
}
