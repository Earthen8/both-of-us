import type { AudioPlayer } from '../audio/player';
import { STRINGS_ID } from '../config/strings.id';
import type { CameraManager } from '../core/camera';
import { FrameLoop } from '../core/loop';
import type { AppStateMachine } from '../core/state';
import type { VisionPipeline } from '../core/vision';
import { BackgroundsEffect, drawMirroredVideo } from '../effects/backgrounds';
import { ButterfliesEffect } from '../effects/butterflies';
import { CoupleThreadEffect } from '../effects/coupleThread';
import { DoubleExposureEffect } from '../effects/doubleExposure';
import { EffectRegistry } from '../effects/effect';
import { FlowerCrownEffect } from '../effects/flowerCrown';
import { HeartBurstEffect } from '../effects/heartBurst';
import { SilhouetteParticlesEffect } from '../effects/silhouetteParticles';
import { SparkleBlushEffect } from '../effects/sparkleBlush';
import type { ExpressionClassifier } from '../ml/classifier';
import { extractFaceFeatures, extractHandFeatures } from '../ml/features';
import { TriggerEngine, type TriggerEvaluation } from '../ml/triggers';
import type { AppConfig, CapturedPose, FrameResult, PoseConfig } from '../types';
import { announce, clearElement, createButton, el } from '../ui/components';
import type { DebugOverlay } from '../ui/debugOverlay';

export interface BoothScreenDeps {
  config: AppConfig;
  state: AppStateMachine;
  camera: CameraManager;
  vision: VisionPipeline;
  faceClassifier: ExpressionClassifier;
  handClassifier: ExpressionClassifier;
  audio: AudioPlayer;
  debugOverlay: DebugOverlay;
  onSessionFinished: () => void;
  onSingleRetakeFinished: () => void;
  onExitToResult: () => void;
}

export class BoothScreen {
  private loop: FrameLoop | null = null;
  private viewport: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private promptEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private poseCounterEl: HTMLElement | null = null;
  private timerBadgeEl: HTMLElement | null = null;
  private countdownEl: HTMLElement | null = null;
  private countdownNumEl: HTMLElement | null = null;
  private flashEl: HTMLElement | null = null;

  private registry = new EffectRegistry();
  private backgrounds = new BackgroundsEffect();
  private heartBurst = new HeartBurstEffect();
  private silhouetteParticles = new SilhouetteParticlesEffect();
  private doubleExposure: DoubleExposureEffect;
  private triggerEngine: TriggerEngine;

  private disposed = false;
  private frameCounter = 0;
  private cachedFacePreds: Array<Record<string, number>> = [];
  private cachedHandPreds: Array<Record<string, number>> = [];

  private waitElapsedSec = 0;
  private countdownSecLeft = 0;
  private peakSmileThisPose = 0;
  private minDistThisPose: number | null = null;
  private tongueMsThisPose = 0;
  private lastTriggerUsed = 'manual';
  private cursorTimer: number | null = null;
  private lastFrame: FrameResult | null = null;

  constructor(private readonly deps: BoothScreenDeps) {
    this.doubleExposure = new DoubleExposureEffect(deps.config.memories.photos);
    this.triggerEngine = new TriggerEngine(deps.config.detection);
    this.registry.register(new FlowerCrownEffect());
    this.registry.register(new ButterfliesEffect());
    this.registry.register(new SparkleBlushEffect());
    this.registry.register(new CoupleThreadEffect());
    this.registry.register(this.heartBurst);
    this.registry.register(this.backgrounds);
    this.registry.register(this.silhouetteParticles);
    this.registry.register(this.doubleExposure);
  }

