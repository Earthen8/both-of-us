# Booth of Us

A romantic, browser-based photobooth built for couples. Two people sit in front of a laptop webcam, pose together with real-time face and hand tracking, trigger captures using expressions you trained on your own faces, watch a personal session recap with music snippets, and export a print-ready 2x6 inch photo strip or 4x6 inch twin sheet.

Everything personal lives in one local config file (`src/config/config.local.ts`, gitignored) and two asset folders (`public/memories/`, `public/audio/`), so anyone can fork the repository and customize it for their partner.

## Demo

`[PLACEHOLDER: Add a screen-recording GIF of the 4-pose session and strip reveal here]`

`[PLACEHOLDER: Add a screenshot of the Training Booth confusion matrix and 4x6 print sheet here]`

## Features

- **Real-time dual-person tracking**: Runs MediaPipe `FaceLandmarker` (2 faces, 478 landmarks, blendshapes), `HandLandmarker` (up to 4 hands), and `ImageSegmenter` locally in WebAssembly/WebGL with stable left/right A/B tracking and One-Euro anchor smoothing.
- **Custom in-browser ML triggers**: Train a small TensorFlow.js MLP on your own faces and hands in the Training Booth (`?mode=train`) for expressions like `tongue_out` ("melet"), `smile`, `kiss_lips`, or custom poses. Includes EMA + hysteresis + hold-time stabilization so triggers do not flicker.
- **Geometric couple triggers**: Rule-based detection for cheek kisses (`kiss_cheek`, normalized face distance + head yaw) and two-hand hearts (`heart_hands`), tunable in config.
- **9 Canvas 2D effects**: Flower crowns (per-person colors), orbiting butterflies, sparkle blush, glowing couple thread between both faces, heart particle bursts, mesh reveal scan animation, feathered background swaps (starry night, flower garden, Paris at dusk), motion silhouette particles, and memory double exposure.
- **Session recap (Wrapped)**: Vertical-story recap with real computed session stats, memory photo collage, live days-together counter, Web Audio chorus snippets with fades, and a gently typed closing note.
- **Print-ready PNG export**: Downloads a `600x1800` px strip (2x6 inches at 300 DPI with embedded `pHYs` metadata) and a `1200x1800` px 4x6-inch sheet containing two identical strips side by side with crop guides.

## Quickstart

```bash
npm install && npm run setup && npm run dev
```

`npm run setup` downloads the three MediaPipe `.task`/`.tflite` models into `public/models/` and copies the MediaPipe WASM runtime files from `node_modules/@mediapipe/tasks-vision/wasm` into `public/wasm/`. After setup completes, the app runs offline with zero external network calls.

## Folder Map

```text
booth-of-us/
  scripts/               # Model downloader and MediaPipe WASM copier
  public/
    models/              # Local MediaPipe .task/.tflite files (downloaded via setup)
    wasm/                # Local MediaPipe WASM binaries (copied via setup)
    audio/               # Your gitignored .mp3 snippets
    memories/            # Your gitignored couple photos
    effects/             # Original vector SVG marks
  src/
    config/              # config.default.ts, config.local.example.ts, strings.id.ts
    core/                # Camera, rAF loop, VisionPipeline, landmarks, smoothing, IndexedDB
    ml/                  # Feature extraction, dataset, TF.js MLP classifier, trigger engine
    effects/             # 9 Canvas 2D effects + pooled particles
    screens/             # Intro, Calibrate, Training, Booth, Wrapped, Result
    export/              # 600x1800 strip, 1200x1800 4x6 print sheet, film grain, 300 DPI PNG
    audio/               # Web Audio snippet player with GainNode fades and ducking
  docs/                  # Personalization, training, and architecture guides
  tests/                 # Vitest unit tests for pure logic
```

## How It Works

```mermaid
flowchart LR
  Cam[Webcam 720p] --> Vision[MediaPipe Face, Hand, Segmenter]
  Vision --> Smooth[One-Euro Anchor Smoothing + A/B Tracker]
  Vision --> Feat[Normalized Feature Vector]
  Feat --> MLP[TF.js Local MLP]
  Smooth --> Trig[Hysteresis + Hold-Time Triggers]
  MLP --> Trig
  Smooth --> Fx[9 Layered Canvas 2D Effects]
  Trig --> Capture[Countdown + Flash + Clean/Composited Capture]
  Capture --> Wrapped[Wrapped Recap + Web Audio Snippets]
  Capture --> Export[600x1800 Strip & 1200x1800 4x6 Print PNG]
```

