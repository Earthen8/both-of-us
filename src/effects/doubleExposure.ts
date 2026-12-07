import type { FrameResult, MemoryPhotoConfig, SegmentationData } from '../types';
import type { Effect } from './effect';

export class DoubleExposureEffect implements Effect {
  readonly id = 'doubleExposure' as const;
  private images: HTMLImageElement[] = [];
  private time = 0;
  private maskCanvas = document.createElement('canvas');
  private maskCtx = this.maskCanvas.getContext('2d');
  private maskData: ImageData | null = null;
  private layerCanvas = document.createElement('canvas');
  private layerCtx = this.layerCanvas.getContext('2d');

  constructor(private readonly photos: MemoryPhotoConfig[] = []) {}

  async init(): Promise<void> {
    const loaded: HTMLImageElement[] = [];
    for (const item of this.photos) {
      const img = await loadImageSafe(item.file);
      if (img) loaded.push(img);
    }
    this.images = loaded;
  }

  update(_frame: FrameResult, dt: number): void {
    this.time += dt;
  }

  draw(ctx: CanvasRenderingContext2D, frame: FrameResult): void {
    if (!frame.segmentation || !this.maskCtx || !this.layerCtx || this.images.length === 0) {
      return;
    }

    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    this.ensureBuffers(w, h, frame.segmentation);
    this.renderSilhouetteMask(frame.segmentation);

    const idx = Math.floor(this.time / 4) % this.images.length;
    const photo = this.images[idx];
    if (!photo) return;

    this.layerCtx.clearRect(0, 0, w, h);
    this.layerCtx.drawImage(photo, 0, 0, w, h);
    this.layerCtx.globalCompositeOperation = 'destination-in';
    this.layerCtx.drawImage(this.maskCanvas, 0, 0, w, h);
    this.layerCtx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalAlpha = 0.36;
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(this.layerCanvas, 0, 0, w, h);
    ctx.restore();
  }

  private ensureBuffers(w: number, h: number, seg: SegmentationData): void {
    if (this.layerCanvas.width !== w || this.layerCanvas.height !== h) {
      this.layerCanvas.width = w;
      this.layerCanvas.height = h;
    }
    if (this.maskCanvas.width !== seg.width || this.maskCanvas.height !== seg.height) {
      this.maskCanvas.width = seg.width;
      this.maskCanvas.height = seg.height;
      this.maskData = this.maskCtx?.createImageData(seg.width, seg.height) ?? null;
    }
  }

  private renderSilhouetteMask(seg: SegmentationData): void {
    if (!this.maskCtx || !this.maskData) return;
    const px = this.maskData.data;
    for (let i = 0; i < seg.mask.length; i += 1) {
      const alpha = (seg.mask[i] ?? 0) > 0.5 ? 255 : 0;
      const p = i * 4;
      px[p] = 255;
      px[p + 1] = 255;
      px[p + 2] = 255;
      px[p + 3] = alpha;
    }
    this.maskCtx.putImageData(this.maskData, 0, 0);
  }

  dispose(): void {
    this.images = [];
    this.maskData = null;
  }
}

function loadImageSafe(file: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const src = file.startsWith('/') ? file : `/${file}`;
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
