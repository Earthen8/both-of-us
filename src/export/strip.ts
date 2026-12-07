import type { AppConfig, StripStyle } from '../types';
import { applyFilmGrain, applyWarmVintageGrade } from './filmGrain';

export const STRIP_WIDTH = 600;
export const STRIP_HEIGHT = 1800;

export interface StripSlotRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StripLayout {
  width: number;
  height: number;
  slots: [StripSlotRect, StripSlotRect, StripSlotRect, StripSlotRect];
  footerY: number;
  footerHeight: number;
}

export function computeStripLayout(): StripLayout {
  const paddingX = 36;
  const topMargin = 42;
  const gapY = 24;
  const slotWidth = STRIP_WIDTH - paddingX * 2;
  const slotHeight = 368;

  const slots: StripSlotRect[] = [];
  for (let i = 0; i < 4; i += 1) {
    slots.push({
      x: paddingX,
      y: topMargin + i * (slotHeight + gapY),
      width: slotWidth,
      height: slotHeight,
    });
  }

  const lastSlot = slots[3]!;
  const footerY = lastSlot.y + lastSlot.height + 24;
  return {
    width: STRIP_WIDTH,
    height: STRIP_HEIGHT,
    slots: slots as [StripSlotRect, StripSlotRect, StripSlotRect, StripSlotRect],
    footerY,
    footerHeight: STRIP_HEIGHT - footerY - 24,
  };
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export function computeCoverCrop(
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
): CropRect {
  const srcRatio = srcWidth / Math.max(srcHeight, 1);
  const dstRatio = dstWidth / Math.max(dstHeight, 1);

  if (srcRatio > dstRatio) {
    const sw = srcHeight * dstRatio;
    return { sx: (srcWidth - sw) * 0.5, sy: 0, sw, sh: srcHeight };
  }
  const sh = srcWidth / dstRatio;
  return { sx: 0, sy: (srcHeight - sh) * 0.5, sw: srcWidth, sh };
}

interface PaletteForStyle {
  paper: string;
  ink: string;
  accent: string;
  muted: string;
}

function getStylePalette(style: StripStyle): PaletteForStyle {
  if (style === 'clean') {
    return { paper: '#FFFFFF', ink: '#121624', accent: '#7A1D33', muted: '#524A4E' };
  }
  if (style === 'pastel') {
    return { paper: '#FDF2F4', ink: '#2B1B24', accent: '#8A223A', muted: '#694B57' };
  }
  return { paper: '#F7EFE3', ink: '#1D1816', accent: '#7A1D33', muted: '#524A4E' };
}

export function renderPhotoStrip(
  frames: ReadonlyArray<HTMLCanvasElement | null>,
  config: AppConfig,
  styleOverride?: StripStyle,
  dateNow = new Date(),
): HTMLCanvasElement {
  const style = styleOverride ?? config.strip.style;
  const palette = getStylePalette(style);
  const layout = computeStripLayout();

  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, layout.width, layout.height);

  drawCornerTicks(ctx, layout.width, layout.height, palette.accent);

  layout.slots.forEach((slot, idx) => {
    const frame = frames[idx] ?? null;
    drawSlotFrame(ctx, frame, slot, style, idx);
  });

  drawStripFooter(ctx, layout, config, palette, dateNow);
  if (style === 'vintage') {
    applyFilmGrain(ctx, layout.width, layout.height, 8, 2026);
  }
  return canvas;
}

function drawCornerTicks(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  const m = 18;
  const len = 14;
  ctx.beginPath();
  ctx.moveTo(m, m + len);
  ctx.lineTo(m, m);
  ctx.lineTo(m + len, m);
  ctx.moveTo(width - m - len, height - m);
  ctx.lineTo(width - m, height - m);
  ctx.lineTo(width - m, height - m - len);
  ctx.stroke();
  ctx.restore();
}