  async mount(container: HTMLElement): Promise<void> {
    this.disposed = false;
    clearElement(container);

    this.canvas = el('canvas', { className: 'stage-canvas' });
    this.canvas.width = 1280;
    this.canvas.height = 720;
    this.ctx = this.canvas.getContext('2d');

    this.poseCounterEl = el('div', { className: 'stage-pill', text: 'Pose 1 / 4' });
    this.timerBadgeEl = el('div', { className: 'stage-pill', text: '' });

    this.countdownNumEl = el('span', { className: 'countdown-numeral', text: '3' });
    this.countdownEl = el('div', { className: 'countdown-overlay', attrs: { hidden: 'true' } }, [
      this.countdownNumEl,
    ]);
    this.flashEl = el('div', { className: 'flash-overlay' });

    this.promptEl = el('h1', {
      text: this.currentPose().prompt,
      attrs: { style: 'font-size: clamp(1.35rem, 2.5vw, 1.95rem);' },
    });
    this.statusEl = el('p', {
      text: STRINGS_ID.booth.waitingTrigger,
      attrs: { style: 'font-size: 0.92rem; color: var(--text-muted);' },
    });

    const hud = el('div', { className: 'stage-hud-scrim' }, [
      el('div', {}, [this.promptEl, this.statusEl]),
      createButton(STRINGS_ID.booth.captureNow, () => this.forceCaptureCountdown(), 'accent'),
    ]);

    this.viewport = el('div', { className: 'stage-viewport film-framed' }, [
      this.canvas,
      el('div', { className: 'stage-top-scrim' }, [this.poseCounterEl, this.timerBadgeEl]),
      this.countdownEl,
      this.flashEl,
      hud,
    ]);

    this.setupCursorIdleHide();

    const controls = el('div', { className: 'stage-controls-bar' }, [
      el('div', { className: 'stage-controls-group' }, [
        createButton(STRINGS_ID.booth.retakeCurrent, () => this.retakeCurrentPose(), 'ghost'),
        createButton(STRINGS_ID.booth.skipPose, () => this.advanceToNextPose(), 'ghost'),
      ]),
      el('div', { className: 'stage-controls-group' }, [
        createButton(STRINGS_ID.wrapped.skipToResult, () => {
          this.unmount();
          this.deps.onExitToResult();
        }, 'ghost'),
      ]),
    ]);

    const section = el('section', { className: 'stage-screen' }, [this.viewport, controls]);
    container.append(section);

    if (this.ctx) {
      await this.registry.initAll(this.ctx);
    }

    if (!this.deps.camera.isReady()) {
      await this.deps.camera.start();
    }
    if (!this.deps.vision.isReady()) {
      await this.deps.vision.init(this.deps.config.performance.useGpu);
    }

    this.beginPose(this.deps.state.store.currentPoseIndex);
    this.loop = new FrameLoop((dt, _now, fps, autoDegraded) => this.tick(dt, fps, autoDegraded));
    this.loop.start();
  }

  private currentPose(): PoseConfig {
    const idx = Math.min(3, Math.max(0, this.deps.state.store.currentPoseIndex));
    return this.deps.config.poses[idx]!;
  }

  private beginPose(index: number): void {
    this.deps.state.setBoothSubState('WAIT_TRIGGER', index);
    this.triggerEngine.reset();
    this.waitElapsedSec = 0;
    this.countdownSecLeft = 0;
    this.peakSmileThisPose = 0;
    this.minDistThisPose = null;
    this.tongueMsThisPose = 0;

    const pose = this.currentPose();
    this.backgrounds.setBackground(pose.background ?? 'none');
    if (this.poseCounterEl) {
      this.poseCounterEl.textContent = `${STRINGS_ID.booth.posePrefix} ${index + 1} / 4`;
    }
    if (this.promptEl) this.promptEl.textContent = pose.prompt;
    if (this.statusEl) {
      this.statusEl.textContent = pose.hint ?? STRINGS_ID.booth.waitingTrigger;
    }
    if (this.countdownEl) this.countdownEl.hidden = true;
    announce(pose.prompt);
  }

  forceCaptureCountdown(): void {
    if (this.disposed) return;
    if (this.deps.state.store.boothSubState !== 'WAIT_TRIGGER') return;
    this.lastTriggerUsed = 'manual';
    this.startCountdown();
  }

  retakeCurrentPose(): void {
    if (this.disposed) return;
    this.beginPose(this.deps.state.store.currentPoseIndex);
  }

