import { STRINGS_ID } from '../config/strings.id';
import type { AppStateMachine } from '../core/state';
import { renderPrintSheet, triggerBlobDownload } from '../export/printSheet';
import { canvasToPngBlobWithDpi, renderPhotoStrip, STRIP_HEIGHT, STRIP_WIDTH } from '../export/strip';
import type { AppConfig, StripStyle } from '../types';
import { announce, clearElement, createButton, createStatusBanner, el } from '../ui/components';

export interface ResultScreenDeps {
  config: AppConfig;
  state: AppStateMachine;
  onRetakeAll: () => void;
  onRetakeSinglePose: (poseIndex: number) => void;
  onReplayWrapped: () => void;
}

export class ResultScreen {
  private currentStyle: StripStyle;
  private renderedStripCanvas: HTMLCanvasElement | null = null;
  private previewImg: HTMLImageElement | null = null;

  constructor(private readonly deps: ResultScreenDeps) {
    this.currentStyle = deps.config.strip.style;
  }

  mount(container: HTMLElement): void {
    clearElement(container);
    const captures = this.deps.state.store.captures;
    const hasAnyCapture = captures.some((c) => c !== null);

    if (!hasAnyCapture) {
      const emptyCard = el('section', { className: 'studio-panel film-framed', attrs: { style: 'max-width: 580px; margin: 3rem auto; width: calc(100% - 2rem);' } }, [
        el('h1', { text: STRINGS_ID.result.emptyTitle, attrs: { style: 'font-size: 2rem; margin-bottom: 0.5rem;' } }),
        el('p', { text: STRINGS_ID.result.emptyBody, attrs: { style: 'color: var(--text-muted); margin-bottom: 1.5rem;' } }),
        createButton(STRINGS_ID.result.startSessionCta, this.deps.onRetakeAll, 'primary', 'btn-stage-cta'),
      ]);
      container.append(emptyCard);
      return;
    }

    this.previewImg = el('img', {
      className: 'strip-paper',
      attrs: {
        alt: 'Pratinjau strip 4 foto berdua',
        width: String(STRIP_WIDTH),
        height: String(STRIP_HEIGHT),
      },
    });
    this.updatePreview();

    const styleSelect = el('select', {
      className: 'select-field',
      attrs: { id: 'strip-style-select' },
    });
    const styleOptions: Array<{ value: StripStyle; label: string }> = [
      { value: 'vintage', label: STRINGS_ID.result.styleVintage },
      { value: 'clean', label: STRINGS_ID.result.styleClean },
      { value: 'pastel', label: STRINGS_ID.result.stylePastel },
    ];
    for (const opt of styleOptions) {
      const optionEl = el('option', { text: opt.label, attrs: { value: opt.value } });
      if (opt.value === this.currentStyle) optionEl.selected = true;
      styleSelect.append(optionEl);
    }
    styleSelect.addEventListener('change', () => {
      this.currentStyle = styleSelect.value as StripStyle;
      this.updatePreview();
    });

    const downloadStripBtn = createButton(
      STRINGS_ID.result.downloadStrip,
      () => void this.handleDownloadStrip(),
      'primary',
    );
    const downloadSheetBtn = createButton(
      STRINGS_ID.result.downloadSheet,
      () => void this.handleDownloadSheet(),
      'accent',
    );
    const downloadAllBtn = createButton(
      STRINGS_ID.result.downloadIndividual,
      () => void this.handleDownloadIndividual(),
      'secondary',
    );

    const retakeSingleBtns = [0, 1, 2, 3].map((idx) =>
      createButton(
        `${STRINGS_ID.result.retakePosePrefix} ${idx + 1}`,
        () => this.deps.onRetakeSinglePose(idx),
        'ghost',
      ),
    );

    const actionsCol = el('div', { className: 'result-actions-stack' }, [
      el('div', {}, [
        el('h1', { text: STRINGS_ID.result.title, attrs: { style: 'font-size: clamp(2rem, 3.6vw, 2.8rem);' } }),
        el('p', { text: STRINGS_ID.result.subtitle, attrs: { style: 'color: var(--text-muted); margin-top: 0.35rem;' } }),
      ]),
      el('div', { className: 'studio-panel' }, [
        el('div', { className: 'field-group', attrs: { style: 'margin-bottom: 1rem;' } }, [
          el('label', { text: STRINGS_ID.result.styleLabel, attrs: { for: 'strip-style-select' } }),
          styleSelect,
        ]),
        el('div', { className: 'result-btn-grid' }, [downloadStripBtn, downloadSheetBtn, downloadAllBtn]),
      ]),
      createStatusBanner('Cetak', STRINGS_ID.result.printTip, 'neutral'),
      el('div', { className: 'studio-panel' }, [
        el('h2', { text: 'Atur Ulang Foto', attrs: { style: 'font-size: 1.3rem; margin-bottom: 0.75rem;' } }),
        el('div', { className: 'result-btn-grid', attrs: { style: 'margin-bottom: 0.75rem;' } }, retakeSingleBtns),
        el('div', { className: 'result-btn-grid' }, [
          createButton(STRINGS_ID.result.retakeAll, this.deps.onRetakeAll, 'secondary'),
          createButton(STRINGS_ID.result.replayWrapped, this.deps.onReplayWrapped, 'ghost'),
        ]),
      ]),
    ]);

    const layout = el('section', { className: 'result-screen' }, [
      el('div', { className: 'strip-reveal-stage' }, [this.previewImg]),
      actionsCol,
    ]);
    container.append(layout);
  }

  private updatePreview(): void {
    const frames = this.deps.state.store.captures.map((c) => c?.compositedCanvas ?? null);
    this.renderedStripCanvas = renderPhotoStrip(frames, this.deps.config, this.currentStyle);
    if (this.previewImg) {
      this.previewImg.src = this.renderedStripCanvas.toDataURL('image/png');
    }
  }

  private async handleDownloadStrip(): Promise<void> {
    if (!this.renderedStripCanvas) return;
    const blob = await canvasToPngBlobWithDpi(this.renderedStripCanvas, 300);
    triggerBlobDownload(blob, `booth-of-us-strip-${this.currentStyle}.png`);
    announce('Strip PNG selesai diunduh.');
  }

  private async handleDownloadSheet(): Promise<void> {
    if (!this.renderedStripCanvas) return;
    const sheet = renderPrintSheet(this.renderedStripCanvas);
    const blob = await canvasToPngBlobWithDpi(sheet, 300);
    triggerBlobDownload(blob, `booth-of-us-print-4x6-${this.currentStyle}.png`);
    announce('Lembar cetak 4x6 PNG selesai diunduh.');
  }

  private async handleDownloadIndividual(): Promise<void> {
    const captures = this.deps.state.store.captures;
    for (let i = 0; i < captures.length; i += 1) {
      const cap = captures[i];
      if (!cap) continue;
      const blob = await canvasToPngBlobWithDpi(cap.compositedCanvas, 300);
      triggerBlobDownload(blob, `booth-of-us-pose-${i + 1}.png`);
    }
    announce('Foto satuan selesai diunduh.');
  }
}
