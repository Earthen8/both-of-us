import { STRINGS_ID } from '../config/strings.id';
import type { AppStateMachine } from '../core/state';
import type { AppConfig } from '../types';
import { clearElement, createButton, createStatusBanner, el } from '../ui/components';

export interface IntroScreenDeps {
  config: AppConfig;
  state: AppStateMachine;
  onStartBooth: () => void;
  onOpenTraining: () => void;
}

export function renderIntroScreen(container: HTMLElement, deps: IntroScreenDeps): void {
  clearElement(container);

  const { config, state } = deps;
  const startBtn = createButton(
    STRINGS_ID.intro.openBoothCta,
    deps.onStartBooth,
    'primary',
    'btn-stage-cta',
  );
  const trainBtn = createButton(STRINGS_ID.intro.openTrainingCta, deps.onOpenTraining, 'ghost');

  const perfCheckbox = el('input', {
    attrs: {
      type: 'checkbox',
      id: 'perf-mode-toggle',
    },
  });
  perfCheckbox.checked = state.store.performanceMode;
  perfCheckbox.addEventListener('change', () => {
    state.setPerformanceMode(perfCheckbox.checked);
  });

  const perfField = el('label', { className: 'toggle-field', attrs: { for: 'perf-mode-toggle' } }, [
    perfCheckbox,
    el('span', {}, [
      el('strong', { text: STRINGS_ID.common.perfModeLabel }),
      el('span', {
        text: ` ${STRINGS_ID.common.perfModeHint}`,
        attrs: { style: 'display:block; font-size: 0.85rem; color: var(--text-muted);' },
      }),
    ]),
  ]);

  const metaItems: HTMLElement[] = [
    el('li', { className: 'intro-meta-item' }, [
      el('span', { className: 'intro-meta-label', text: 'Pasangan sesi ini' }),
      el('span', {
        className: 'intro-meta-value',
        text: `${config.couple.nameA} & ${config.couple.nameB}`,
      }),
    ]),
    el('li', { className: 'intro-meta-item' }, [
      el('span', { className: 'intro-meta-label', text: 'Susunan sesi' }),
      el('span', {
        className: 'intro-meta-value',
        text: '4 pose kamera, kilas balik sesi, dan strip siap cetak 4x6 inci',
      }),
    ]),
  ];

  if (config.couple.specialDates.length > 0) {
    const firstDate = config.couple.specialDates[0]!;
    metaItems.push(
      el('li', { className: 'intro-meta-item' }, [
        el('span', { className: 'intro-meta-label', text: firstDate.label }),
        el('span', { className: 'intro-meta-value', text: firstDate.date }),
      ]),
    );
  }

  const aside = el('aside', { className: 'studio-panel film-framed intro-aside' }, [
    el('h2', { text: 'Catatan Studio', attrs: { style: 'font-size: 1.45rem;' } }),
    el('ul', { className: 'intro-meta-list' }, metaItems),
    perfField,
    config.memories.photos.length === 0
      ? createStatusBanner('Info', STRINGS_ID.intro.noMemoriesHint, 'neutral')
      : null,
  ]);

  const leftCol = el('div', {}, [
    el('p', {
      className: 'intro-eyebrow',
      text: `${config.couple.nameA} & ${config.couple.nameB}`,
    }),
    el('h1', { className: 'intro-title', text: config.intro.title }),
    el('p', { className: 'intro-subtitle', text: config.intro.subtitle }),
    el('div', { className: 'intro-cta-row' }, [startBtn, trainBtn]),
    el('p', { className: 'intro-note', text: STRINGS_ID.intro.cameraNote }),
  ]);

  const section = el('section', { className: 'intro-screen' }, [
    el('div', { className: 'intro-layout' }, [leftCol, aside]),
  ]);

  container.append(section);
}
