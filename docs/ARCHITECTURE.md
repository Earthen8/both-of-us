# Architecture Overview

Booth of Us is built as a client-only TypeScript + Vite application with zero backend dependencies.

## Modules

- `src/config/`: Loads `DEFAULT_CONFIG`, merges optional gitignored `config.local.ts` via Vite `import.meta.glob`, and holds Indonesian UI strings in `strings.id.ts`.
- `src/core/`:
  - `camera.ts`: Manages `getUserMedia` (1280x720 ideal), device enumeration, categorized camera error states, and low-cost luminance sampling.
  - `vision.ts`: Initializes MediaPipe `FaceLandmarker` (2 faces + blendshapes), `HandLandmarker` (4 hands), and `ImageSegmenter` (`selfie_segmenter.tflite`) with GPU-to-CPU fallback, monotonic timestamps, stable left/right A/B tracking, and One-Euro anchor smoothing.
  - `smoothing.ts`: `OneEuroFilter`, `EmaSmoother`, and `HysteresisTrigger` (enter/exit thresholds, hold time, cooldown).
  - `storage.ts`: IndexedDB key-value persistence with automatic in-memory fallback for private browsing windows.
- `src/ml/`:
  - `features.ts`: Rotation-, scale-, and translation-invariant face feature extraction (84 selected landmarks + 52 canonical blendshapes + 3 mouth/jaw ratios) and hand feature extraction (21 landmarks + handedness + pairwise fingertip distances).
  - `classifier.ts`: TensorFlow.js sequential MLP (`Dense(64) -> Dropout(0.2) -> Dense(32) -> Dense(softmax)`) with feature standardization, class weighting, Gaussian/scale augmentation, IndexedDB saving, and JSON weight export/import.
  - `triggers.ts`: Combines smoothed ML probabilities and geometric rules (`kiss_cheek`, `heart_hands`) into typed `TriggerEvent`s.
- `src/effects/`: Implements the `Effect` interface (`init`, `update`, `draw`, `dispose`) across 9 layered Canvas 2D effects and a pooled `ParticlePool`.
- `src/export/`: Renders `600x1800` px strips and `1200x1800` px twin 4x6 print sheets with film grain and embedded 300 DPI `pHYs` chunks.
- `src/screens/`: State-driven screen controllers (`intro`, `calibrate`, `training`, `booth`, `wrapped`, `result`).

## Extension Points

- **Adding a new visual effect**:
  1. Create a class implementing `Effect` in `src/effects/`.
  2. Add its ID to `EffectId` in `src/types.ts`.
  3. Register an instance in `BoothScreen`'s `EffectRegistry`.
- **Adding a new rule-based trigger**:
  1. Add the trigger name to `TriggerType` in `src/types.ts` and `STRINGS_ID.booth.triggerLabels`.
  2. Implement its scoring branch inside `TriggerEngine.computeRawConfidence` in `src/ml/triggers.ts`.
