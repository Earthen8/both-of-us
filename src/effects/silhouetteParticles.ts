import type { FrameResult } from '../types';
import type { Effect } from './effect';
import { ParticlePool } from './particles';

export class SilhouetteParticlesEffect implements Effect {
  readonly id = 'silhouetteParticles' as const;
  private readonly pool = new ParticlePool(90);
  private spawnTimer = 0;

  async init(): Promise<void> {}

  update(frame: FrameResult, dt: number): void {
    this.pool.update(dt);
    this.spawnTimer += dt;
    if (frame.autoDegraded || !frame.segmentation || frame.motionEnergy < 0.08) return;
    if (this.spawnTimer < 0.09) return;
    this.spawnTimer = 0;

    const seg = frame.segmentation;
    const w = frame.videoWidth;
    const h = frame.videoHeight;
    let spawned = 0;

    for (let attempt = 0; attempt < 28 && spawned < 6; attempt += 1) {
      const gx = 1 + Math.floor(Math.random() * Math.max(1, seg.width - 2));
      const gy = 1 + Math.floor(Math.random() * Math.max(1, seg.height - 2));
      const c = seg.mask[gy * seg.width + gx] ?? 0;
      const right = seg.mask[gy * seg.width + gx + 1] ?? 0;
      if (Math.abs(c - right) > 0.35) {
        spawned += 1;
        this.pool.spawn({
          kind: attempt % 2 === 0 ? 'firefly' : 'petal',
          x: (gx / seg.width) * w,
          y: (gy / seg.height) * h,
          vx: (Math.random() - 0.5) * 45,
          vy: -20 - Math.random() * 35,
          size: 7 + Math.random() * 4,
          maxLife: 1.3,
          rotation: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 2,
          color: attempt % 2 === 0 ? '#DFBA78' : '#F2C6CE',
        });
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.pool.draw(ctx);
  }

  dispose(): void {
    this.pool.clear();
  }
}
