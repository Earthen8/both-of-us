import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import '@fontsource/cormorant-garamond/600-italic.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import './ui/styles.css';

import { AudioPlayer } from './audio/player';
import { loadAppConfig } from './config';
import { STRINGS_ID } from './config/strings.id';
import { CameraManager } from './core/camera';
import { AppStateMachine } from './core/state';
import { VisionPipeline } from './core/vision';
import { ExpressionClassifier } from './ml/classifier';
import { DatasetManager } from './ml/dataset';
import { BoothScreen } from './screens/booth';
import { CalibrateScreen } from './screens/calibrate';
import { renderIntroScreen } from './screens/intro';
import { ResultScreen } from './screens/result';
import { TrainingScreen } from './screens/training';
import { WrappedScreen } from './screens/wrapped';
import type { AppScreenId } from './types';
import {
  announce,
  createButton,
  el,
  openConfirmDialog,
  openShortcutsDialog,
} from './ui/components';
import { DebugOverlay } from './ui/debugOverlay';

const config = loadAppConfig();
const state = new AppStateMachine(config.performance.performanceMode);
const camera = new CameraManager();
const vision = new VisionPipeline();
const audio = new AudioPlayer();
const dataset = new DatasetManager();
const faceClassifier = new ExpressionClassifier('face');
const handClassifier = new ExpressionClassifier('hand');
const debugOverlay = new DebugOverlay();

const appShell = document.getElementById('app')!;
const mainEl = document.getElementById('main-content')!;

let activeCalibrate: CalibrateScreen | null = null;
let activeBooth: BoothScreen | null = null;
let activeTraining: TrainingScreen | null = null;
let activeWrapped: WrappedScreen | null = null;

let muteBtn: HTMLButtonElement;
let debugBtn: HTMLButtonElement;
let fullscreenBtn: HTMLButtonElement;

function buildTopBar(): HTMLElement {
  muteBtn = createButton(STRINGS_ID.common.muteAudio, toggleMute, 'ghost');
  debugBtn = createButton(STRINGS_ID.common.debugToggle, toggleDebug, 'ghost');
  fullscreenBtn = createButton(STRINGS_ID.common.fullscreenEnter, toggleFullscreen, 'ghost');
  const helpBtn = createButton('Pintasan (?)', openShortcutsDialog, 'ghost');

  return el('header', { className: 'top-bar' }, [
    el('span', { className: 'top-bar-brand', text: STRINGS_ID.appName }),
    el('nav', { className: 'top-bar-actions', attrs: { 'aria-label': 'Kontrol studio' } }, [
      muteBtn,
      debugBtn,
      fullscreenBtn,
      helpBtn,
    ]),
  ]);
}

function unmountActiveScreen(): void {
  activeCalibrate?.unmount();
  activeBooth?.unmount();
  activeTraining?.unmount();
  activeWrapped?.unmount();
  activeCalibrate = null;
  activeBooth = null;
  activeTraining = null;
  activeWrapped = null;
}

function navigateTo(screen: AppScreenId): void {
  unmountActiveScreen();
  state.goTo(screen);

  if (screen === 'intro') {
    camera.stop();
    renderIntroScreen(mainEl, {
      config,
      state,
      onStartBooth: () => {
        audio.unlock();
        state.resetSession();
        navigateTo('calibrate');
      },
      onOpenTraining: () => {
        audio.unlock();
        navigateTo('training');
      },
    });
    return;
  }

  if (screen === 'calibrate') {
    activeCalibrate = new CalibrateScreen({
      config,
      state,
      camera,
      vision,
      debugOverlay,
      onReadyForBooth: () => navigateTo('booth'),
      onBack: () => navigateTo('intro'),
    });
    void activeCalibrate.mount(mainEl);
    return;
  }

  if (screen === 'booth') {
    activeBooth = new BoothScreen({
      config,
      state,
      camera,
      vision,
      faceClassifier,
      handClassifier,
      audio,
      debugOverlay,
      onSessionFinished: () => navigateTo('wrapped'),
      onSingleRetakeFinished: () => navigateTo('result'),
      onExitToResult: () => navigateTo('result'),
    });
    void activeBooth.mount(mainEl);
    return;
  }

  if (screen === 'training') {
    activeTraining = new TrainingScreen({
      config,
      state,
      camera,
      vision,
      dataset,
      faceClassifier,
      handClassifier,
      debugOverlay,
      onExitToShow: () => navigateTo('intro'),
    });
    void activeTraining.mount(mainEl);
    return;
  }

  if (screen === 'wrapped') {
    camera.stop();
    activeWrapped = new WrappedScreen({
      config,
      state,
      audio,
      onFinishToResult: () => navigateTo('result'),
    });
    activeWrapped.mount(mainEl);
    return;
  }

  camera.stop();
  const result = new ResultScreen({
    config,
    state,
    onRetakeAll: () => {
      state.resetSession();
      navigateTo('calibrate');
    },
    onRetakeSinglePose: (poseIndex) => {
      state.store.retakeOnlyIndex = poseIndex;
      state.store.currentPoseIndex = poseIndex;
      navigateTo('booth');
    },
    onReplayWrapped: () => navigateTo('wrapped'),
  });
  result.mount(mainEl);
}