  advanceToNextPose(): void {
    if (this.disposed) return;
    if (this.deps.state.store.retakeOnlyIndex !== null) {
      this.deps.state.store.retakeOnlyIndex = null;
      this.unmount();
      this.deps.onSingleRetakeFinished();
      return;
    }

    const nextIdx = this.deps.state.store.currentPoseIndex + 1;
    if (nextIdx >= 4) {
      this.finalizeSessionStats();
      this.unmount();
      this.deps.onSessionFinished();
      return;
    }
    this.beginPose(nextIdx);
  }

  private startCountdown(): void {
    this.deps.state.setBoothSubState('COUNTDOWN');
    this.countdownSecLeft = 3.0;
    if (this.countdownEl) this.countdownEl.hidden = false;
    if (this.countdownNumEl) this.countdownNumEl.textContent = '3';
    this.heartBurst.burstAt(0.5, 0.45, this.canvas?.width ?? 1280, this.canvas?.height ?? 720, this.deps.state.store.performanceMode);
  }

  private tick(dt: number, fps: number, autoDegraded: boolean): void {
    if (this.disposed || !this.ctx || !this.canvas) return;
    const video = this.deps.camera.video;
    const pose = this.currentPose();
    const useSeg =
      !this.deps.state.store.performanceMode &&
      ((pose.background && pose.background !== 'none') ||
        pose.effect === 'silhouetteParticles' ||
        pose.effect === 'doubleExposure');

    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    if (this.canvas.width !== vw || this.canvas.height !== vh) {
      this.canvas.width = vw;
      this.canvas.height = vh;
    }

    const frame = this.deps.vision.processFrame(
      video,
      dt,
      this.deps.camera.sampleLuminance(),
      fps,
      autoDegraded || this.deps.state.store.performanceMode,
      this.deps.config.performance,
      { enableSegmentation: useSeg, enableHands: pose.trigger === 'heart_hands' || pose.trigger === 'custom_label' },
    );

    this.frameCounter += 1;
    if (this.frameCounter % 2 === 0) {
      this.cachedFacePreds = this.deps.faceClassifier.isTrained()
        ? frame.faces.map((f) => this.deps.faceClassifier.predict(extractFaceFeatures(f.landmarks, f.blendshapes)))
        : [];
      this.cachedHandPreds = this.deps.handClassifier.isTrained()
        ? frame.hands.map((h) => this.deps.handClassifier.predict(extractHandFeatures(h.landmarks, h.handedness)))
        : [];
    }
    frame.facePredictions = this.cachedFacePreds;
    frame.handPredictions = this.cachedHandPreds;
    this.lastFrame = frame;

    this.trackSessionTelemetry(frame, dt);
    this.renderStage(this.ctx, video, frame, pose, dt);

    const subState = this.deps.state.store.boothSubState;
    let evalRes: TriggerEvaluation | null = null;
    if (subState === 'WAIT_TRIGGER') {
      evalRes = this.handleWaitTrigger(pose, frame, dt);
    } else if (subState === 'COUNTDOWN') {
      this.handleCountdown(dt, pose, frame);
    }

    this.deps.debugOverlay.drawLandmarks(this.ctx, frame);
    this.deps.debugOverlay.update(frame, evalRes);
  }

  private renderStage(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    frame: FrameResult,
    pose: PoseConfig,
    dt: number,
  ): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    if (this.deps.camera.isReady()) {
      this.backgrounds.update(frame, dt);
      this.backgrounds.drawCompositedVideo(ctx, video, frame, this.deps.state.store.performanceMode ? 'none' : pose.background);
    } else {
      ctx.fillStyle = '#121624';
      ctx.fillRect(0, 0, w, h);
    }

    if (pose.effect === 'doubleExposure' && !this.deps.state.store.performanceMode) {
      this.doubleExposure.update(frame, dt);
      this.doubleExposure.draw(ctx, frame);
    }
    if (pose.effect === 'silhouetteParticles' && !this.deps.state.store.performanceMode) {
      this.silhouetteParticles.update(frame, dt);
      this.silhouetteParticles.draw(ctx);
    }

