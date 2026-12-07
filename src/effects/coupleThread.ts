import type { FrameResult, Point2D } from '../types';
import type { Effect } from './effect';
import { drawMiniHeart } from './particles';

export class CoupleThreadEffect implements Effect {
  readonly id = 'coupleThread' as const;
  private time = 0;
  private sagOffset = 0;
  private sagVelocity = 0;

  async init(): Promise<void> {}

  update(frame: FrameResult, dt: number): void {
    this.time += dt;
    const targetSag = 0.06 + frame.motionEnergy * 0.05;
    const springForce = (targetSag - this.sagOffset) * 18;
    this.sagVelocity = (this.sagVelocity + springForce * dt) * 0.88;
    this.sagOffset += this.sagVelocity * dt;
  }

  draw(ctx: CanvasRenderingContext2D, frame: FrameResult): void {
    if (frame.faces.length < 2) return;

    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const a = frame.faces[0]!.smoothedAnchors.leftCheek;
    const b = frame.faces[1]!.smoothedAnchors.rightCheek;

    const p0: Point2D = { x: a.x * w, y: a.y * h };
    const p2: Point2D = { x: b.x * w, y: b.y * h };
    const midX = (p0.x + p2.x) * 0.5;
    const wobble = Math.sin(this.time * 3.1) * h * 0.015;
    const ctrl: Point2D = {
      x: midX,
      y: (p0.y + p2.y) * 0.5 + this.sagOffset * h + wobble,
    };

    const distNorm = frame.kissDistanceNorm ?? 2.4;
    const closeness = Math.max(0.25, Math.min(1, 1.8 - distNorm * 0.55));

    ctx.save();
    ctx.strokeStyle = `rgba(242, 130, 160, ${0.55 + closeness * 0.45})`;
    ctx.lineWidth = 2.4 + closeness * 2.2;
    ctx.shadowColor = '#F2C6CE';
    ctx.shadowBlur = 10 + closeness * 14;

    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(ctrl.x, ctrl.y, p2.x, p2.y);
    ctx.stroke();

    // Small hearts traveling along the thread
    const count = frame.autoDegraded ? 2 : 3;
    for (let i = 0; i < count; i += 1) {
      const t = (this.time * 0.38 + i / count) % 1;
      const pt = evalQuadBezier(p0, ctrl, p2, t);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.fillStyle = i % 2 === 0 ? '#DFBA78' : '#F2C6CE';
      drawMiniHeart(ctx, 9 + closeness * 4);
      ctx.restore();
    }
    ctx.restore();
  }

  dispose(): void {}
}

function evalQuadBezier(p0: Point2D, p1: Point2D, p2: Point2D, t: number): Point2D {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}
