export type TriggerType =
  | 'smile_both'
  | 'kiss_cheek'
  | 'heart_hands'
  | 'tongue_out'
  | 'custom_label'
  | 'manual'
  | 'timer';

export type EffectId =
  | 'flowerCrown'
  | 'butterflies'
  | 'sparkleBlush'
  | 'coupleThread'
  | 'heartBurst'
  | 'meshReveal'
  | 'backgrounds'
  | 'silhouetteParticles'
  | 'doubleExposure';

export type BackgroundId = 'none' | 'starry_night' | 'flower_garden' | 'paris_dusk';

export type StripStyle = 'vintage' | 'clean' | 'pastel';

export type WrappedSlideId =
  | 'title'
  | 'stats'
  | 'memories'
  | 'days_together'
  | 'music'
  | 'closing';

export interface SpecialDateItem {
  label: string;
  date: string;
}

export interface PoseConfig {
  id: string;
  prompt: string;
  hint?: string;
  trigger: TriggerType;
  customLabel?: string;
  effect: EffectId;
  background?: BackgroundId;
}

export interface MemoryPhotoConfig {
  file: string;
  caption?: string;
  date?: string;
}

export interface MusicSnippetConfig {
  title: string;
  artist: string;
  file: string;
  startSec: number;
  durationSec: number;
  caption?: string;
}

export interface DetectionThresholds {
  smileThreshold: number;
  kissDistanceThreshold: number;
  heartHandsThreshold: number;
  confidenceEnter: number;
  confidenceExit: number;
  holdTimeMs: number;
  cooldownMs: number;
  autoFallbackSec: number;
}

export interface PerformanceConfig {
  targetFps: number;
  segmentationScale: number;
  useGpu: boolean;
  performanceMode: boolean;
}

export interface AppConfig {
  couple: {
    nameA: string;
    nameB: string;
    anniversaryDate: string;
    specialDates: SpecialDateItem[];
  };
  intro: {
    title: string;
    subtitle: string;
  };
  poses: [PoseConfig, PoseConfig, PoseConfig, PoseConfig];
  memories: {
    photos: MemoryPhotoConfig[];
  };
  music: {
    ambientFile?: string;
    snippets: MusicSnippetConfig[];
  };
  wrapped: {
    slides: WrappedSlideId[];
    closingMessage: string;
  };
  strip: {
    footerText: string;
    footerDate: boolean;
    style: StripStyle;
  };
  detection: DetectionThresholds;
  performance: PerformanceConfig;
}

export type AppScreenId =
  | 'intro'
  | 'calibrate'
  | 'training'
  | 'booth'
  | 'wrapped'
  | 'result';

export type BoothSubState =
  | 'PROMPT'
  | 'WAIT_TRIGGER'
  | 'COUNTDOWN'
  | 'CAPTURE'
  | 'TRANSITION';

export interface Point2D {
  x: number;
  y: number;
  z?: number;
}

export interface TrackedFace {
  personIndex: 0 | 1;
  landmarks: Point2D[];
  smoothedAnchors: {
    forehead: Point2D;
    leftCheek: Point2D;
    rightCheek: Point2D;
    leftEye: Point2D;
    rightEye: Point2D;
    mouthCenter: Point2D;
    noseTip: Point2D;
  };
  blendshapes: Record<string, number>;
  headYaw: number;
  headRoll: number;
  faceWidth: number;
  centroid: Point2D;
  smileScore: number;
}

export interface TrackedHand {
  handedness: 'Left' | 'Right';
  landmarks: Point2D[];
  centroid: Point2D;
}

export interface SegmentationData {
  mask: Float32Array;
  width: number;
  height: number;
}

export interface FrameResult {
  timestamp: number;
  dt: number;
  videoWidth: number;
  videoHeight: number;
  faces: TrackedFace[];
  hands: TrackedHand[];
  segmentation: SegmentationData | null;
  luminance: number;
  motionEnergy: number;
  facePredictions: Array<Record<string, number>>;
  handPredictions: Array<Record<string, number>>;
  kissDistanceNorm: number | null;
  heartHandsScore: number;
  fps: number;
  delegate: 'GPU' | 'CPU';
  autoDegraded: boolean;
}

export interface TriggerEvent {
  type: 'trigger';
  id: TriggerType;
  label: string;
  personIndex?: 0 | 1;
  confidence: number;
  timestamp: number;
}

export interface CapturedPose {
  poseIndex: number;
  poseConfig: PoseConfig;
  compositedCanvas: HTMLCanvasElement;
  cleanCanvas: HTMLCanvasElement;
  capturedAt: number;
  stats: {
    timeToTriggerMs: number;
    peakSmileScore: number;
    minFaceDistance: number | null;
    tongueOutDurationMs: number;
    triggerUsed: string;
  };
}

export interface SessionStats {
  totalSmilesTogether: number;
  longestTongueOutSec: number;
  closestFaceDistance: number | null;
  closestPoseTitle: string;
  favoritePoseTitle: string;
  favoritePoseScore: number;
  startedAt: number;
}

export interface TrainingSample {
  id: string;
  domain: 'face' | 'hand';
  label: string;
  features: number[];
  createdAt: number;
}

export interface ClassifierMetrics {
  accuracy: number;
  labels: string[];
  confusionMatrix: number[][];
  perClass: Array<{
    label: string;
    support: number;
    precision: number;
    recall: number;
  }>;
  trainedAt: number;
  sampleCount: number;
}

export interface StoredClassifierMeta {
  domain: 'face' | 'hand';
  labels: string[];
  mean: number[];
  std: number[];
  metrics: ClassifierMetrics;
}
