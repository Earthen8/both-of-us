import { STRINGS_ID } from '../config/strings.id';
import type { CameraManager } from '../core/camera';
import { FrameLoop } from '../core/loop';
import type { AppStateMachine } from '../core/state';
import { storage } from '../core/storage';
import type { VisionPipeline } from '../core/vision';
import { drawMirroredVideo } from '../effects/backgrounds';
import type { ExportedModelBundle, ExpressionClassifier } from '../ml/classifier';
import type { DatasetManager, ModelDomain } from '../ml/dataset';
import { extractFaceFeatures, extractHandFeatures } from '../ml/features';
import type { AppConfig, ClassifierMetrics, FrameResult } from '../types';
import { announce, clearElement, createButton, createStatusBanner, el, openConfirmDialog } from '../ui/components';
import type { DebugOverlay } from '../ui/debugOverlay';

export interface TrainingScreenDeps {
  config: AppConfig;
  state: AppStateMachine;
  camera: CameraManager;
  vision: VisionPipeline;
  dataset: DatasetManager;
  faceClassifier: ExpressionClassifier;
  handClassifier: ExpressionClassifier;
  debugOverlay: DebugOverlay;
  onExitToShow: () => void;
}

export class TrainingScreen {
  private domain: ModelDomain = 'face';
  private selectedLabel = 'tongue_out';
  private loop: FrameLoop | null = null;
  private disposed = false;

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private labelGridEl: HTMLElement | null = null;
  private probsEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private metricsEl: HTMLElement | null = null;
  private trainProgressEl: HTMLElement | null = null;

  private isRecording = false;
  private burstLeftSec = 0;
  private recordedBuffer: number[][] = [];
  private recordSampleCooldown = 0;
  private frameTick = 0;
  private lastProbs: Record<string, number> = {};

  constructor(private readonly deps: TrainingScreenDeps) {}

