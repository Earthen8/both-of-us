export class FrameLoop {
  private rafId: number | null = null;
  private lastTime = 0;
  private fpsWindow: number[] = [];
  private lowFpsCounter = 0;
  private autoDegraded = false;
  private readonly onTick: (dt: number, now: number, fps: number, autoDegraded: boolean) => void;

  constructor(onTick: (dt: number, now: number, fps: number, autoDegraded: boolean) => void) {
    this.onTick = onTick;
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    this.fpsWindow = [];
    this.lowFpsCounter = 0;
    this.autoDegraded = false;
    const step = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.1);
      this.lastTime = now;
      const fps = this.updateFps(rawDt);
      this.onTick(dt, now, fps, this.autoDegraded);
      if (this.rafId !== null) {
        this.rafId = requestAnimationFrame(step);
      }
    };
    this.rafId = requestAnimationFrame(step);
  }

  stop(): void {
    if (this.rafId === null) return;
    cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  private updateFps(rawDt: number): number {
    if (rawDt <= 0) return 30;
    const instant = 1 / rawDt;
    this.fpsWindow.push(instant);
    if (this.fpsWindow.length > 30) {
      this.fpsWindow.shift();
    }
    const avg = this.fpsWindow.reduce((sum, val) => sum + val, 0) / this.fpsWindow.length;
    if (this.fpsWindow.length >= 20 && avg < 24) {
      this.lowFpsCounter += 1;
      if (this.lowFpsCounter > 25) {
        this.autoDegraded = true;
      }
    } else if (avg >= 27) {
      this.lowFpsCounter = 0;
    }
    return avg;
  }
}
