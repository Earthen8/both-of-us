export type ParticleKind = 'heart' | 'petal' | 'sparkle' | 'firefly';

export interface Particle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
  color: string;
}

export class ParticlePool {
  private readonly pool: Particle[];

  constructor(capacity = 180) {
    this.pool = Array.from({ length: capacity }, () => ({
      active: false,
      kind: 'sparkle',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      life: 0,
      maxLife: 1,
      rotation: 0,
      vRot: 0,
      color: '#F2C6CE',
    }));
  }

  spawn(params: Omit<Particle, 'active' | 'life'>): void {
    for (const p of this.pool) {
      if (!p.active) {
        p.active = true;
        p.kind = params.kind;
        p.x = params.x;
        p.y = params.y;
        p.vx = params.vx;
        p.vy = params.vy;
        p.size = params.size;
        p.life = 0;
        p.maxLife = params.maxLife;
        p.rotation = params.rotation;
        p.vRot = params.vRot;
        p.color = params.color;
        return;
      }
    }
  }

  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
      if (p.kind === 'heart' || p.kind === 'petal') {
        p.vy += 18 * dt;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const p of this.pool) {
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.kind === 'heart') {
        drawMiniHeart(ctx, p.size);
      } else if (p.kind === 'petal') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.65, p.size * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'firefly') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawFourPointStar(ctx, p.size);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  clear(): void {
    for (const p of this.pool) {
      p.active = false;
    }
  }
}

export function drawMiniHeart(ctx: CanvasRenderingContext2D, size: number): void {
  const s = size * 0.55;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.8);
  ctx.bezierCurveTo(-s * 1.3, 0, -s * 0.9, -s * 1.1, 0, -s * 0.35);
  ctx.bezierCurveTo(s * 0.9, -s * 1.1, s * 1.3, 0, 0, s * 0.8);
  ctx.fill();
}

export function drawFourPointStar(ctx: CanvasRenderingContext2D, size: number): void {
  const r = size * 0.7;
  const inner = r * 0.26;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(inner, -inner);
  ctx.lineTo(r, 0);
  ctx.lineTo(inner, inner);
  ctx.lineTo(0, r);
  ctx.lineTo(-inner, inner);
  ctx.lineTo(-r, 0);
  ctx.lineTo(-inner, -inner);
  ctx.closePath();
  ctx.fill();
}
