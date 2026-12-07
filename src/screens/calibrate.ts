import { STRINGS_ID } from '../config/strings.id';
import type { CameraManager } from '../core/camera';
import { FrameLoop } from '../core/loop';
import type { AppStateMachine } from '../core/state';
import type { VisionPipeline } from '../core/vision';
import { drawMirroredVideo } from '../effects/backgrounds';
import { MeshRevealEffect } from '../effects/meshReveal';
import type { AppConfig, FrameResult } from '../types';
import { clearElement, createButton, createStatusBanner, el } from '../ui/components';
import type { DebugOverlay } from '../ui/debugOverlay';

export interface CalibrateScreenDeps {
  config: AppConfig;
  state: AppStateMachine;
  camera: CameraManager;
  vision: VisionPipeline;
  debugOverlay: DebugOverlay;
  onReadyForBooth: () => void;
  onBack: () => void;
}

export class CalibrateScreen {
  private loop: FrameLoop | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private statusHost: HTMLElement | null = null;
  private deviceSelect: HTMLSelectElement | null = null;
  private meshReveal = new MeshRevealEffect();
  private bothVisibleMs = 0;
  private revealStarted = false;
  private disposed = false;

  constructor(private readonly deps: CalibrateScreenDeps) {}

  async mount(container: HTMLElement): Promise<void> {
    this.disposed = false;
    this.bothVisibleMs = 0;
    this.revealStarted = false;
    clearElement(container);

    this.canvas = el('canvas', { className: 'stage-canvas' });
    this.canvas.width = 1280;
    this.canvas.height = 720;
    this.ctx = this.canvas.getContext('2d');

    this.statusHost = el('div', { className: 'stage-hud-scrim' }, [
      createStatusBanner('Memuat', STRINGS_ID.calibrate.loadingModels, 'neutral'),
    ]);

    const viewport = el('div', { className: 'stage-viewport film-framed' }, [
      this.canvas,
      this.statusHost,
    ]);

    const deviceLabel = el('label', {
      text: STRINGS_ID.calibrate.deviceSelectLabel,
      attrs: { for: 'camera-device-select', style: 'font-size: 0.88rem; color: var(--text-muted);' },
    });
    this.deviceSelect = el('select', {
      className: 'select-field',
      attrs: { id: 'camera-device-select' },
    });
    this.deviceSelect.addEventListener('change', () => {
      void this.startCameraAndVision(this.deviceSelect?.value || undefined);
    });

    const controlsBar = el('div', { className: 'stage-controls-bar' }, [
      el('div', { className: 'stage-controls-group' }, [
        createButton(STRINGS_ID.common.back, () => {
          this.unmount();
          this.deps.onBack();
        }, 'ghost'),
        el('div', { className: 'field-group' }, [deviceLabel, this.deviceSelect]),
      ]),
      el('div', { className: 'stage-controls-group' }, [
        createButton(
          STRINGS_ID.calibrate.continueAnyway,
          () => {
            this.unmount();
            this.deps.onReadyForBooth();
          },
          'primary',
        ),
      ]),
    ]);

    const screen = el('section', { className: 'stage-screen' }, [
      el('div', { attrs: { style: 'width: min(1120px, 100%);' } }, [
        el('h1', { text: STRINGS_ID.calibrate.title, attrs: { style: 'font-size: clamp(1.7rem, 3vw, 2.3rem);' } }),
        el('p', { text: STRINGS_ID.calibrate.subtitle, attrs: { style: 'color: var(--text-muted); margin-top: 0.25rem;' } }),
      ]),
      viewport,
      controlsBar,
    ]);

    container.append(screen);
    await this.startCameraAndVision();
  }

  private async startCameraAndVision(deviceId?: string): Promise<void> {
    this.loop?.stop();
    const camRes = await this.deps.camera.start(deviceId);
    if (this.disposed) return;

    await this.populateDevices(deviceId);

    if (!camRes.ok) {
      const title =
        camRes.kind === 'denied'
          ? STRINGS_ID.calibrate.cameraDeniedTitle
          : STRINGS_ID.calibrate.noCameraTitle;
      const body =
        camRes.kind === 'denied'
          ? STRINGS_ID.calibrate.cameraDeniedBody
          : STRINGS_ID.calibrate.noCameraBody;
      this.renderErrorHud(title, body);
      return;
    }

    const visionRes = await this.deps.vision.init(this.deps.config.performance.useGpu);
    if (this.disposed) return;
    if (!visionRes.ok) {
      this.renderErrorHud(STRINGS_ID.calibrate.modelsMissingTitle, STRINGS_ID.calibrate.modelsMissingBody);
      return;
    }

    this.startLoop();
  }