function toggleMute(): void {
  const next = !state.store.muted;
  state.store.muted = next;
  audio.setMuted(next);
  muteBtn.textContent = next ? STRINGS_ID.common.unmuteAudio : STRINGS_ID.common.muteAudio;
}

function toggleDebug(): void {
  const enabled = state.toggleDebug();
  debugOverlay.setVisible(enabled);
  debugBtn.textContent = enabled ? 'Tutup Debug' : STRINGS_ID.common.debugToggle;
}

function toggleFullscreen(): void {
  if (!document.fullscreenElement) {
    void document.documentElement.requestFullscreen?.();
  } else {
    void document.exitFullscreen?.();
  }
}

document.addEventListener('fullscreenchange', () => {
  fullscreenBtn.textContent = document.fullscreenElement
    ? STRINGS_ID.common.fullscreenExit
    : STRINGS_ID.common.fullscreenEnter;
});

function handleGlobalKeydown(e: KeyboardEvent): void {
  const target = e.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
  ) {
    return;
  }
  if (document.querySelector('dialog[open]')) {
    return;
  }

  const key = e.key.toLowerCase();
  if (e.key === '?' || (e.shiftKey && e.key === '/')) {
    e.preventDefault();
    openShortcutsDialog();
  } else if (key === 'd') {
    toggleDebug();
  } else if (key === 'm') {
    toggleMute();
  } else if (key === 'f') {
    toggleFullscreen();
  } else if (e.key === ' ' && state.store.screen === 'booth') {
    e.preventDefault();
    activeBooth?.forceCaptureCountdown();
  } else if (key === 'n' && state.store.screen === 'booth') {
    activeBooth?.advanceToNextPose();
  } else if (key === 'r' && state.store.screen === 'booth') {
    activeBooth?.retakeCurrentPose();
  } else if (e.key === 'ArrowRight' && state.store.screen === 'wrapped') {
    activeWrapped?.nextSlide();
  } else if (e.key === 'ArrowLeft' && state.store.screen === 'wrapped') {
    activeWrapped?.prevSlide();
  } else if (e.key === 'Escape' && (state.store.screen === 'booth' || state.store.screen === 'wrapped')) {
    navigateTo('result');
  } else if (key === 't' && state.store.screen !== 'training') {
    openConfirmDialog(
      STRINGS_ID.common.trainingMode,
      'Buka Ruang Latih Ekspresi sekarang? Sesi saat ini akan dijeda.',
      STRINGS_ID.common.confirm,
      () => navigateTo('training'),
    );
  }
}

async function bootstrap(): Promise<void> {
  appShell.prepend(buildTopBar());
  document.addEventListener('keydown', handleGlobalKeydown);

  await Promise.allSettled([faceClassifier.loadSaved(), handClassifier.loadSaved()]);

  const params = new URLSearchParams(window.location.search);
  const startScreen: AppScreenId = params.get('mode') === 'train' ? 'training' : 'intro';
  navigateTo(startScreen);
  announce('Booth of Us siap digunakan.');
}

void bootstrap();
