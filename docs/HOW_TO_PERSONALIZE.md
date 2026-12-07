# How to Personalize Booth of Us

All personal details stay isolated from source defaults so private photos, audio, and messages are never committed to git.

## 1. Create your local config

Copy the example file:

```bash
cp src/config/config.local.example.ts src/config/config.local.ts
```

`src/config/config.local.ts` is gitignored. On dev and build, `src/config/index.ts` merges your `LOCAL_CONFIG` over `DEFAULT_CONFIG`.

## 2. Add your photos and audio (optional)

- Put JPEG/PNG/WebP photos in `public/memories/` (gitignored).
- Put MP3 files in `public/audio/` (gitignored).
- Missing files degrade cleanly without crashing.

## 3. Customizing the 4 poses

Each pose in `poses` accepts:

- `trigger`: `'smile_both' | 'kiss_cheek' | 'heart_hands' | 'tongue_out' | 'manual' | 'timer'`
- `effect`: `'flowerCrown' | 'butterflies' | 'sparkleBlush' | 'coupleThread' | 'heartBurst' | 'meshReveal' | 'backgrounds'`
- `background`: `'none' | 'starry_night' | 'flower_garden' | 'paris_dusk'`

You can also tune `detection.tongueOutThreshold`, `detection.smileThreshold`, `detection.kissDistanceThreshold`, or `detection.heartHandsThreshold` in `config.local.ts`.
