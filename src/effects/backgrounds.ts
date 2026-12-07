import type { BackgroundId, FrameResult, SegmentationData } from '../types';
import type { BackgroundAwareEffect } from './effect';

export class BackgroundsEffect implements BackgroundAwareEffect {
  readonly id = 'backgrounds' as const;
  private activeBg: BackgroundId = 'none';
  private time = 0;

  private bgCache = new Map<string, HTMLCanvasElement>();
  private maskCanvas = document.createElement('canvas');
  private maskCtx = this.maskCanvas.getContext('2d');
  private maskImageData: ImageData | null = null;
  private personCanvas = document.createElement('canvas');
  private personCtx = this.personCanvas.getContext('2d');

  async init(): Promise<void> {}

  setBackground(bg: BackgroundId): void {
    this.activeBg = bg;
  }

  update(_frame: FrameResult, dt: number): void {
    this.time += dt;
  }

  draw(ctx: CanvasRenderingContext2D, frame: FrameResult): void {
    // Background compositing requires video source; use drawCompositedVideo instead.
    void ctx;
    void frame;
  }

  drawCompositedVideo(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    frame: FrameResult,
    bgOverride?: BackgroundId,
  ): void {
    const bg = bgOverride ?? this.activeBg;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    if (bg === 'none' || !frame.segmentation || !this.personCtx || !this.maskCtx) {
      drawMirroredVideo(ctx, video, w, h);
      return;
    }

    this.ensureBuffers(w, h, frame.segmentation);
    const bgLayer = this.getOrBuildBackground(bg, w, h);
    ctx.drawImage(bgLayer, 0, 0, w, h);
    if (bg === 'starry_night' && !frame.autoDegraded) {
      drawTwinkleStars(ctx, w, h, this.time);
    }

    this.renderAlphaMask(frame.segmentation);
    this.personCtx.clearRect(0, 0, w, h);
    this.personCtx.save();
    drawMirroredVideo(this.personCtx, video, w, h);
    this.personCtx.globalCompositeOperation = 'destination-in';
    this.personCtx.filter = 'blur(2.5px)';
    this.personCtx.drawImage(this.maskCanvas, 0, 0, w, h);
    this.personCtx.filter = 'none';
    this.personCtx.restore();

    ctx.drawImage(this.personCanvas, 0, 0, w, h);
  }

  private ensureBuffers(w: number, h: number, seg: SegmentationData): void {
    if (this.personCanvas.width !== w || this.personCanvas.height !== h) {
      this.personCanvas.width = w;
      this.personCanvas.height = h;
    }
    if (this.maskCanvas.width !== seg.width || this.maskCanvas.height !== seg.height) {
      this.maskCanvas.width = seg.width;
      this.maskCanvas.height = seg.height;
      this.maskImageData = this.maskCtx?.createImageData(seg.width, seg.height) ?? null;
    }
  }

  private renderAlphaMask(seg: SegmentationData): void {
    if (!this.maskCtx || !this.maskImageData) return;
    const pixels = this.maskImageData.data;
    const mask = seg.mask;
    for (let i = 0; i < mask.length; i += 1) {
      const conf = mask[i] ?? 0;
      const smoothed = Math.max(0, Math.min(1, (conf - 0.35) / 0.35));
      const p = i * 4;
      pixels[p] = 255;
      pixels[p + 1] = 255;
      pixels[p + 2] = 255;
      pixels[p + 3] = (smoothed * 255) | 0;
    }
    this.maskCtx.putImageData(this.maskImageData, 0, 0);
  }

  private getOrBuildBackground(bg: BackgroundId, w: number, h: number): HTMLCanvasElement {
    const key = `${bg}:${w}x${h}`;
    const existing = this.bgCache.get(key);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const bctx = canvas.getContext('2d');
    if (bctx) {
      if (bg === 'starry_night') paintStarryNight(bctx, w, h);
      else if (bg === 'flower_garden') paintFlowerGarden(bctx, w, h);
      else if (bg === 'paris_dusk') paintParisDusk(bctx, w, h);
    }
    this.bgCache.set(key, canvas);
    return canvas;
  }

  dispose(): void {
    this.bgCache.clear();
    this.maskImageData = null;
  }
}

export function drawMirroredVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.scale(-1, 1);
  ctx.drawImage(video, -w, 0, w, h);
  ctx.restore();
}

function paintStarryNight(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0D1326');
  grad.addColorStop(0.65, '#1B2444');
  grad.addColorStop(1, '#2D213B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(250, 244, 236, 0.72)';
  for (let i = 0; i < 65; i += 1) {
    const sx = ((i * 197) % 1000) / 1000 * w;
    const sy = ((i * 313) % 720) / 1000 * h;
    const r = (i % 3) * 0.7 + 0.8;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTwinkleStars(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  ctx.save();
  for (let i = 0; i < 14; i += 1) {
    const x = ((i * 173 + 41) % 1000) / 1000 * w;
    const y = ((i * 229 + 19) % 580) / 1000 * h;
    const alpha = 0.25 + 0.7 * Math.abs(Math.sin(time * 2.2 + i));
    ctx.fillStyle = `rgba(223, 186, 120, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function paintFlowerGarden(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2B1F30');
  grad.addColorStop(0.55, '#593346');
  grad.addColorStop(1, '#2A3A2E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 24; i += 1) {
    const x = ((i * 139) % 1000) / 1000 * w;
    const y = h * 0.62 + ((i * 97) % 350) / 1000 * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(242, 198, 206, 0.35)' : 'rgba(223, 186, 120, 0.32)';
    ctx.beginPath();
    ctx.arc(x, y, 16 + (i % 4) * 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintParisDusk(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#1B1F3B');
  grad.addColorStop(0.62, '#6A2E46');
  grad.addColorStop(1, '#C47B6A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle Eiffel tower silhouette on left third
  const tx = w * 0.16;
  const baseY = h * 0.92;
  const topY = h * 0.24;
  ctx.fillStyle = 'rgba(18, 22, 36, 0.62)';
  ctx.beginPath();
  ctx.moveTo(tx, topY);
  ctx.lineTo(tx - w * 0.06, baseY);
  ctx.lineTo(tx - w * 0.02, baseY);
  ctx.arc(tx, baseY, w * 0.02, Math.PI, 0, false);
  ctx.lineTo(tx + w * 0.06, baseY);
  ctx.closePath();
  ctx.fill();

  ctx.fillRect(0, baseY, w, h - baseY);
}
