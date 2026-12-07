import type { FrameResult } from '../types';
import type { TriggerEvaluation } from '../ml/triggers';

export class DebugOverlay {
  private container: HTMLElement | null = null;
  private visible = false;

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (!visible && this.container) {
      this.container.remove();
      this.container = null;
      return;
    }
    if (visible && !this.container) {
      this.container = document.createElement('aside');
      this.container.className = 'debug-overlay';
      this.container.setAttribute('aria-label', 'Panel diagnostik kamera');
      document.body.append(this.container);
    }
  }

  update(frame: FrameResult, triggerEval?: TriggerEvaluation | null): void {
    if (!this.visible || !this.container) return;

    const lines: string[] = [
      `FPS: ${frame.fps.toFixed(1)} (${frame.delegate})${frame.autoDegraded ? ' [AUTO-DEGRADED]' : ''}`,
      `Wajah: ${frame.faces.length} | Tangan: ${frame.hands.length} | Cahaya: ${frame.luminance.toFixed(0)}/255`,
      `Jarak cium norm: ${frame.kissDistanceNorm !== null ? frame.kissDistanceNorm.toFixed(2) : '-'}`,
      `Skor hati tangan: ${frame.heartHandsScore.toFixed(2)}`,
    ];

    if (triggerEval) {
      lines.push(
        `Trigger conf: ${triggerEval.confidence.toFixed(2)} | Hold: ${(triggerEval.holdProgress * 100).toFixed(0)}%`,
      );
    }

    frame.faces.forEach((f, idx) => {
      const topClass = topPredictionLabel(frame.facePredictions[idx]);
      lines.push(
        `Wajah ${f.personIndex === 0 ? 'A' : 'B'}: senyum=${f.smileScore.toFixed(2)} yaw=${f.headYaw.toFixed(2)} ML=${topClass}`,
      );
    });

    this.container.replaceChildren();
    const heading = document.createElement('h2');
    heading.textContent = 'Debug Penglihatan Lokal';
    this.container.append(heading);
    for (const line of lines) {
      const p = document.createElement('p');
      p.textContent = line;
      this.container.append(p);
    }
  }

  drawLandmarks(ctx: CanvasRenderingContext2D, frame: FrameResult): void {
    if (!this.visible) return;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.save();
    ctx.fillStyle = '#DFBA78';
    for (const face of frame.faces) {
      for (let i = 0; i < face.landmarks.length; i += 4) {
        const pt = face.landmarks[i]!;
        ctx.fillRect(pt.x * w - 1.5, pt.y * h - 1.5, 3, 3);
      }
    }
    ctx.fillStyle = '#8ED9B4';
    for (const hand of frame.hands) {
      for (const pt of hand.landmarks) {
        ctx.beginPath();
        ctx.arc(pt.x * w, pt.y * h, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function topPredictionLabel(preds?: Record<string, number>): string {
  if (!preds) return '-';
  let bestLabel = '-';
  let bestVal = 0;
  for (const [k, v] of Object.entries(preds)) {
    if (v > bestVal) {
      bestVal = v;
      bestLabel = `${k}:${v.toFixed(2)}`;
    }
  }
  return bestLabel;
}
