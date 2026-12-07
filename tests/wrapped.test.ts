import { describe, expect, it } from 'vitest';
import { computeDaysTogether } from '../src/screens/wrapped';

describe('screens/wrapped', () => {
  it('computeDaysTogether counts exact calendar days from anniversaryDate', () => {
    const today = new Date('2026-12-07T15:30:00Z');
    expect(computeDaysTogether('2026-12-07', today)).toBe(0);
    expect(computeDaysTogether('2026-12-06', today)).toBe(1);
    expect(computeDaysTogether('2025-12-07', today)).toBe(365);
  });

  it('computeDaysTogether returns 0 on invalid or future dates', () => {
    const today = new Date('2026-12-07T00:00:00Z');
    expect(computeDaysTogether('not-a-date', today)).toBe(0);
    expect(computeDaysTogether('2027-01-01', today)).toBe(0);
  });
});
