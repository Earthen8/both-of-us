import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  ImageSegmenter,
} from '@mediapipe/tasks-vision';
import type {
  FrameResult,
  PerformanceConfig,
  Point2D,
  SegmentationData,
  TrackedFace,
  TrackedHand,
} from '../types';
import {
  computeEyeRoll,
  computeFaceWidth,
  computeHeadYawEstimate,
  computeHeartHandsScore,
  distance2D,
  FACE_LANDMARKS,
  getPoint,
  midpoint2D,
} from './landmarks';
import { OneEuroPointFilter } from './smoothing';

interface AnchorFilterBank {
  forehead: OneEuroPointFilter;
  leftCheek: OneEuroPointFilter;
  rightCheek: OneEuroPointFilter;
  leftEye: OneEuroPointFilter;
  rightEye: OneEuroPointFilter;
  mouthCenter: OneEuroPointFilter;
  noseTip: OneEuroPointFilter;
}

function createAnchorFilterBank(): AnchorFilterBank {
  return {
    forehead: new OneEuroPointFilter(1.5, 0.12),
    leftCheek: new OneEuroPointFilter(1.5, 0.12),
    rightCheek: new OneEuroPointFilter(1.5, 0.12),
    leftEye: new OneEuroPointFilter(1.6, 0.12),
    rightEye: new OneEuroPointFilter(1.6, 0.12),
    mouthCenter: new OneEuroPointFilter(1.8, 0.14),
    noseTip: new OneEuroPointFilter(1.6, 0.12),
  };
}

export class VisionPipeline {
  private faceLandmarker: FaceLandmarker | null = null;
  private handLandmarker: HandLandmarker | null = null;
  private imageSegmenter: ImageSegmenter | null = null;

  private activeDelegate: 'GPU' | 'CPU' = 'GPU';
  private lastTimestamp = 0;
  private frameCounter = 0;
  private initialized = false;

  private segCanvas: HTMLCanvasElement;
  private segCtx: CanvasRenderingContext2D | null;
  private cachedSegmentation: SegmentationData | null = null;

  private prevCentroids: [Point2D | null, Point2D | null] = [null, null];
  private anchorBanks: [AnchorFilterBank, AnchorFilterBank] = [
    createAnchorFilterBank(),
    createAnchorFilterBank(),
  ];

  private lastMotionCentroid: Point2D | null = null;

  constructor() {
    this.segCanvas = document.createElement('canvas');
    this.segCanvas.width = 256;
    this.segCanvas.height = 144;
    this.segCtx = this.segCanvas.getContext('2d', { willReadFrequently: true });
  }

  getDelegate(): 'GPU' | 'CPU' {
    return this.activeDelegate;
  }

  isReady(): boolean {
    return this.initialized;
  }

