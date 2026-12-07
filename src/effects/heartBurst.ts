import type { FrameResult } from '../types';
import type { Effect } from './effect';
import { ParticlePool } from './particles';

export class HeartBurstEffect implements Effect {
  readonly id = 'heartBurst' as const;
  private readonly pool = new ParticlePool(120);

  async init(): Promise<void> {}

  burstAt(normX: number, normY: number, canvasW: number, canvasH: number, reduced = false): void {
    const cx = normX * canvasW;
    const cy = normY * canvasH;
    const count = reduced ? 14 : 28;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const speed = 75 + Math.random() * 145;
      this.pool.spawn({
        kind: i % 3 === 0 ? 'sparkle' : 'heart',
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 10 + Math.random() * 8,
        maxLife: 1.15 + Math.random() * 0.45,
        rotation: (Math.random() - 0.5) * 0.8,
        vRot: (Math.random() - 0.5) * 2.5,
        color: i % 2 === 0 ? '#F2C6CE' : '#DFBA78',
      });
    }
  }

  update(_frame: FrameResult, dt: number): void {
    this.pool.update(dt);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.pool.draw(ctx);
  }

  dispose(): void {
    this.pool.clear();
  }
}
