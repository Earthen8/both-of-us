import type { AudioPlayer } from '../audio/player';
import { STRINGS_ID } from '../config/strings.id';
import type { AppStateMachine } from '../core/state';
import type { AppConfig, WrappedSlideId } from '../types';
import { clearElement, createButton, createStatusBanner, el } from '../ui/components';

export function computeDaysTogether(anniversaryIso: string, today = new Date()): number {
  const start = new Date(anniversaryIso);
  if (Number.isNaN(start.getTime())) return 0;
  const startUtc = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const endUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.max(0, Math.floor((endUtc - startUtc) / 86_400_000));
}

export interface WrappedScreenDeps {
  config: AppConfig;
  state: AppStateMachine;
  audio: AudioPlayer;
  onFinishToResult: () => void;
}

export class WrappedScreen {
  private slideIndex = 0;
  private isPaused = false;
  private slideElapsed = 0;
  private readonly slideDurationSec = 9;
  private rafId: number | null = null;
  private lastTime = 0;

  private slideCardEl: HTMLElement | null = null;
  private fillBars: HTMLElement[] = [];
  private pauseBtn: HTMLButtonElement | null = null;
  private audioBars: HTMLElement[] = [];
  private typingTimer: number | null = null;
  private disposed = false;

  constructor(private readonly deps: WrappedScreenDeps) {}

  mount(container: HTMLElement): void {
    this.disposed = false;
    this.slideIndex = 0;
    this.isPaused = false;
    clearElement(container);

    const slides = this.activeSlides();
    this.fillBars = [];
    const progressRow = el('div', { className: 'wrapped-progress-row' });
    for (let i = 0; i < slides.length; i += 1) {
      const fill = el('div', { className: 'wrapped-segment-fill' });
      this.fillBars.push(fill);
      progressRow.append(el('div', { className: 'wrapped-segment' }, [fill]));
    }

    this.slideCardEl = el('article', { className: 'wrapped-slide-card film-framed' });

    this.pauseBtn = createButton(STRINGS_ID.wrapped.pause, () => this.togglePause(), 'ghost');
    const prevBtn = createButton(STRINGS_ID.wrapped.prevSlide, () => this.prevSlide(), 'ghost');
    const nextBtn = createButton(STRINGS_ID.wrapped.nextSlide, () => this.nextSlide(), 'secondary');
    const skipBtn = createButton(STRINGS_ID.wrapped.skipToResult, () => this.exitToResult(), 'primary');

    const navBar = el('div', { className: 'stage-controls-bar' }, [
      el('div', { className: 'stage-controls-group' }, [prevBtn, this.pauseBtn, nextBtn]),
      skipBtn,
    ]);

    const screen = el('section', { className: 'wrapped-screen' }, [
      progressRow,
      this.slideCardEl,
      navBar,
    ]);
    container.append(screen);

    this.renderCurrentSlide();
    this.startTimerLoop();
  }

  private activeSlides(): WrappedSlideId[] {
    return this.deps.config.wrapped.slides.length > 0
      ? this.deps.config.wrapped.slides
      : ['title', 'stats', 'days_together', 'closing'];
  }

  togglePause(): void {
    this.isPaused = !this.isPaused;
    if (this.pauseBtn) {
      this.pauseBtn.textContent = this.isPaused ? STRINGS_ID.wrapped.resume : STRINGS_ID.wrapped.pause;
    }
  }

  prevSlide(): void {
    if (this.slideIndex > 0) {
      this.slideIndex -= 1;
      this.renderCurrentSlide();
    }
  }

  nextSlide(): void {
    const slides = this.activeSlides();
    if (this.slideIndex + 1 < slides.length) {
      this.slideIndex += 1;
      this.renderCurrentSlide();
    } else {
      this.exitToResult();
    }
  }

  private exitToResult(): void {
    this.unmount();
    this.deps.onFinishToResult();
  }

