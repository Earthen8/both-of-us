import type { FrameResult, TrackedFace } from '../types';
import type { Effect } from './effect';
import { ParticlePool } from './particles';

export class FlowerCrownEffect implements Effect {
  readonly id = 'flowerCrown' as const;
  private time = 0;
  private readonly petals = new ParticlePool(70);
  private petalTimer = 0;

  async init(): Promise<void> {}

  update(frame: FrameResult, dt: number): void {
    this.time += dt;
    this.petalTimer += dt;
    this.petals.update(dt);

    if (!frame.autoDegraded && this.petalTimer > 0.24 && frame.faces.length > 0) {
      this.petalTimer = 0;
      const w = frame.videoWidth;
      const h = frame.videoHeight;
      for (const face of frame.faces) {
        const crownX = face.smoothedAnchors.forehead.x * w + (Math.random() - 0.5) * face.faceWidth * w * 0.7;
        const crownY = face.smoothedAnchors.forehead.y * h - face.faceWidth * h * 0.14;
        this.petals.spawn({
          kind: 'petal',
          x: crownX,
          y: crownY,
          vx: (Math.random() - 0.5) * 28,
          vy: 18 + Math.random() * 20,
          size: 7 + Math.random() * 5,
          maxLife: 1.8,
          rotation: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 2.5,
          color: face.personIndex === 0 ? '#F2C6CE' : '#DFBA78',
        });
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, frame: FrameResult): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    for (const face of frame.faces) {
      this.drawCrownOnFace(ctx, face, w, h);
    }
    this.petals.draw(ctx);
  }

  private drawCrownOnFace(
    ctx: CanvasRenderingContext2D,
    face: TrackedFace,
    canvasW: number,
    canvasH: number,
  ): void {
    const anchor = face.smoothedAnchors.forehead;
    const facePx = face.faceWidth * canvasW;
    const cx = anchor.x * canvasW;
    const cy = anchor.y * canvasH - facePx * 0.12;
    const sway = Math.sin(this.time * 2.1 + face.personIndex * 1.5) * 0.03;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(face.headRoll + sway);

    const petalColor = face.personIndex === 0 ? '#F2C6CE' : '#FAF4EC';
    const centerColor = face.personIndex === 0 ? '#DFBA78' : '#C94B67';

    // Thin botanical vine arc
    ctx.strokeStyle = '#6E9B7B';
    ctx.lineWidth = Math.max(2, facePx * 0.015);
    ctx.beginPath();
    ctx.arc(0, facePx * 0.25, facePx * 0.56, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    const offsets = [-0.42, -0.22, 0, 0.22, 0.42];
    for (let i = 0; i < offsets.length; i += 1) {
      const t = offsets[i]!;
      const fx = t * facePx * 1.05;
      const fy = Math.pow(t * 1.35, 2) * facePx * 0.22 - facePx * 0.04;
      const radius = (i === 2 ? 0.095 : 0.075) * facePx;
      drawBlossom(ctx, fx, fy, radius, petalColor, centerColor, this.time + i);
    }
    ctx.restore();
  }

  dispose(): void {
    this.petals.clear();
  }
}

function drawBlossom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  petalColor: string,
  centerColor: string,
  phase: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase) * 0.08);
  ctx.fillStyle = petalColor;
  for (let p = 0; p < 5; p += 1) {
    ctx.save();
    ctx.rotate((p * Math.PI * 2) / 5);
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.65, size * 0.36, size * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