function drawSlotFrame(
  ctx: CanvasRenderingContext2D,
  frame: HTMLCanvasElement | null,
  slot: StripSlotRect,
  style: StripStyle,
  index: number,
): void {
  ctx.save();
  ctx.fillStyle = '#121624';
  ctx.fillRect(slot.x, slot.y, slot.width, slot.height);

  if (frame && frame.width > 0 && frame.height > 0) {
    const crop = computeCoverCrop(frame.width, frame.height, slot.width, slot.height);
    ctx.drawImage(frame, crop.sx, crop.sy, crop.sw, crop.sh, slot.x, slot.y, slot.width, slot.height);
    if (style === 'vintage') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(slot.x, slot.y, slot.width, slot.height);
      ctx.clip();
      ctx.translate(slot.x, slot.y);
      applyWarmVintageGrade(ctx, slot.width, slot.height);
      ctx.restore();
    }
  } else {
    ctx.fillStyle = '#FAF4EC';
    ctx.font = '600 22px "Cormorant Garamond", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Pose ${index + 1}`, slot.x + slot.width * 0.5, slot.y + slot.height * 0.5);
  }
  ctx.restore();
}

function drawStripFooter(
  ctx: CanvasRenderingContext2D,
  layout: StripLayout,
  config: AppConfig,
  palette: PaletteForStyle,
  dateNow: Date,
): void {
  const centerX = layout.width * 0.5;
  ctx.save();
  ctx.textAlign = 'center';

  ctx.fillStyle = palette.accent;
  ctx.font = '600 28px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(`${config.couple.nameA} & ${config.couple.nameB}`, centerX, layout.footerY + 34);

  ctx.fillStyle = palette.ink;
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  wrapCenteredText(ctx, config.strip.footerText, centerX, layout.footerY + 68, layout.width - 84, 24);

  if (config.strip.footerDate) {
    const formatted = dateNow.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    ctx.fillStyle = palette.muted;
    ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(formatted, centerX, layout.height - 34);
  }
  ctx.restore();
}

function wrapCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
): void {
  const words = text.split(/\s+/);
  let line = '';
  let y = startY;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = word;
      y += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
  }
}

export async function canvasToPngBlobWithDpi(canvas: HTMLCanvasElement, dpi = 300): Promise<Blob> {
  const rawBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!rawBlob) {
    throw new Error('Gagal membuat PNG dari canvas.');
  }
  const bytes = new Uint8Array(await rawBlob.arrayBuffer());
  const withDpi = injectPngPhysChunk(bytes, dpi);
  return new Blob([withDpi.buffer as ArrayBuffer], { type: 'image/png' });
}

export function injectPngPhysChunk(pngBytes: Uint8Array, dpi: number): Uint8Array {
  const PNG_SIG_LEN = 8;
  const IHDR_CHUNK_TOTAL = 25;
  if (pngBytes.length < PNG_SIG_LEN + IHDR_CHUNK_TOTAL) return pngBytes;

  const ppm = Math.round(dpi / 0.0254);
  const chunkData = new Uint8Array(9);
  const view = new DataView(chunkData.buffer);
  view.setUint32(0, ppm, false);
  view.setUint32(4, ppm, false);
  chunkData[8] = 1;

  const typeBytes = new TextEncoder().encode('pHYs');
  const fullChunk = new Uint8Array(4 + 4 + 9 + 4);
  const fullView = new DataView(fullChunk.buffer);
  fullView.setUint32(0, 9, false);
  fullChunk.set(typeBytes, 4);
  fullChunk.set(chunkData, 8);
  const crc = crc32(fullChunk.subarray(4, 17));
  fullView.setUint32(17, crc, false);

  const insertAt = PNG_SIG_LEN + IHDR_CHUNK_TOTAL;
  const out = new Uint8Array(pngBytes.length + fullChunk.length);
  out.set(pngBytes.subarray(0, insertAt), 0);
  out.set(fullChunk, insertAt);
  out.set(pngBytes.subarray(insertAt), insertAt + fullChunk.length);
  return out;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = (CRC_TABLE[(c ^ (bytes[i] ?? 0)) & 0xff] ?? 0) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
