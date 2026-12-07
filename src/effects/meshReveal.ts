import { FACE_REVEAL_PATHS } from '../core/landmarks';
import type { FrameResult } from '../types';
import type { Effect } from './effect';

export class MeshRevealEffect implements Effect {
  readonly id = 'meshReveal' as const;
  private elapsed = 0;
  private readonly duration = 2.2;
  private active = false;

  async init(): Promise<void> {}

  trigger(): void {
    this.elapsed = 0;
    this.active = true;
  }

  isFinished(): boolean {
    return !this.active || this.elapsed >= this.duration;
  }

  update(_frame: FrameResult, dt: number): void {
    if (!this.active) return;
    this.elapsed += dt;
    if (this.elapsed >= this.duration) {
      this.active = false;
    }
  }

  draw(ctx: CanvasRenderingContext2D, frame: FrameResult): void {
    if (!this.active || frame.faces.length === 0) return;

    const progress = Math.min(1, this.elapsed / this.duration);
    const alpha = progress < 0.7 ? Math.min(1, progress / 0.25) : Math.max(0, (1 - progress) / 0.3);
    const scanY = progress * ctx.canvas.height;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = '#DFBA78';
    ctx.lineWidth = 1.4;
    ctx.shadowColor = '#F2C6CE';
    ctx.shadowBlur = 8;

    for (const face of frame.faces) {
      for (const loop of FACE_REVEAL_PATHS) {
        ctx.beginPath();
        let started = false;
        for (const idx of loop) {
          const pt = face.landmarks[idx];
          if (!pt) continue;
          const x = pt.x * w;
          const y = pt.y * h;
          if (y > scanY + 40) continue;
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  dispose(): void {
    this.active = false;
  }
}
