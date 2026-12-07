# Booth of Us

A minimalist, browser-based romantic photobooth built for couples. Two people sit in front of a laptop webcam, pose together with real-time MediaPipe face and hand landmark tracking, watch a personal session recap with music snippets, and export a print-ready 2x6 inch photo strip or 4x6 inch twin sheet.

Everything personal lives in one local config file (`src/config/config.local.ts`, gitignored) and two asset folders (`public/memories/`, `public/audio/`), so anyone can fork the repository and customize it for their partner.

## Demo

<!-- TODO: Replace the placeholders below with a real screen-recording GIF and strip screenshot. -->
`[PLACEHOLDER: Add a screen-recording GIF of the 4-pose session and strip reveal here]`

`[PLACEHOLDER: Add a screenshot of the 600x1800 strip and 4x6 print sheet here]`

## Features

- **Zero-training landmark triggers**: Uses local MediaPipe `FaceLandmarker` (2 faces, 478 landmarks + blendshapes) and `HandLandmarker` (up to 4 hands) with One-Euro anchor smoothing and EMA + hysteresis + hold-time stabilization:
  - `smile_both`: both faces smiling simultaneously
  - `kiss_cheek`: close normalized face distance + inward head yaw
  - `heart_hands`: two mirrored hands forming a heart with thumb and index tips
  - `tongue_out`: tuned geometric + blendshape heuristic (open jaw + lowered lower lip + mouth aspect ratio while filtering out laughs and startled gasps), with Spacebar / timer fallback always available
- **7 Canvas 2D effects**: Flower crowns (distinct colors per person), orbiting butterflies, sparkle blush, glowing couple thread between both faces, heart bursts on capture, a 2-second face-mesh reveal during calibration, and segmentation-based background replacement (starry night, flower garden, Paris at dusk) switchable per pose or live in the booth.
- **Session recap (Wrapped)**: Vertical-story recap with real session stats, memory photo collage, live days-together counter, Web Audio chorus snippets with fades, and a gently typed closing note.
- **Print-ready PNG export**: Downloads a `600x1800` px strip (2x6 inches at 300 DPI with embedded `pHYs` metadata) and a `1200x1800` px 4x6-inch sheet containing two identical strips side by side with crop guides.

## Quickstart

```bash
npm install && npm run setup && npm run dev
```

`npm run setup` downloads `face_landmarker.task` and `hand_landmarker.task` into `public/models/` and copies the MediaPipe WASM files into `public/wasm/`. After setup completes, the app runs offline with zero external network calls.

## Folder Map

```text
booth-of-us/
  scripts/               # Model downloader and MediaPipe WASM copier
  public/
    models/              # Local MediaPipe .task files (downloaded via setup)
    wasm/                # Local MediaPipe WASM binaries (copied via setup)
    audio/               # Your gitignored .mp3 snippets
    memories/            # Your gitignored couple photos
    effects/             # Original vector SVG marks
  src/
    config/              # config.default.ts, config.local.example.ts, strings.id.ts
    core/                # Camera, rAF loop, VisionPipeline, landmarks, smoothing, state
    ml/                  # Pure geometric + blendshape TriggerEngine
    effects/             # 6 Canvas 2D effects + pooled particles
    screens/             # Intro, Calibrate, Booth, Wrapped, Result
    export/              # 600x1800 strip, 1200x1800 4x6 print sheet, film grain, 300 DPI PNG
    audio/               # Web Audio snippet player with GainNode fades
  docs/                  # Personalization and architecture guides
  tests/                 # Vitest unit tests
```

## How It Works

```mermaid
flowchart LR
  Cam[Webcam 720p] --> Vision[MediaPipe Face & Hand Landmarker]
  Vision --> Smooth[One-Euro Anchor Smoothing + A/B Tracker]
  Smooth --> Trig[Geometric & Blendshape Triggers + Hysteresis]
  Smooth --> Fx[Layered Canvas 2D Effects]
  Trig --> Capture[Countdown + Flash + Strip Capture]
  Capture --> Wrapped[Wrapped Recap + Web Audio Snippets]
  Capture --> Export[600x1800 Strip & 1200x1800 4x6 Print PNG]
```

## Personalization Guide

Copy `src/config/config.local.example.ts` to `src/config/config.local.ts` (gitignored), drop your photos into `public/memories/` and MP3 tracks into `public/audio/`, and edit your names, anniversary date, 4 poses, and closing message.

See [docs/HOW_TO_PERSONALIZE.md](docs/HOW_TO_PERSONALIZE.md) for complete config examples.

## Print Guide (Photocopy Shop)

1. On the Result screen, pick your strip frame style (`Vintage Hangat`, `Putih Bersih`, or `Pastel Lembut`).
2. Click **Unduh Lembar Cetak 4x6 (2 Strip)** to download the `1200x1800` px PNG (300 DPI `pHYs` metadata embedded).
3. At the print shop, print the `1200x1800` file on **4x6 inch (4R) photo paper at actual size (100%, no scaling)**.
4. Cut cleanly along the dashed center crop guide to get two identical 2x6 inch strips.

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `Space` | Capture immediately (manual fallback during any pose) |
| `N` | Advance to the next pose |
| `R` | Retake the current pose |
| `F` | Toggle fullscreen |
| `M` | Mute or unmute audio |
| `ArrowLeft` / `ArrowRight` | Navigate slides in Wrapped |
| `Esc` | Jump to Result strip or close an open dialog |
| `?` | Open the in-app shortcuts dialog |

## Privacy

Nothing leaves your machine. Webcam video frames, landmarks, and exported PNGs stay strictly in local browser memory. There is no backend, no analytics, and no runtime cloud API call.

## Panduan Singkat (Bahasa Indonesia)

**Booth of Us** adalah photobooth studio minimalis di browser yang berjalan 100% lokal tanpa perlu melatih model dulu.

1. Jalankan `npm install && npm run setup && npm run dev`.
2. Salin `src/config/config.local.example.ts` ke `src/config/config.local.ts` untuk mengisi nama panggilan, tanggal jadian, foto kenangan (`public/memories/`), dan potongan lagu (`public/audio/`).
3. Buka `http://localhost:5173`, duduk berdua di depan kamera, ikuti 4 pose, tonton kilas balik sesi, lalu unduh lembar cetak 4x6 inci untuk dicetak di tempat fotokopi pada ukuran asli 100% tanpa skala.

## Credits & License

Built with MediaPipe Tasks Vision (`@mediapipe/tasks-vision`), Cormorant Garamond, and Plus Jakarta Sans (via `@fontsource`).

Released under the [MIT License](LICENSE).
