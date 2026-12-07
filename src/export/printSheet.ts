import { STRIP_HEIGHT, STRIP_WIDTH } from './strip';

export const PRINT_SHEET_WIDTH = 1200;
export const PRINT_SHEET_HEIGHT = 1800;

export function renderPrintSheet(stripCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = PRINT_SHEET_WIDTH;
  sheet.height = PRINT_SHEET_HEIGHT;
  const ctx = sheet.getContext('2d');
  if (!ctx) return sheet;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PRINT_SHEET_WIDTH, PRINT_SHEET_HEIGHT);

  ctx.drawImage(stripCanvas, 0, 0, STRIP_WIDTH, STRIP_HEIGHT);
  ctx.drawImage(stripCanvas, STRIP_WIDTH, 0, STRIP_WIDTH, STRIP_HEIGHT);

  drawCropGuides(ctx);
  return sheet;
}

function drawCropGuides(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(18, 22, 36, 0.38)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([10, 10]);

  // Center cut line separating the two 2x6 inch strips
  ctx.beginPath();
  ctx.moveTo(STRIP_WIDTH, 0);
  ctx.lineTo(STRIP_WIDTH, PRINT_SHEET_HEIGHT);
  ctx.stroke();

  // Solid edge crop marks at top, bottom, and corners
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(18, 22, 36, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(STRIP_WIDTH, 0);
  ctx.lineTo(STRIP_WIDTH, 24);
  ctx.moveTo(STRIP_WIDTH, PRINT_SHEET_HEIGHT - 24);
  ctx.lineTo(STRIP_WIDTH, PRINT_SHEET_HEIGHT);
  ctx.stroke();
  ctx.restore();
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