  private renderCurrentSlide(): void {
    if (!this.slideCardEl) return;
    this.slideElapsed = 0;
    this.deps.audio.stopCurrent(0.25);
    this.audioBars = [];
    if (this.typingTimer !== null) {
      window.clearInterval(this.typingTimer);
      this.typingTimer = null;
    }

    const slides = this.activeSlides();
    const id = slides[this.slideIndex] ?? 'closing';
    this.fillBars.forEach((bar, i) => {
      bar.style.width = i < this.slideIndex ? '100%' : '0%';
    });

    this.slideCardEl.replaceChildren();
    if (id === 'title') this.renderTitleSlide(this.slideCardEl);
    else if (id === 'stats') this.renderStatsSlide(this.slideCardEl);
    else if (id === 'memories') this.renderMemoriesSlide(this.slideCardEl);
    else if (id === 'days_together') this.renderDaysSlide(this.slideCardEl);
    else if (id === 'music') void this.renderMusicSlide(this.slideCardEl);
    else this.renderClosingSlide(this.slideCardEl);
  }

  private renderTitleSlide(card: HTMLElement): void {
    const today = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    card.append(
      el('p', { text: today, attrs: { style: 'color: var(--color-gold); font-weight: 600;' } }),
      el('h1', { className: 'wrapped-big-title', text: STRINGS_ID.wrapped.titleSlideHeading }),
      el('p', {
        text: `${this.deps.config.couple.nameA} & ${this.deps.config.couple.nameB}`,
        attrs: { style: 'font-family: var(--font-display); font-size: 2rem; color: var(--color-blush);' },
      }),
    );
  }

  private renderStatsSlide(card: HTMLElement): void {
    const stats = this.deps.state.store.stats;
    const closestText =
      stats.closestFaceDistance !== null
        ? `${stats.closestFaceDistance}x lebar wajah (${stats.closestPoseTitle})`
        : 'Belum tercatat';

    card.append(
      el('h1', { className: 'wrapped-big-title', text: STRINGS_ID.wrapped.statsHeading }),
      el('div', { className: 'wrapped-stats-list' }, [
        statBlock(STRINGS_ID.wrapped.statSmilesLabel, `${stats.totalSmilesTogether} kali`),
        statBlock(STRINGS_ID.wrapped.statTongueLabel, `${stats.longestTongueOutSec.toFixed(1)} detik`),
        statBlock(STRINGS_ID.wrapped.statClosestLabel, closestText),
        statBlock(STRINGS_ID.wrapped.statFavoriteLabel, stats.favoritePoseTitle || 'Semua 4 pose'),
      ]),
    );
  }

  private renderMemoriesSlide(card: HTMLElement): void {
    card.append(el('h1', { className: 'wrapped-big-title', text: STRINGS_ID.wrapped.memoriesHeading }));
    const photos = this.deps.config.memories.photos;
    if (photos.length === 0) {
      card.append(createStatusBanner('Kenangan', STRINGS_ID.wrapped.memoriesEmpty, 'neutral'));
      return;
    }

    const grid = el('div', { className: 'wrapped-memories-grid' });
    for (const item of photos.slice(0, 6)) {
      const src = item.file.startsWith('/') ? item.file : `/${item.file}`;
      const img = el('img', {
        attrs: { src, alt: item.caption ?? 'Foto kenangan', width: '320', height: '240' },
      });
      const frame = el('figure', { className: 'memory-frame' }, [
        img,
        item.caption ? el('figcaption', { className: 'memory-caption', text: item.caption }) : null,
        item.date ? el('p', { className: 'memory-date', text: item.date }) : null,
      ]);
      img.addEventListener('error', () => {
        frame.replaceChildren(
          el('p', { text: `Foto tidak ditemukan: ${item.file}`, attrs: { style: 'font-size: 0.85rem; color: var(--paper-ink);' } }),
        );
      });
      grid.append(frame);
    }
    card.append(grid);
  }

  private renderDaysSlide(card: HTMLElement): void {
    const targetDays = computeDaysTogether(this.deps.config.couple.anniversaryDate);
    const numEl = el('p', { className: 'wrapped-big-number', text: '0' });
    card.append(
      el('h1', { className: 'wrapped-big-title', text: `${STRINGS_ID.wrapped.daysTogetherPrefix}${targetDays}` }),
      numEl,
      el('p', {
        text: `${STRINGS_ID.wrapped.daysTogetherSuffix} (sejak ${this.deps.config.couple.anniversaryDate})`,
        attrs: { style: 'color: var(--text-muted); font-size: 1.15rem;' },
      }),
    );

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || targetDays === 0) {
      numEl.textContent = String(targetDays);
      return;
    }

