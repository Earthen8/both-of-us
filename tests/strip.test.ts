import { describe, expect, it } from 'vitest';
import { PRINT_SHEET_HEIGHT, PRINT_SHEET_WIDTH } from '../src/export/printSheet';
import {
  computeCoverCrop,
  computeStripLayout,
  injectPngPhysChunk,
  STRIP_HEIGHT,
  STRIP_WIDTH,
} from '../src/export/strip';

describe('export/strip', () => {
  it('computes 600x1800 strip layout with 4 non-overlapping slots and footer', () => {
    const layout = computeStripLayout();
    expect(layout.width).toBe(600);
    expect(layout.height).toBe(1800);
    expect(PRINT_SHEET_WIDTH).toBe(STRIP_WIDTH * 2);
    expect(PRINT_SHEET_HEIGHT).toBe(STRIP_HEIGHT);

    for (let i = 0; i < 4; i += 1) {
      const slot = layout.slots[i]!;
      expect(slot.x).toBeGreaterThan(0);
      expect(slot.x + slot.width).toBeLessThan(layout.width);
      if (i > 0) {
        const prev = layout.slots[i - 1]!;
        expect(slot.y).toBeGreaterThan(prev.y + prev.height);
      }
    }
    expect(layout.footerY).toBeGreaterThan(layout.slots[3].y + layout.slots[3].height);
    expect(layout.footerHeight).toBeGreaterThan(100);
  });

  it('computeCoverCrop center-crops wider and taller sources without stretching', () => {
    const wider = computeCoverCrop(1280, 720, 528, 368);
    expect(wider.sy).toBe(0);
    expect(wider.sh).toBe(720);
    expect(wider.sx).toBeGreaterThan(0);

    const taller = computeCoverCrop(600, 900, 528, 368);
    expect(taller.sx).toBe(0);
    expect(taller.sw).toBe(600);
    expect(taller.sy).toBeGreaterThan(0);
  });

  it('injectPngPhysChunk inserts a valid pHYs chunk for 300 DPI', () => {
    const fakePng = new Uint8Array(40);
    fakePng.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
    const out = injectPngPhysChunk(fakePng, 300);
    expect(out.length).toBe(fakePng.length + 21);
    const tag = new TextDecoder().decode(out.subarray(37, 41));
    expect(tag).toBe('pHYs');
  });
});