  async init(useGpu: boolean): Promise<{ ok: true } | { ok: false; message: string }> {
    if (this.initialized) return { ok: true };

    try {
      const wasm = await FilesetResolver.forVisionTasks('/wasm');
      const preferred: 'GPU' | 'CPU' = useGpu ? 'GPU' : 'CPU';

      try {
        await this.createTasks(wasm, preferred);
        this.activeDelegate = preferred;
      } catch (gpuErr) {
        if (preferred === 'GPU') {
          console.warn('GPU delegate failed, falling back to CPU:', gpuErr);
          await this.createTasks(wasm, 'CPU');
          this.activeDelegate = 'CPU';
        } else {
          throw gpuErr;
        }
      }

      this.initialized = true;
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal memuat model pelacak lokal.',
      };
    }
  }

  private async createTasks(
    wasm: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
    delegate: 'GPU' | 'CPU',
  ): Promise<void> {
    this.disposeTasks();
    this.faceLandmarker = await FaceLandmarker.createFromOptions(wasm, {
      baseOptions: {
        modelAssetPath: '/models/face_landmarker.task',
        delegate,
      },
      runningMode: 'VIDEO',
      numFaces: 2,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });

    this.handLandmarker = await HandLandmarker.createFromOptions(wasm, {
      baseOptions: {
        modelAssetPath: '/models/hand_landmarker.task',
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 4,
    });

    this.imageSegmenter = await ImageSegmenter.createFromOptions(wasm, {
      baseOptions: {
        modelAssetPath: '/models/selfie_segmenter.tflite',
        delegate,
      },
      runningMode: 'VIDEO',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  }

  processFrame(
    video: HTMLVideoElement,
    dt: number,
    luminance: number,
    fps: number,
    autoDegraded: boolean,
    perf: PerformanceConfig,
    options?: { enableSegmentation?: boolean; enableHands?: boolean },
  ): FrameResult {
    const timestamp = Math.max(Math.round(performance.now()), this.lastTimestamp + 1);
    this.lastTimestamp = timestamp;
    this.frameCounter += 1;

    const videoWidth = video.videoWidth || 1280;
    const videoHeight = video.videoHeight || 720;

    if (!this.initialized || video.readyState < 2 || !this.faceLandmarker) {
      return this.emptyFrame(timestamp, dt, videoWidth, videoHeight, luminance, fps, autoDegraded);
    }

    const faceResult = this.faceLandmarker.detectForVideo(video, timestamp);
    const faces = this.buildTrackedFaces(faceResult, dt);

    const runHands = (options?.enableHands ?? true) && this.handLandmarker;
    const hands = runHands ? this.detectHands(video, timestamp) : [];

    const wantSeg =
      (options?.enableSegmentation ?? false) &&
      !perf.performanceMode &&
      this.imageSegmenter !== null;
    const segInterval = autoDegraded ? 4 : 2;
    if (wantSeg && this.frameCounter % segInterval === 0) {
      this.updateSegmentation(video, timestamp, perf.segmentationScale);
    }

    const kissDistanceNorm = this.computeNormalizedKissDistance(faces);
    const heartHandsScore = computeHeartHandsScore(hands);
    const motionEnergy = this.computeMotionEnergy(faces, dt);

    return {
      timestamp,
      dt,
      videoWidth,
      videoHeight,
      faces,
      hands,
      segmentation: wantSeg ? this.cachedSegmentation : null,
      luminance,
      motionEnergy,
      facePredictions: [],
      handPredictions: [],
      kissDistanceNorm,
      heartHandsScore,
      fps,
      delegate: this.activeDelegate,
      autoDegraded,
    };
  }

  private emptyFrame(
    timestamp: number,
    dt: number,
    videoWidth: number,
    videoHeight: number,
    luminance: number,
    fps: number,
    autoDegraded: boolean,
  ): FrameResult {
    return {
      timestamp,
      dt,
      videoWidth,
      videoHeight,
      faces: [],
      hands: [],
      segmentation: null,
      luminance,
      motionEnergy: 0,
      facePredictions: [],
      handPredictions: [],
      kissDistanceNorm: null,
      heartHandsScore: 0,
      fps,
      delegate: this.activeDelegate,
      autoDegraded,
    };
  }

  private buildTrackedFaces(
    result: ReturnType<FaceLandmarker['detectForVideo']>,
    dt: number,
  ): TrackedFace[] {
    const rawFaces = result.faceLandmarks ?? [];
    if (rawFaces.length === 0) {
      this.prevCentroids = [null, null];
      return [];
    }

    const candidates = rawFaces.slice(0, 2).map((lms, idx) => {
      const mirrored = lms.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }));
      const nose = getPoint(mirrored, FACE_LANDMARKS.NOSE_BRIDGE);
      const blendshapes: Record<string, number> = {};
      const cats = result.faceBlendshapes?.[idx]?.categories ?? [];
      for (const c of cats) {
        blendshapes[c.categoryName] = c.score;
      }
      return { mirrored, centroid: nose, blendshapes };
    });

    const assigned = this.assignStableIdentities(candidates);
    return assigned.map(({ personIndex, mirrored, centroid, blendshapes }) => {
      const bank = this.anchorBanks[personIndex];
      const forehead = bank.forehead.filter(getPoint(mirrored, FACE_LANDMARKS.FOREHEAD_CENTER), dt);
      const leftCheek = bank.leftCheek.filter(
        getPoint(mirrored, FACE_LANDMARKS.LEFT_BLUSH_CENTER),
        dt,
      );
      const rightCheek = bank.rightCheek.filter(
        getPoint(mirrored, FACE_LANDMARKS.RIGHT_BLUSH_CENTER),
        dt,
      );
      const leftEye = bank.leftEye.filter(getPoint(mirrored, FACE_LANDMARKS.LEFT_EYE_OUTER), dt);
      const rightEye = bank.rightEye.filter(getPoint(mirrored, FACE_LANDMARKS.RIGHT_EYE_OUTER), dt);
      const mouthCenter = bank.mouthCenter.filter(
        midpoint2D(
          getPoint(mirrored, FACE_LANDMARKS.UPPER_LIP_TOP),
          getPoint(mirrored, FACE_LANDMARKS.LOWER_LIP_BOTTOM),
        ),
        dt,
      );
      const noseTip = bank.noseTip.filter(getPoint(mirrored, FACE_LANDMARKS.NOSE_TIP), dt);

      const smileLeft = blendshapes.mouthSmileLeft ?? 0;
      const smileRight = blendshapes.mouthSmileRight ?? 0;

      return {
        personIndex,
        landmarks: mirrored,
        smoothedAnchors: {
          forehead,
          leftCheek,
          rightCheek,
          leftEye,
          rightEye,
          mouthCenter,
          noseTip,
        },
        blendshapes,
        headYaw: computeHeadYawEstimate(mirrored),
        headRoll: computeEyeRoll(mirrored),
        faceWidth: computeFaceWidth(mirrored),
        centroid,
        smileScore: (smileLeft + smileRight) * 0.5,
      };
    });
  }

  private assignStableIdentities<T extends { centroid: Point2D }>(
    items: T[],
  ): Array<T & { personIndex: 0 | 1 }> {
    if (items.length === 1) {
      const single = items[0]!;
      const prev0 = this.prevCentroids[0];
      const prev1 = this.prevCentroids[1];
      let personIndex: 0 | 1 = single.centroid.x <= 0.5 ? 0 : 1;
      if (prev0 && prev1) {
        const d0 = distance2D(single.centroid, prev0);
        const d1 = distance2D(single.centroid, prev1);
        personIndex = d0 <= d1 ? 0 : 1;
      }
      this.prevCentroids[personIndex] = single.centroid;
      return [{ ...single, personIndex }];
    }

    const first = items[0]!;
    const second = items[1]!;
    const prev0 = this.prevCentroids[0];
    const prev1 = this.prevCentroids[1];

    let swapOrder = first.centroid.x > second.centroid.x;
    if (prev0 && prev1) {
      const directCost = distance2D(first.centroid, prev0) + distance2D(second.centroid, prev1);
      const swappedCost = distance2D(second.centroid, prev0) + distance2D(first.centroid, prev1);
      if (Math.abs(directCost - swappedCost) > 0.04) {
        swapOrder = swappedCost < directCost;
      }
    }

    const leftFace = swapOrder ? second : first;
    const rightFace = swapOrder ? first : second;
    this.prevCentroids = [leftFace.centroid, rightFace.centroid];
    return [
      { ...leftFace, personIndex: 0 },
      { ...rightFace, personIndex: 1 },
    ];
  }

  private detectHands(video: HTMLVideoElement, timestamp: number): TrackedHand[] {
    if (!this.handLandmarker) return [];
    const res = this.handLandmarker.detectForVideo(video, timestamp);
    const hands: TrackedHand[] = [];
    for (let i = 0; i < (res.landmarks?.length ?? 0); i += 1) {
      const raw = res.landmarks[i];
      if (!raw) continue;
      const mirrored = raw.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }));
      const cat = res.handedness?.[i]?.[0]?.categoryName;
      const handedness: 'Left' | 'Right' = cat === 'Left' ? 'Left' : 'Right';
      hands.push({
        handedness,
        landmarks: mirrored,
        centroid: getPoint(mirrored, 9),
      });
    }
    return hands;
  }

  private updateSegmentation(video: HTMLVideoElement, timestamp: number, scale: number): void {
    if (!this.imageSegmenter || !this.segCtx) return;
    const targetW = Math.max(128, Math.round((video.videoWidth || 640) * scale));
    const targetH = Math.max(72, Math.round((video.videoHeight || 360) * scale));
    if (this.segCanvas.width !== targetW || this.segCanvas.height !== targetH) {
      this.segCanvas.width = targetW;
      this.segCanvas.height = targetH;
    }

    this.segCtx.save();
    this.segCtx.scale(-1, 1);
    this.segCtx.drawImage(video, -targetW, 0, targetW, targetH);
    this.segCtx.restore();

    const result = this.imageSegmenter.segmentForVideo(this.segCanvas, timestamp);
    try {
      const mask = result.confidenceMasks?.[0];
      if (!mask) return;
      const raw = mask.getAsFloat32Array();
      this.cachedSegmentation = {
        mask: new Float32Array(raw),
        width: mask.width,
        height: mask.height,
      };
    } finally {
      result.close();
    }
  }

  private computeNormalizedKissDistance(faces: readonly TrackedFace[]): number | null {
    if (faces.length < 2) return null;
    const a = faces[0]!;
    const b = faces[1]!;
    const avgWidth = Math.max((a.faceWidth + b.faceWidth) * 0.5, 0.04);
    return distance2D(a.centroid, b.centroid) / avgWidth;
  }

  private computeMotionEnergy(faces: readonly TrackedFace[], dt: number): number {
    const lead = faces[0];
    if (!lead) {
      this.lastMotionCentroid = null;
      return 0;
    }
    if (!this.lastMotionCentroid) {
      this.lastMotionCentroid = lead.centroid;
      return 0;
    }
    const speed = distance2D(lead.centroid, this.lastMotionCentroid) / Math.max(dt, 0.01);
    this.lastMotionCentroid = lead.centroid;
    return Math.min(1, speed * 1.4);
  }

  dispose(): void {
    this.disposeTasks();
    this.initialized = false;
  }

  private disposeTasks(): void {
    this.faceLandmarker?.close();
    this.handLandmarker?.close();
    this.imageSegmenter?.close();
    this.faceLandmarker = null;
    this.handLandmarker = null;
    this.imageSegmenter = null;
  }
}