    let frame = 0;
    const totalFrames = 45;
    const step = () => {
      if (this.disposed) return;
      frame += 1;
      const eased = 1 - Math.pow(1 - frame / totalFrames, 3);
      numEl.textContent = String(Math.round(targetDays * eased));
      if (frame < totalFrames) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private async renderMusicSlide(card: HTMLElement): Promise<void> {
    card.append(el('h1', { className: 'wrapped-big-title', text: STRINGS_ID.wrapped.musicHeading }));
    const snippets = this.deps.config.music.snippets;
    if (snippets.length === 0) {
      card.append(createStatusBanner('Musik', STRINGS_ID.wrapped.musicMissingHint, 'neutral'));
      return;
    }

    const first = snippets[0]!;
    const barsWrap = el('div', { className: 'audio-bars', attrs: { 'aria-hidden': 'true' } });
    for (let i = 0; i < 12; i += 1) {
      const bar = el('div', { className: 'audio-bar', attrs: { style: 'height: 12px;' } });
      this.audioBars.push(bar);
      barsWrap.append(bar);
    }

    card.append(
      el('div', {}, [
        el('p', { text: first.title, attrs: { style: 'font-family: var(--font-display); font-size: 2rem; color: var(--color-blush);' } }),
        el('p', { text: first.artist, attrs: { style: 'color: var(--text-muted);' } }),
        first.caption ? el('p', { text: first.caption, attrs: { style: 'margin-top: 0.75rem;' } }) : null,
      ]),
      barsWrap,
    );

    const played = await this.deps.audio.playSnippet(first.file, first.startSec, first.durationSec);
    if (!played && !this.disposed) {
      card.append(createStatusBanner('Audio', STRINGS_ID.wrapped.musicMissingHint, 'neutral'));
    }
  }

  private renderClosingSlide(card: HTMLElement): void {
    const msg = this.deps.config.wrapped.closingMessage;
    const pEl = el('p', { attrs: { style: 'font-size: 1.25rem; max-width: 52ch; line-height: 1.7;' } });
    const cta = createButton(STRINGS_ID.wrapped.viewStripCta, () => this.exitToResult(), 'primary', 'btn-stage-cta');

    card.append(
      el('h1', { className: 'wrapped-big-title', text: STRINGS_ID.wrapped.closingHeading }),
      pEl,
      el('div', {}, [cta]),
    );

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      pEl.textContent = msg;
      return;
    }

    let idx = 0;
    this.typingTimer = window.setInterval(() => {
      idx += 2;
      pEl.textContent = msg.slice(0, idx);
      if (idx >= msg.length && this.typingTimer !== null) {
        window.clearInterval(this.typingTimer);
        this.typingTimer = null;
      }
    }, 28);
  }

  private startTimerLoop(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.1, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (!this.isPaused) {
        this.slideElapsed += dt;
        const activeBar = this.fillBars[this.slideIndex];
        if (activeBar) {
          const pct = Math.min(100, (this.slideElapsed / this.slideDurationSec) * 100);
          activeBar.style.width = `${pct}%`;
        }
        if (this.slideElapsed >= this.slideDurationSec) {
          const slides = this.activeSlides();
          if (this.slideIndex + 1 < slides.length) {
            this.nextSlide();
          } else {
            this.isPaused = true;
          }
        }
      }

      if (this.audioBars.length > 0) {
        const levels = this.deps.audio.sampleSpectrum(this.audioBars.length);
        this.audioBars.forEach((bar, i) => {
          bar.style.height = `${Math.round((levels[i] ?? 0.1) * 60)}px`;
        });
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  unmount(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.typingTimer !== null) {
      window.clearInterval(this.typingTimer);
      this.typingTimer = null;
    }
    this.deps.audio.stopCurrent(0.2);
  }
}

function statBlock(label: string, value: string): HTMLElement {
  return el('div', { className: 'wrapped-stat-item' }, [
    el('span', { text: label, attrs: { style: 'display:block; font-size: 0.9rem; color: var(--text-muted);' } }),
    el('strong', { text: value, attrs: { style: 'font-family: var(--font-display); font-size: 1.7rem; color: var(--color-gold);' } }),
  ]);
}
