import type { FrameResult, Point2D } from '../types';
import type { Effect } from './effect';
import { ParticlePool } from './particles';

export class SparkleBlushEffect implements Effect {
  readonly id = 'sparkleBlush' as const;
  private readonly sparkles = new ParticlePool(64);
  private spawnClock = 0;

  async init(): Promise<void> {}

  update(frame: FrameResult, dt: number): void {
    this.sparkles.update(dt);
    this.spawnClock += dt;

    if (!frame.autoDegraded && this.spawnClock > 0.14 && frame.faces.length > 0) {
      this.spawnClock = 0;
      const w = frame.videoWidth;
      const h = frame.videoHeight;
      for (const face of frame.faces) {
        const cheek = Math.random() > 0.5 ? face.smoothedAnchors.leftCheek : face.smoothedAnchors.rightCheek;
        this.sparkles.spawn({
          kind: 'sparkle',
          x: cheek.x * w + (Math.random() - 0.5) * face.faceWidth * w * 0.24,
          y: cheek.y * h + (Math.random() - 0.5) * face.faceWidth * h * 0.14,
          vx: (Math.random() - 0.5) * 16,
          vy: -12 - Math.random() * 14,
          size: 5 + Math.random() * 5,
          maxLife: 0.9,
          rotation: Math.random() * Math.PI,
          vRot: 1.5,
          color: Math.random() > 0.4 ? '#DFBA78' : '#FAF4EC',
        });
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, frame: FrameResult): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    for (const face of frame.faces) {
      const r = face.faceWidth * w * 0.14;
      drawCheekGlow(ctx, face.smoothedAnchors.leftCheek, w, h, r);
      drawCheekGlow(ctx, face.smoothedAnchors.rightCheek, w, h, r);
    }
    this.sparkles.draw(ctx);
  }

  dispose(): void {
    this.sparkles.clear();
  }
}

function drawCheekGlow(
  ctx: CanvasRenderingContext2D,
  point: Point2D,
  w: number,
  h: number,
  radius: number,
): void {
  const x = point.x * w;
  const y = point.y * h;
  const grad = ctx.createRadialGradient(x, y, radius * 0.1, x, y, radius);
  grad.addColorStop(0, 'rgba(242, 146, 168, 0.48)');
  grad.addColorStop(1, 'rgba(242, 146, 168, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}