  private async populateDevices(selectedId?: string): Promise<void> {
    if (!this.deviceSelect) return;
    const devices = await this.deps.camera.listDevices();
    this.deviceSelect.replaceChildren();
    if (devices.length === 0) {
      this.deviceSelect.append(el('option', { text: 'Kamera default', attrs: { value: '' } }));
      return;
    }
    for (const d of devices) {
      const opt = el('option', { text: d.label, attrs: { value: d.deviceId } });
      if (selectedId && d.deviceId === selectedId) opt.selected = true;
      this.deviceSelect.append(opt);
    }
  }

  private renderErrorHud(title: string, message: string): void {
    if (!this.statusHost) return;
    this.statusHost.replaceChildren(
      createStatusBanner('Kendala', `${title}: ${message}`, 'error'),
      createButton(STRINGS_ID.calibrate.retryCamera, () => {
        void this.startCameraAndVision(this.deviceSelect?.value || undefined);
      }, 'accent'),
    );
  }

  private startLoop(): void {
    this.loop = new FrameLoop((dt, _now, fps, autoDegraded) => {
      this.tick(dt, fps, autoDegraded);
    });
    this.loop.start();
  }

  private tick(dt: number, fps: number, autoDegraded: boolean): void {
    if (this.disposed || !this.ctx || !this.canvas) return;
    const video = this.deps.camera.video;
    if (!this.deps.camera.isReady()) return;

    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    if (this.canvas.width !== vw || this.canvas.height !== vh) {
      this.canvas.width = vw;
      this.canvas.height = vh;
    }

    const luminance = this.deps.camera.sampleLuminance();
    const frame = this.deps.vision.processFrame(
      video,
      dt,
      luminance,
      fps,
      autoDegraded,
      this.deps.config.performance,
      { enableSegmentation: false, enableHands: false },
    );

    drawMirroredVideo(this.ctx, video, vw, vh);
    this.updateCalibrationStatus(frame, dt);

    if (this.revealStarted) {
      this.meshReveal.update(frame, dt);
      this.meshReveal.draw(this.ctx, frame);
      if (this.meshReveal.isFinished()) {
        this.unmount();
        this.deps.onReadyForBooth();
        return;
      }
    }

    this.deps.debugOverlay.drawLandmarks(this.ctx, frame);
    this.deps.debugOverlay.update(frame, null);
  }

  private updateCalibrationStatus(frame: FrameResult, dt: number): void {
    if (!this.statusHost || this.revealStarted) return;
    const faceCount = frame.faces.length;
    const lowLight = frame.luminance < 52;

    if (faceCount >= 2 && !lowLight) {
      this.bothVisibleMs += dt * 1000;
      this.statusHost.replaceChildren(
        createStatusBanner('Siap', STRINGS_ID.calibrate.bothReady, 'ok'),
      );
      if (this.bothVisibleMs >= 950) {
        this.revealStarted = true;
        this.meshReveal.trigger();
      }
      return;
    }

    this.bothVisibleMs = 0;
    if (lowLight) {
      this.statusHost.replaceChildren(
        createStatusBanner('Cahaya', STRINGS_ID.calibrate.lowLight, 'error'),
      );
    } else if (faceCount === 1) {
      this.statusHost.replaceChildren(
        createStatusBanner('Posisi', STRINGS_ID.calibrate.oneFaceOnly, 'neutral'),
      );
    } else {
      this.statusHost.replaceChildren(
        createStatusBanner('Menunggu', STRINGS_ID.calibrate.waitingFaces, 'neutral'),
      );
    }
  }

  unmount(): void {
    this.disposed = true;
    this.loop?.stop();
    this.loop = null;
    this.meshReveal.dispose();
  }
}
