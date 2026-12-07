import type { AppScreenId, BoothSubState, CapturedPose, SessionStats, TriggerEvent } from '../types';
import { EventBus } from './events';

export interface AppEvents extends Record<string, unknown> {
  screenChanged: { from: AppScreenId; to: AppScreenId };
  boothSubStateChanged: { subState: BoothSubState; poseIndex: number };
  trigger: TriggerEvent;
  debugToggled: { enabled: boolean };
  performanceModeChanged: { enabled: boolean };
}

export interface SessionStore {
  screen: AppScreenId;
  boothSubState: BoothSubState;
  currentPoseIndex: number;
  retakeOnlyIndex: number | null;
  captures: Array<CapturedPose | null>;
  stats: SessionStats;
  debugEnabled: boolean;
  performanceMode: boolean;
  muted: boolean;
  storageDegraded: boolean;
}

export function createInitialStats(): SessionStats {
  return {
    totalSmilesTogether: 0,
    longestTongueOutSec: 0,
    closestFaceDistance: null,
    closestPoseTitle: '',
    favoritePoseTitle: '',
    favoritePoseScore: 0,
    startedAt: Date.now(),
  };
}

export class AppStateMachine {
  readonly bus = new EventBus<AppEvents>();
  readonly store: SessionStore;

  constructor(performanceMode = false) {
    this.store = {
      screen: 'intro',
      boothSubState: 'PROMPT',
      currentPoseIndex: 0,
      retakeOnlyIndex: null,
      captures: [null, null, null, null],
      stats: createInitialStats(),
      debugEnabled: false,
      performanceMode,
      muted: false,
      storageDegraded: false,
    };
  }

  goTo(next: AppScreenId): void {
    const from = this.store.screen;
    if (from === next) return;
    this.store.screen = next;
    this.bus.emit('screenChanged', { from, to: next });
  }

  setBoothSubState(subState: BoothSubState, poseIndex = this.store.currentPoseIndex): void {
    this.store.boothSubState = subState;
    this.store.currentPoseIndex = poseIndex;
    this.bus.emit('boothSubStateChanged', { subState, poseIndex });
  }

  resetSession(): void {
    this.store.captures = [null, null, null, null];
    this.store.currentPoseIndex = 0;
    this.store.retakeOnlyIndex = null;
    this.store.boothSubState = 'PROMPT';
    this.store.stats = createInitialStats();
  }

  toggleDebug(): boolean {
    this.store.debugEnabled = !this.store.debugEnabled;
    this.bus.emit('debugToggled', { enabled: this.store.debugEnabled });
    return this.store.debugEnabled;
  }

  setPerformanceMode(enabled: boolean): void {
    this.store.performanceMode = enabled;
    this.bus.emit('performanceModeChanged', { enabled });
  }
}
