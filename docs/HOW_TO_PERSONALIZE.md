# How to Personalize Booth of Us

All personal details are isolated from source defaults so you never risk committing private photos, audio, or messages to git.

## 1. Create your local config

Copy the example file:

```bash
cp src/config/config.local.example.ts src/config/config.local.ts
```

`src/config/config.local.ts` is listed in `.gitignore`. On build and dev startup, `src/config/index.ts` merges your `LOCAL_CONFIG` over `DEFAULT_CONFIG`.

## 2. Add your photos and audio (optional)

- Put JPEG/PNG/WebP photos in `public/memories/` (gitignored).
- Put MP3 files in `public/audio/` (gitignored).
- If any file is missing, the app skips it cleanly without crashing.

## 3. Example `config.local.ts`

```ts
import type { AppConfig } from '../types';

export const LOCAL_CONFIG = {
  couple: {
    nameA: 'Raka',
    nameB: 'Nadia',
    anniversaryDate: '2024-05-14',
    specialDates: [
      { label: 'Kencan pertama', date: '2024-05-14' },
    ],
  },
  intro: {
    title: 'Photobooth-nya baru buka.',
    subtitle: 'Khusus hari ini. Khusus kamu, Nadia.',
  },
  memories: {
    photos: [
      { file: 'memories/kopi-pertama.jpg', caption: 'Kopi susu pertama kita', date: '2024-05-14' },
    ],
  },
  music: {
    snippets: [
      {
        title: 'Lagu Kita',
        artist: 'Penyanyi Favorit',
        file: 'audio/lagu-kita.mp3',
        startSec: 45,
        durationSec: 18,
        caption: 'Selalu keputar setiap perjalanan jauh.',
      },
    ],
  },
  wrapped: {
    closingMessage: 'Terima kasih sudah selalu bikin hari biasa terasa spesial.',
  },
  strip: {
    footerText: 'Strip ke-1 dari seribu yang bakal kita bikin.',
    footerDate: true,
    style: 'vintage',
  },
} satisfies Partial<Record<keyof AppConfig, unknown>>;
```

## 4. Customizing the 4 poses

Each pose entry accepts:

- `trigger`: `'smile_both' | 'kiss_cheek' | 'heart_hands' | 'tongue_out' | 'custom_label' | 'manual' | 'timer'`
- `customLabel`: label name trained in the Training Booth (used when `trigger` is `'custom_label'`)
- `effect`: `'flowerCrown' | 'butterflies' | 'sparkleBlush' | 'coupleThread' | 'heartBurst' | 'meshReveal' | 'backgrounds' | 'silhouetteParticles' | 'doubleExposure'`
- `background`: `'none' | 'starry_night' | 'flower_garden' | 'paris_dusk'`
