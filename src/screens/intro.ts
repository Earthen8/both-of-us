import { STRINGS_ID } from '../config/strings.id';
import type { AppConfig } from '../types';
import { clearElement, createButton, el } from '../ui/components';

export interface IntroScreenDeps {
  config: AppConfig;
  onStartBooth: () => void;
}

export function renderIntroScreen(container: HTMLElement, deps: IntroScreenDeps): void {
  clearElement(container);
  const { config } = deps;

  const startBtn = createButton(
    STRINGS_ID.intro.openBoothCta,
    deps.onStartBooth,
    'primary',
    'btn-stage-cta',
  );

  const hero = el('div', { className: 'intro-minimal film-framed' }, [
    el('p', {
      className: 'intro-eyebrow',
      text: `${config.couple.nameA} & ${config.couple.nameB}`,
    }),
    el('h1', { className: 'intro-title', text: config.intro.title }),
    el('p', { className: 'intro-subtitle', text: config.intro.subtitle }),
    el('div', { className: 'intro-cta-row' }, [startBtn]),
    el('p', { className: 'intro-note', text: STRINGS_ID.intro.cameraNote }),
  ]);

  container.append(el('section', { className: 'intro-screen' }, [hero]));
}
