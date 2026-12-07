import type { FrameResult } from '../types';
import type { Effect } from './effect';

interface ButterflyAgent {
  x: number;
  y: number;
  vx: number;
  vy: number;
  orbitAngle: number;
  orbitSpeed: number;
  flapPhase: number;
  color: string;
  size: number;
}

export class ButterfliesEffect implements Effect {
  readonly id = 'butterflies' as const;
  private time = 0;
  private readonly agents: ButterflyAgent[] = Array.from({ length: 6 }, (_, i) => ({
    x: 0.2 + i * 0.12,
    y: 0.25 + (i % 3) * 0.15,
    vx: 0,
    vy: 0,
    orbitAngle: i * 1.1,
    orbitSpeed: 0.7 + (i % 3) * 0.25,
    flapPhase: i * 0.9,
    color: i % 2 === 0 ? '#F2C6CE' : '#DFBA78',
    size: 13 + (i % 3) * 3,
  }));

  async init(): Promise<void> {}

  update(frame: FrameResult, dt: number): void {
    this.time += dt;
    const count = frame.autoDegraded ? 3 : this.agents.length;
    for (let i = 0; i < count; i += 1) {
      const b = this.agents[i]!;
      b.orbitAngle += b.orbitSpeed * dt;
      b.flapPhase += dt * 11;

      const targetFace = frame.faces[i % Math.max(1, frame.faces.length)];
      const anchorX = targetFace ? targetFace.smoothedAnchors.forehead.x : 0.5;
      const anchorY = targetFace ? targetFace.smoothedAnchors.forehead.y - 0.08 : 0.4;
      const goalX = anchorX + Math.cos(b.orbitAngle) * 0.14;
      const goalY = anchorY + Math.sin(b.orbitAngle * 1.4) * 0.08;

      b.vx += (goalX - b.x) * 3.5 * dt;
      b.vy += (goalY - b.y) * 3.5 * dt;
      b.vx *= 0.92;
      b.vy *= 0.92;
      b.x += b.vx;
      b.y += b.vy;
    }
  }

  draw(ctx: CanvasRenderingContext2D, frame: FrameResult): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const count = frame.autoDegraded ? 3 : this.agents.length;

    ctx.save();
    for (let i = 0; i < count; i += 1) {
      const b = this.agents[i]!;
      const px = b.x * w;
      const py = b.y * h;
      const flap = 0.3 + 0.7 * Math.abs(Math.sin(b.flapPhase));
      const heading = Math.atan2(b.vy, b.vx) * 0.25;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(heading);
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = b.color;

      // Left wing pair
      ctx.beginPath();
      ctx.ellipse(-b.size * 0.45 * flap, -b.size * 0.2, b.size * 0.55 * flap, b.size * 0.42, -0.35, 0, Math.PI * 2);
      ctx.ellipse(-b.size * 0.35 * flap, b.size * 0.28, b.size * 0.38 * flap, b.size * 0.3, 0.35, 0, Math.PI * 2);
      ctx.fill();

      // Right wing pair
      ctx.beginPath();
      ctx.ellipse(b.size * 0.45 * flap, -b.size * 0.2, b.size * 0.55 * flap, b.size * 0.42, 0.35, 0, Math.PI * 2);
      ctx.ellipse(b.size * 0.35 * flap, b.size * 0.28, b.size * 0.38 * flap, b.size * 0.3, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FAF4EC';
      ctx.fillRect(-1.2, -b.size * 0.35, 2.4, b.size * 0.7);
      ctx.restore();
    }
    ctx.restore();
  }

  dispose(): void {}
}