  async mount(container: HTMLElement): Promise<void> {
    this.disposed = false;
    clearElement(container);

    await this.deps.dataset.load('face');
    await this.deps.dataset.load('hand');

    const header = el('div', { className: 'training-header' }, [
      el('div', {}, [
        el('h1', { className: 'training-title', text: STRINGS_ID.training.title }),
        el('p', { text: STRINGS_ID.training.subtitle, attrs: { style: 'color: var(--text-muted); margin-top: 0.35rem; max-width: 60ch;' } }),
      ]),
      createButton(STRINGS_ID.training.backToShow, () => {
        this.unmount();
        this.deps.onExitToShow();
      }, 'primary'),
    ]);

    const storageWarn = storage.isDegraded
      ? createStatusBanner('Peringatan', STRINGS_ID.common.storageFallbackWarning, 'error')
      : null;

    const tablist = this.buildTablist();

    this.canvas = el('canvas', { className: 'stage-canvas' });
    this.canvas.width = 960;
    this.canvas.height = 540;
    this.ctx = this.canvas.getContext('2d');

    this.statusEl = el('div', {}, [
      createStatusBanner('Siap', STRINGS_ID.training.varietyTip, 'neutral'),
    ]);

    const holdBtn = createButton(STRINGS_ID.training.holdToRecord, () => {}, 'primary');
    holdBtn.addEventListener('pointerdown', () => this.startHoldRecord());
    holdBtn.addEventListener('pointerup', () => void this.stopRecord());
    holdBtn.addEventListener('pointerleave', () => {
      if (this.isRecording && this.burstLeftSec <= 0) void this.stopRecord();
    });
    holdBtn.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        this.startHoldRecord();
      }
    });
    holdBtn.addEventListener('keyup', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        void this.stopRecord();
      }
    });

    const burstBtn = createButton(
      STRINGS_ID.training.burstRecord,
      () => this.startBurstRecord(),
      'accent',
    );

    const cameraPanel = el('div', { className: 'studio-panel film-framed', attrs: { style: 'display:flex; flex-direction:column; gap:1rem;' } }, [
      el('div', { className: 'stage-viewport', attrs: { style: 'width: 100%;' } }, [this.canvas]),
      this.statusEl,
      el('div', { className: 'result-btn-grid' }, [holdBtn, burstBtn]),
      el('div', {}, [
        el('h2', { text: STRINGS_ID.training.testModeTitle, attrs: { style: 'font-size: 1.35rem; margin-bottom: 0.6rem;' } }),
        (this.probsEl = el('div', { attrs: { style: 'display:flex; flex-direction:column; gap:0.45rem;' } })),
      ]),
    ]);

    this.labelGridEl = el('div', { className: 'label-grid' });
    const addLabelForm = this.buildAddLabelForm();

    this.trainProgressEl = el('p', { attrs: { style: 'font-size: 0.9rem; color: var(--color-gold);' } });
    this.metricsEl = el('div', { attrs: { style: 'display:flex; flex-direction:column; gap:0.75rem;' } });

    const importInput = el('input', {
      attrs: { type: 'file', accept: '.json,application/json', id: 'import-training-json', class: 'sr-only' },
    });
    importInput.addEventListener('change', () => {
      const file = importInput.files?.[0];
      if (file) void this.handleImportFile(file);
      importInput.value = '';
    });
    const importLabel = el('label', {
      className: 'btn',
      text: STRINGS_ID.training.importButton,
      attrs: { for: 'import-training-json' },
    });

    const controlPanel = el('div', { className: 'studio-panel', attrs: { style: 'display:flex; flex-direction:column; gap:1.2rem;' } }, [
      tablist,
      el('p', { text: STRINGS_ID.training.minSamplesHint, attrs: { style: 'font-size: 0.88rem; color: var(--text-muted);' } }),
      this.labelGridEl,
      addLabelForm,
      el('div', { className: 'result-btn-grid' }, [
        createButton(STRINGS_ID.training.trainButton, () => void this.handleTrain(), 'primary'),
        createButton(STRINGS_ID.training.clearLabelButton, () => void this.handleClearLabel(), 'ghost'),
      ]),
      this.trainProgressEl,
      this.metricsEl,
      el('div', { className: 'result-btn-grid', attrs: { style: 'border-top: 1px solid var(--border-subtle); padding-top: 1rem;' } }, [
        createButton(STRINGS_ID.training.exportButton, () => void this.handleExport(), 'secondary'),
        importLabel,
        importInput,
        createButton(STRINGS_ID.training.resetAllButton, () => this.confirmReset(), 'danger'),
      ]),
    ]);

    const screen = el('section', { className: 'training-screen' }, [
      header,
      storageWarn,
      el('div', { className: 'training-grid' }, [cameraPanel, controlPanel]),
    ]);

    container.append(screen);
    this.refreshLabelsAndMetrics();
    await this.initCameraAndVision();
  }

  private buildTablist(): HTMLElement {
    const faceTab = el('button', {
      className: 'tab-btn',
      text: STRINGS_ID.training.faceTab,
      attrs: { role: 'tab', type: 'button', 'aria-selected': 'true', id: 'tab-face' },
    });
    const handTab = el('button', {
      className: 'tab-btn',
      text: STRINGS_ID.training.handTab,
      attrs: { role: 'tab', type: 'button', 'aria-selected': 'false', id: 'tab-hand', tabindex: '-1' },
    });

    const switchDomain = (next: ModelDomain) => {
      this.domain = next;
      const snap = this.deps.dataset.getSnapshot(next);
      this.selectedLabel = snap.labels[0] ?? 'neutral';
      faceTab.setAttribute('aria-selected', String(next === 'face'));
      faceTab.tabIndex = next === 'face' ? 0 : -1;
      handTab.setAttribute('aria-selected', String(next === 'hand'));
      handTab.tabIndex = next === 'hand' ? 0 : -1;
      this.refreshLabelsAndMetrics();
    };

    faceTab.addEventListener('click', () => switchDomain('face'));
    handTab.addEventListener('click', () => switchDomain('hand'));
    const onArrow = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next: ModelDomain = this.domain === 'face' ? 'hand' : 'face';
        switchDomain(next);
        (next === 'face' ? faceTab : handTab).focus();
      }
    };
    faceTab.addEventListener('keydown', onArrow);
    handTab.addEventListener('keydown', onArrow);

    return el('div', { className: 'tablist', attrs: { role: 'tablist', 'aria-label': 'Jenis model latihan' } }, [
      faceTab,
      handTab,
    ]);
  }

  private buildAddLabelForm(): HTMLElement {
    const input = el('input', {
      className: 'input-text',
      attrs: {
        type: 'text',
        id: 'new-label-input',
        placeholder: STRINGS_ID.training.addLabelPlaceholder,
      },
    });
    const form = el('form', { className: 'form-inline' }, [
      el('div', { className: 'field-group' }, [
        el('label', { text: 'Label ekspresi atau gestur baru', attrs: { for: 'new-label-input' } }),
        input,
      ]),
      el('button', { className: 'btn', text: STRINGS_ID.training.addLabelButton, attrs: { type: 'submit' } }),
    ]);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void (async () => {
        const added = await this.deps.dataset.addLabel(this.domain, input.value);
        if (added) {
          this.selectedLabel = added;
          input.value = '';
          this.refreshLabelsAndMetrics();
        }
      })();
    });
    return form;
  }

  private activeClassifier(): ExpressionClassifier {
    return this.domain === 'face' ? this.deps.faceClassifier : this.deps.handClassifier;
  }

  private refreshLabelsAndMetrics(): void {
    if (!this.labelGridEl || !this.metricsEl) return;
    const snap = this.deps.dataset.getSnapshot(this.domain);
    const counts = this.deps.dataset.countByLabel(this.domain);

    if (!snap.labels.includes(this.selectedLabel)) {
      this.selectedLabel = snap.labels[0] ?? 'neutral';
    }

    this.labelGridEl.replaceChildren();
    for (const label of snap.labels) {
      const count = counts[label] ?? 0;
      const btn = el('button', {
        className: 'label-card-btn',
        attrs: { type: 'button', 'aria-pressed': String(label === this.selectedLabel) },
      }, [
        el('span', { text: label }),
        el('span', {
          className: `label-count-badge ${count < 80 ? 'is-low' : ''}`,
          text: `${count} ${STRINGS_ID.training.sampleUnit}`,
        }),
      ]);
      btn.addEventListener('click', () => {
        this.selectedLabel = label;
        this.refreshLabelsAndMetrics();
      });
      this.labelGridEl.append(btn);
    }

    const meta = this.activeClassifier().getMeta();
    this.metricsEl.replaceChildren();
    if (!meta) {
      this.metricsEl.append(createStatusBanner('Info', STRINGS_ID.training.noModelYet, 'neutral'));
      return;
    }
    this.renderMetricsTable(meta.metrics);
  }

  private renderMetricsTable(metrics: ClassifierMetrics): void {
    if (!this.metricsEl) return;
    const pct = (metrics.accuracy * 100).toFixed(1);
    this.metricsEl.append(
      createStatusBanner('Akurasi', `Validasi: ${pct}% (${metrics.sampleCount} total sampel)`, 'ok'),
      el('h3', { text: STRINGS_ID.training.confusionTitle, attrs: { style: 'font-size: 1.15rem;' } }),
    );

    const table = el('table', { className: 'matrix-table' });
    const headRow = el('tr', {}, [el('th', { text: 'Asli \\ Pred' })]);
    for (const lbl of metrics.labels) headRow.append(el('th', { text: lbl }));
    table.append(el('thead', {}, [headRow]));

    const tbody = el('tbody');
    metrics.confusionMatrix.forEach((row, r) => {
      const tr = el('tr', {}, [el('th', { text: metrics.labels[r] ?? '' })]);
      row.forEach((val, c) => {
        tr.append(
          el('td', {
            className: r === c ? 'matrix-cell-diag' : '',
            text: String(val),
          }),
        );
      });
      tbody.append(tr);
    });
    table.append(tbody);
    this.metricsEl.append(el('div', { className: 'matrix-table-wrap' }, [table]));
  }

  private async initCameraAndVision(): Promise<void> {
    const camRes = await this.deps.camera.start();
    if (this.disposed) return;
    if (!camRes.ok) {
      this.statusEl?.replaceChildren(
        createStatusBanner('Kamera', `${camRes.message} Dataset tetap dapat diekspor atau diimpor.`, 'error'),
      );
      return;
    }

    const visRes = await this.deps.vision.init(this.deps.config.performance.useGpu);
    if (this.disposed) return;
    if (!visRes.ok) {
      this.statusEl?.replaceChildren(
        createStatusBanner('Model', STRINGS_ID.calibrate.modelsMissingBody, 'error'),
      );
      return;
    }

    this.loop = new FrameLoop((dt, _now, fps, autoDegraded) => this.tick(dt, fps, autoDegraded));
    this.loop.start();
  }

  private startHoldRecord(): void {
    this.isRecording = true;
    this.burstLeftSec = 0;
    this.recordedBuffer = [];
    this.recordSampleCooldown = 0;
    this.statusEl?.replaceChildren(
      createStatusBanner('Rekam', `${STRINGS_ID.training.recordingActive} (${this.selectedLabel})`, 'ok'),
    );
  }

  private startBurstRecord(): void {
    this.isRecording = true;
    this.burstLeftSec = 3.0;
    this.recordedBuffer = [];
    this.recordSampleCooldown = 0;
    this.statusEl?.replaceChildren(
      createStatusBanner('Rekam', `${STRINGS_ID.training.recordingActive} 3 detik (${this.selectedLabel})`, 'ok'),
    );
  }

  private async stopRecord(): Promise<void> {
    if (!this.isRecording) return;
    this.isRecording = false;
    this.burstLeftSec = 0;
    const count = this.recordedBuffer.length;
    if (count > 0) {
      await this.deps.dataset.addSamples(this.domain, this.selectedLabel, this.recordedBuffer);
      this.recordedBuffer = [];
      this.refreshLabelsAndMetrics();
      this.statusEl?.replaceChildren(
        createStatusBanner('Tersimpan', `Menambahkan ${count} sampel untuk ${this.selectedLabel}.`, 'ok'),
      );
    } else {
      this.statusEl?.replaceChildren(
        createStatusBanner('Kosong', 'Wajah atau tangan tidak terlihat saat merekam.', 'error'),
      );
    }
  }

  private tick(dt: number, fps: number, autoDegraded: boolean): void {
    if (this.disposed || !this.ctx || !this.canvas) return;
    const video = this.deps.camera.video;
    if (!this.deps.camera.isReady()) return;

    const vw = video.videoWidth || 960;
    const vh = video.videoHeight || 540;
    if (this.canvas.width !== vw || this.canvas.height !== vh) {
      this.canvas.width = vw;
      this.canvas.height = vh;
    }

    const frame = this.deps.vision.processFrame(
      video,
      dt,
      this.deps.camera.sampleLuminance(),
      fps,
      autoDegraded,
      this.deps.config.performance,
      { enableSegmentation: false, enableHands: this.domain === 'hand' },
    );

    drawMirroredVideo(this.ctx, video, vw, vh);
    this.drawLandmarks(this.ctx, frame);
    this.handleRecordingTick(frame, dt);

    this.frameTick += 1;
    if (this.frameTick % 2 === 0) {
      this.updateLiveTestMode(frame);
    }
    this.deps.debugOverlay.update(frame, null);
  }

  private drawLandmarks(ctx: CanvasRenderingContext2D, frame: FrameResult): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.save();
    ctx.fillStyle = this.domain === 'face' ? '#DFBA78' : '#8ED9B4';
    if (this.domain === 'face') {
      for (const f of frame.faces) {
        for (let i = 0; i < f.landmarks.length; i += 3) {
          const p = f.landmarks[i]!;
          ctx.fillRect(p.x * w - 1.5, p.y * h - 1.5, 3, 3);
        }
      }
    } else {
      for (const hand of frame.hands) {
        for (const p of hand.landmarks) {
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  private handleRecordingTick(frame: FrameResult, dt: number): void {
    if (!this.isRecording) return;
    this.recordSampleCooldown -= dt;
    if (this.recordSampleCooldown <= 0) {
      this.recordSampleCooldown = 0.035;
      if (this.domain === 'face' && frame.faces[0]) {
        const f = frame.faces[0];
        this.recordedBuffer.push(extractFaceFeatures(f.landmarks, f.blendshapes));
      } else if (this.domain === 'hand' && frame.hands[0]) {
        const h = frame.hands[0];
        this.recordedBuffer.push(extractHandFeatures(h.landmarks, h.handedness));
      }
    }

    if (this.burstLeftSec > 0) {
      this.burstLeftSec -= dt;
      if (this.burstLeftSec <= 0) {
        void this.stopRecord();
      }
    }
  }

  private updateLiveTestMode(frame: FrameResult): void {
    if (!this.probsEl) return;
    const clf = this.activeClassifier();
    if (!clf.isTrained()) {
      this.probsEl.replaceChildren(
        el('p', { text: 'Model belum dilatih untuk tab ini.', attrs: { style: 'color: var(--text-muted); font-size: 0.9rem;' } }),
      );
      return;
    }

    if (this.domain === 'face' && frame.faces[0]) {
      const f = frame.faces[0];
      this.lastProbs = clf.predict(extractFaceFeatures(f.landmarks, f.blendshapes));
    } else if (this.domain === 'hand' && frame.hands[0]) {
      const h = frame.hands[0];
      this.lastProbs = clf.predict(extractHandFeatures(h.landmarks, h.handedness));
    }

    const entries = Object.entries(this.lastProbs).sort((a, b) => b[1] - a[1]);
    this.probsEl.replaceChildren();
    for (const [label, prob] of entries) {
      const pct = Math.round(prob * 100);
      const fill = el('div', { className: 'prob-fill', attrs: { style: `width: ${pct}%;` } });
      this.probsEl.append(
        el('div', { className: 'prob-row' }, [
          el('span', { text: label }),
          el('div', { className: 'prob-track' }, [fill]),
          el('span', { text: `${pct}%`, attrs: { style: 'text-align:right;' } }),
        ]),
      );
    }
  }

  private async handleTrain(): Promise<void> {
    const snap = this.deps.dataset.getSnapshot(this.domain);
    const counts = this.deps.dataset.countByLabel(this.domain);
    const activeCount = Object.values(counts).filter((c) => c > 0).length;
    if (activeCount < 2) {
      this.statusEl?.replaceChildren(
        createStatusBanner('Kurang data', STRINGS_ID.training.needTwoLabels, 'error'),
      );
      return;
    }

    if (this.trainProgressEl) this.trainProgressEl.textContent = STRINGS_ID.training.trainingProgress;
    try {
      const metrics = await this.activeClassifier().train(snap.samples, (p) => {
        if (this.trainProgressEl) {
          this.trainProgressEl.textContent = `Epoch ${p.epoch}/${p.totalEpochs} | Loss: ${p.loss.toFixed(3)} | Akurasi val: ${(p.valAccuracy * 100).toFixed(1)}%`;
        }
      });
      this.refreshLabelsAndMetrics();
      announce(`Model ${this.domain} selesai dilatih dengan akurasi ${(metrics.accuracy * 100).toFixed(1)}%.`);
    } catch (err) {
      this.statusEl?.replaceChildren(
        createStatusBanner('Gagal', err instanceof Error ? err.message : 'Pelatihan gagal.', 'error'),
      );
    }
  }

  private async handleClearLabel(): Promise<void> {
    await this.deps.dataset.clearLabel(this.domain, this.selectedLabel);
    this.refreshLabelsAndMetrics();
  }

  private async handleExport(): Promise<void> {
    const snap = this.deps.dataset.getSnapshot(this.domain);
    const bundle = await this.activeClassifier().exportBundle(snap.samples);
    const payload = bundle ? JSON.stringify(bundle, null, 2) : this.deps.dataset.exportJson(this.domain);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `booth-of-us-${this.domain}-training.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private async handleImportFile(file: File): Promise<void> {
    const text = await file.text();
    try {
      const parsed = JSON.parse(text) as Partial<ExportedModelBundle>;
      if (parsed.version === 1 && parsed.domain === this.domain && parsed.meta && parsed.weights) {
        await this.deps.dataset.importJson(
          this.domain,
          JSON.stringify({ labels: parsed.meta.labels, samples: parsed.samples ?? [] }),
        );
        await this.activeClassifier().importBundle(parsed as ExportedModelBundle);
      } else {
        await this.deps.dataset.importJson(this.domain, text);
      }
      this.refreshLabelsAndMetrics();
      this.statusEl?.replaceChildren(
        createStatusBanner('Impor', 'Berkas latihan berhasil dimuat.', 'ok'),
      );
    } catch {
      this.statusEl?.replaceChildren(
        createStatusBanner('Gagal', 'Format berkas JSON tidak valid.', 'error'),
      );
    }
  }

  private confirmReset(): void {
    openConfirmDialog(
      'Reset Data Latih',
      `Hapus seluruh sampel dan model terlatih untuk tab ${this.domain === 'face' ? 'Wajah' : 'Tangan'}?`,
      STRINGS_ID.training.resetAllButton,
      () => {
        void (async () => {
          await this.deps.dataset.resetDomain(this.domain);
          await this.activeClassifier().clearSaved();
          this.refreshLabelsAndMetrics();
        })();
      },
    );
  }

  unmount(): void {
    this.disposed = true;
    this.loop?.stop();
    this.loop = null;
  }
}
