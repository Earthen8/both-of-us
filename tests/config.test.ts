import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/config/config.default';
import { mergeConfig } from '../src/config/index';

describe('config/index', () => {
  it('deep-merges local overrides without mutating DEFAULT_CONFIG', () => {
    const merged = mergeConfig(DEFAULT_CONFIG, {
      couple: { nameA: 'Raka', nameB: 'Nadia' },
      strip: { style: 'clean' },
    });

    expect(merged.couple.nameA).toBe('Raka');
    expect(merged.couple.nameB).toBe('Nadia');
    expect(merged.couple.anniversaryDate).toBe(DEFAULT_CONFIG.couple.anniversaryDate);
    expect(merged.strip.style).toBe('clean');
    expect(DEFAULT_CONFIG.couple.nameA).toBe('Aku');
  });

  it('keeps default 4 poses if override poses length is not 4', () => {
    const merged = mergeConfig(DEFAULT_CONFIG, {
      poses: [{ id: 'only-one' }],
    });
    expect(merged.poses).toHaveLength(4);
    expect(merged.poses[0].id).toBe(DEFAULT_CONFIG.poses[0].id);
  });
});
