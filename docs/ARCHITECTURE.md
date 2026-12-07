# Architecture Overview

Booth of Us is a minimalist client-only TypeScript + Vite application with zero backend and zero custom ML training dependencies.

## Modules

- `src/config/`: Loads `DEFAULT_CONFIG`, merges optional gitignored `config.local.ts` via Vite `import.meta.glob`, and stores Indonesian UI strings in `strings.id.ts`.
- `src/core/`:
  - `camera.ts`: Manages `getUserMedia` (1280x720 ideal), device selection, categorized camera error states, mirrored video drawing, and luminance sampling.
  - `vision.ts`: Runs MediaPipe `FaceLandmarker` (2 faces + blendshapes) and `HandLandmarker` (4 hands) locally in WebAssembly/WebGL with GPU-to-CPU fallback, monotonic timestamps, stable left/right A/B tracking, and One-Euro anchor smoothing.
  - `smoothing.ts`: `OneEuroFilter`, `EmaSmoother`, and `HysteresisTrigger` (enter/exit thresholds, hold time, cooldown).
- `src/ml/triggers.ts`: Evaluates pure geometric and blendshape triggers (`smile_both`, `kiss_cheek`, `heart_hands`, and multi-signal `tongue_out`) through EMA + hysteresis stabilization.
- `src/effects/`: Implements the `Effect` interface (`init`, `update`, `draw`, `dispose`) across 6 Canvas 2D effects (`flowerCrown`, `butterflies`, `sparkleBlush`, `coupleThread`, `heartBurst`, `meshReveal`) and a pooled `ParticlePool`.
- `src/export/`: Renders `600x1800` px strips and `1200x1800` px twin 4x6 print sheets with film grain and embedded 300 DPI `pHYs` chunks.
- `src/screens/`: Minimalist screen controllers (`intro`, `calibrate`, `booth`, `wrapped`, `result`).