    const activeEffect = this.registry.get(pose.effect);
    if (activeEffect && activeEffect.id !== 'backgrounds' && activeEffect.id !== 'silhouetteParticles' && activeEffect.id !== 'doubleExposure') {
      activeEffect.update(frame, dt);
      activeEffect.draw(ctx, frame);
    }

    this.heartBurst.update(frame, dt);
    this.heartBurst.draw(ctx);
  }

  private handleWaitTrigger(pose: PoseConfig, frame: FrameResult, dt: number): TriggerEvaluation {
    this.waitElapsedSec += dt;
    const evalRes = this.triggerEngine.evaluate(pose, frame, performance.now());

    const fallbackSec = this.deps.config.detection.autoFallbackSec;
    const remaining = Math.max(0, Math.ceil(fallbackSec - this.waitElapsedSec));
    if (this.timerBadgeEl) {
      if (pose.trigger === 'timer') {
        this.timerBadgeEl.textContent = `${STRINGS_ID.booth.autoTimerPrefix} ${remaining}d`;
      } else if (evalRes.isHolding) {
        this.timerBadgeEl.textContent = `${STRINGS_ID.booth.holdingLabel} ${Math.round(evalRes.holdProgress * 100)}%`;
      } else if (this.waitElapsedSec >= 10) {
        this.timerBadgeEl.textContent = `${STRINGS_ID.booth.fallbackHint} (${remaining}d)`;
      } else {
        this.timerBadgeEl.textContent = STRINGS_ID.booth.triggerLabels[pose.trigger];
      }
    }

    if (evalRes.firedEvent) {
      this.lastTriggerUsed = evalRes.firedEvent.label;
      this.deps.state.bus.emit('trigger', evalRes.firedEvent);
      this.startCountdown();
    } else if (pose.trigger !== 'manual' && this.waitElapsedSec >= fallbackSec) {
      this.lastTriggerUsed = 'timer_fallback';
      this.startCountdown();
    }
    return evalRes;
  }

  private handleCountdown(dt: number, pose: PoseConfig, frame: FrameResult): void {
    this.countdownSecLeft -= dt;
    if (this.countdownSecLeft > 0) {
      const display = String(Math.ceil(this.countdownSecLeft));
      if (this.countdownNumEl && this.countdownNumEl.textContent !== display) {
        this.countdownNumEl.textContent = display;
      }
      return;
    }

    if (this.countdownEl) this.countdownEl.hidden = true;
    this.capturePoseFrame(pose, frame);
  }

  private capturePoseFrame(pose: PoseConfig, frame: FrameResult): void {
    if (!this.canvas || !this.ctx) return;
    this.deps.state.setBoothSubState('CAPTURE');
    this.deps.audio.playShutterClick();

    if (this.flashEl) {
      this.flashEl.classList.add('is-active');
      window.setTimeout(() => this.flashEl?.classList.remove('is-active'), 60);
    }

    // Re-render composited canvas cleanly without debug landmarks before snapshotting.
    this.renderStage(this.ctx, this.deps.camera.video, frame, pose, 0);

    const compCopy = document.createElement('canvas');
    compCopy.width = this.canvas.width;
    compCopy.height = this.canvas.height;
    compCopy.getContext('2d')?.drawImage(this.canvas, 0, 0);

    const cleanCopy = document.createElement('canvas');
    cleanCopy.width = this.canvas.width;
    cleanCopy.height = this.canvas.height;
    const cleanCtx = cleanCopy.getContext('2d');
    if (cleanCtx) {
      if (this.deps.camera.isReady()) {
        drawMirroredVideo(cleanCtx, this.deps.camera.video, cleanCopy.width, cleanCopy.height);
      } else {
        cleanCtx.fillStyle = '#121624';
        cleanCtx.fillRect(0, 0, cleanCopy.width, cleanCopy.height);
      }
    }

    const idx = this.deps.state.store.currentPoseIndex;
    const capture: CapturedPose = {
      poseIndex: idx,
      poseConfig: pose,
      compositedCanvas: compCopy,
      cleanCanvas: cleanCopy,
      capturedAt: Date.now(),
      stats: {
        timeToTriggerMs: Math.round(this.waitElapsedSec * 1000),
        peakSmileScore: this.peakSmileThisPose,
        minFaceDistance: this.minDistThisPose,
        tongueOutDurationMs: Math.round(this.tongueMsThisPose),
        triggerUsed: this.lastTriggerUsed,
      },
    };
    this.deps.state.store.captures[idx] = capture;

    this.deps.state.setBoothSubState('TRANSITION');
    const toast = this.showPolaroidToast(compCopy);
    window.setTimeout(() => {
      toast?.remove();
      this.advanceToNextPose();
    }, 1150);
  }

  private showPolaroidToast(frameCanvas: HTMLCanvasElement): HTMLElement | null {
    if (!this.viewport) return null;
    const toast = el('div', { className: 'polaroid-toast' }, [
      el('img', {
        attrs: {
          src: frameCanvas.toDataURL('image/jpeg', 0.86),
          alt: 'Pratinjau foto yang baru diambil',
          width: '280',
          height: '210',
        },
      }),
      el('p', { text: STRINGS_ID.booth.freezeCaption }),
    ]);
    this.viewport.append(toast);
    return toast;
  }

  private trackSessionTelemetry(frame: FrameResult, dt: number): void {
    if (frame.faces.length >= 2) {
      const combinedSmile = (frame.faces[0]!.smileScore + frame.faces[1]!.smileScore) * 0.5;
      this.peakSmileThisPose = Math.max(this.peakSmileThisPose, combinedSmile);
      if (combinedSmile >= this.deps.config.detection.smileThreshold) {
        if (Math.floor(this.waitElapsedSec * 2) !== Math.floor((this.waitElapsedSec - dt) * 2)) {
          this.deps.state.store.stats.totalSmilesTogether += 1;
        }
      }
    } else if (frame.faces.length === 1) {
      this.peakSmileThisPose = Math.max(this.peakSmileThisPose, frame.faces[0]!.smileScore);
    }

    if (frame.kissDistanceNorm !== null) {
      if (this.minDistThisPose === null || frame.kissDistanceNorm < this.minDistThisPose) {
        this.minDistThisPose = frame.kissDistanceNorm;
      }
    }

    const tongueActive = frame.facePredictions.some((p) => (p.tongue_out ?? 0) > 0.72);
    if (tongueActive) {
      this.tongueMsThisPose += dt * 1000;
    }
  }

  private finalizeSessionStats(): void {
    const stats = this.deps.state.store.stats;
    for (const cap of this.deps.state.store.captures) {
      if (!cap) continue;
      const tongueSec = cap.stats.tongueOutDurationMs / 1000;
      if (tongueSec > stats.longestTongueOutSec) {
        stats.longestTongueOutSec = Number(tongueSec.toFixed(1));
      }
      if (
        cap.stats.minFaceDistance !== null &&
        (stats.closestFaceDistance === null || cap.stats.minFaceDistance < stats.closestFaceDistance)
      ) {
        stats.closestFaceDistance = Number(cap.stats.minFaceDistance.toFixed(2));
        stats.closestPoseTitle = cap.poseConfig.prompt;
      }
      if (cap.stats.peakSmileScore >= stats.favoritePoseScore) {
        stats.favoritePoseScore = cap.stats.peakSmileScore;
        stats.favoritePoseTitle = cap.poseConfig.prompt;
      }
    }
  }

  private setupCursorIdleHide(): void {
    const vp = this.viewport;
    if (!vp) return;
    const resetHide = () => {
      vp.classList.remove('is-cursor-hidden');
      if (this.cursorTimer !== null) window.clearTimeout(this.cursorTimer);
      this.cursorTimer = window.setTimeout(() => {
        vp.classList.add('is-cursor-hidden');
      }, 2400);
    };
    vp.addEventListener('mousemove', resetHide);
    resetHide();
  }

  getLastFrame(): FrameResult | null {
    return this.lastFrame;
  }

  unmount(): void {
    this.disposed = true;
    this.loop?.stop();
    this.loop = null;
    if (this.cursorTimer !== null) {
      window.clearTimeout(this.cursorTimer);
      this.cursorTimer = null;
    }
    this.registry.disposeAll();
  }
}