## Training Guide

Open `http://localhost:5173/?mode=train` (or press `T` in the app and confirm) before your session:

1. Pick **Ekspresi Wajah** or **Gestur Tangan**.
2. Select a label (for example `tongue_out`) and capture ~80 samples using **Rekam 3 Detik** or holding the record button while varying head angle, distance, and lighting slightly.
3. Repeat for `neutral` and any other labels you want to use in your poses.
4. Click **Latih Model Sekarang** to train the MLP in-browser and review the validation accuracy and confusion matrix.
5. Test live predictions on the bars below the preview, and optionally export a JSON backup.

See [docs/TRAINING_GUIDE.md](docs/TRAINING_GUIDE.md) for detailed tips on fixing weak classes.

## Personalization Guide

Copy `src/config/config.local.example.ts` to `src/config/config.local.ts` (gitignored), drop your photos into `public/memories/` and your MP3 tracks into `public/audio/`, and edit your names, anniversary date, 4 poses, and closing message.

See [docs/HOW_TO_PERSONALIZE.md](docs/HOW_TO_PERSONALIZE.md) for complete config examples.

## Print Guide (Photocopy Shop)

1. On the Result screen, choose your strip frame style (`Vintage Hangat`, `Putih Bersih`, or `Pastel Lembut`).
2. Click **Unduh Lembar Cetak 4x6 (2 Strip)** to download the `1200x1800` px PNG (embedded with 300 DPI `pHYs` metadata).
3. At the print or photocopy shop, ask them to print the `1200x1800` sheet on **4x6 inch (4R) photo paper at actual size (100%, no scaling or fit-to-page)**.
4. Cut cleanly along the dashed center crop guide to get two identical 2x6 inch photobooth strips (one for each of you).

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `Space` | Capture immediately (manual fallback during any pose) |
| `N` | Advance to the next pose |
| `R` | Retake the current pose |
| `F` | Toggle fullscreen |
| `D` | Toggle debug overlay (FPS, delegate, landmarks, trigger scores) |
| `M` | Mute or unmute audio |
| `T` | Open Training Booth (with confirmation dialog) |
| `ArrowLeft` / `ArrowRight` | Navigate slides in Wrapped |
| `Esc` | Jump to Result strip or close an open dialog |
| `?` | Open the in-app shortcuts dialog |

## Troubleshooting

- **Models fail to load or 404**: Run `npm run setup` so `.task`/`.tflite` files exist in `public/models/` and WASM files exist in `public/wasm/`.
- **Low FPS on an older laptop**: Enable **Mode Hemat Performa** on the Intro screen, or let auto-degradation scale down segmentation and particle counts automatically below 24 FPS.
- **Camera permission denied**: Click the camera/lock icon in Chrome/Edge's address bar, allow camera access for `localhost`, and reload.
- **Private / Incognito window**: IndexedDB may reject model persistence; the app falls back to in-memory storage and warns you on the Training screen.

## Privacy

Nothing ever leaves your machine. Webcam video frames, landmarks, training samples, trained TF.js weights, and exported PNGs stay strictly in your local browser memory and IndexedDB. There is no backend, no telemetry, and no runtime cloud API call.

## Panduan Singkat (Bahasa Indonesia)

**Booth of Us** adalah photobooth studio di browser yang berjalan 100% lokal di laptop kalian.

1. Jalankan `npm install && npm run setup && npm run dev`.
2. Salin `src/config/config.local.example.ts` ke `src/config/config.local.ts` untuk mengisi nama panggilan, tanggal jadian, foto kenangan (`public/memories/`), dan potongan lagu (`public/audio/`).
3. Buka `?mode=train` terlebih dahulu kalau ingin melatih ekspresi khusus (seperti melet) pada wajah kalian sendiri.
4. Buka halaman utama, duduk berdua di depan kamera, ikuti 4 pose, tonton kilas balik sesi, lalu unduh lembar cetak 4x6 inci untuk dicetak di tempat fotokopi pada ukuran asli 100% tanpa skala.

## Credits & License

Built with MediaPipe Tasks Vision (`@mediapipe/tasks-vision`), TensorFlow.js (`@tensorflow/tfjs`), Cormorant Garamond, and Plus Jakarta Sans (via `@fontsource`).

Released under the [MIT License](LICENSE).
