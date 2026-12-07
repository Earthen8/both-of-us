import type { BackgroundId, EffectId, FrameResult } from '../types';

export interface Effect {
  id: EffectId;
  init(ctx: CanvasRenderingContext2D): Promise<void>;
  update(frame: FrameResult, dt: number): void;
  draw(ctx: CanvasRenderingContext2D, frame: FrameResult): void;
  dispose(): void;
}

export class EffectRegistry {
  private readonly effects = new Map<EffectId, Effect>();

  register(effect: Effect): void {
    this.effects.set(effect.id, effect);
  }

  get(id: EffectId): Effect | undefined {
    return this.effects.get(id);
  }

  async initAll(ctx: CanvasRenderingContext2D): Promise<void> {
    for (const effect of this.effects.values()) {
      await effect.init(ctx);
    }
  }

  disposeAll(): void {
    for (const effect of this.effects.values()) {
      effect.dispose();
    }
  }
}

export interface BackgroundAwareEffect extends Effect {
  setBackground(bg: BackgroundId): void;
}
