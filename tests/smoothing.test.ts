import { describe, expect, it } from 'vitest';
import { EmaSmoother, HysteresisTrigger, OneEuroFilter } from '../src/core/smoothing';

describe('core/smoothing', () => {
  it('HysteresisTrigger enforces enter/exit hysteresis, hold time, and cooldown', () => {
    const trig = new HysteresisTrigger({
      enterThreshold: 0.8,
      exitThreshold: 0.55,
      holdTimeMs: 400,
      cooldownMs: 1000,
    });

    // Below enter threshold does not activate
    expect(trig.update(0.75, 100)).toEqual({ isActive: false, holdProgress: 0, fired: false });

    // Crosses enter threshold at t=200
    const enter = trig.update(0.82, 200);
    expect(enter.isActive).toBe(true);
    expect(enter.fired).toBe(false);

    // Dips to 0.60 (above exitThreshold 0.55) -> stays active
    const mid = trig.update(0.6, 400);
    expect(mid.isActive).toBe(true);
    expect(mid.holdProgress).toBeCloseTo(0.5, 2);
    expect(mid.fired).toBe(false);

    // Completes hold time at t=620 -> fires
    const fired = trig.update(0.7, 620);
    expect(fired.fired).toBe(true);

    // Within cooldown (t=900) -> suppressed
    const cooled = trig.update(0.95, 900);
    expect(cooled.isActive).toBe(false);
    expect(cooled.fired).toBe(false);

    // After cooldown (t=1700) -> activates again
    const rearmed = trig.update(0.85, 1700);
    expect(rearmed.isActive).toBe(true);
  });

  it('EmaSmoother damps spikes smoothly', () => {
    const ema = new EmaSmoother(0.3);
    expect(ema.update('k', 0)).toBe(0);
    expect(ema.update('k', 1)).toBeCloseTo(0.3, 4);
    expect(ema.update('k', 1)).toBeCloseTo(0.51, 4);
  });

  it('OneEuroFilter reduces high-frequency jitter', () => {
    const filter = new OneEuroFilter(1.2, 0.05);
    const out1 = filter.filter(0.5, 0.033);
    const out2 = filter.filter(0.54, 0.033);
    expect(out1).toBe(0.5);
    expect(out2).toBeGreaterThan(0.5);
    expect(out2).toBeLessThan(0.54);
  });
});
