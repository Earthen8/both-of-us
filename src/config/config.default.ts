import type { AppConfig } from '../types';

export const DEFAULT_CONFIG: AppConfig = {
  couple: {
    nameA: 'Aku',
    nameB: 'Kamu',
    anniversaryDate: '2024-05-14',
    specialDates: [
      { label: 'Hari pertama ketemu', date: '2024-05-14' },
      { label: 'Photobooth pertama kita', date: '2026-12-07' },
    ],
  },
  intro: {
    title: 'Photobooth-nya baru buka.',
    subtitle: 'Khusus hari ini. Khusus kamu.',
  },
  poses: [
    {
      id: 'pose-1',
      prompt: 'Pose 1: Senyum paling lepas bareng',
      hint: 'Tersenyum berdua ke kamera.',
      trigger: 'smile_both',
      effect: 'flowerCrown',
      background: 'none',
    },
    {
      id: 'pose-2',
      prompt: 'Pose 2: Cium pipi atau merapat',
      hint: 'Dekatkan wajah kalian dan arahkan ke satu sama lain.',
      trigger: 'kiss_cheek',
      effect: 'coupleThread',
      background: 'starry_night',
    },
    {
      id: 'pose-3',
      prompt: 'Pose 3: Bikin bentuk hati berdua',
      hint: 'Satukan ibu jari dan telunjuk kalian membentuk hati.',
      trigger: 'heart_hands',
      effect: 'butterflies',
      background: 'flower_garden',
    },
    {
      id: 'pose-4',
      prompt: 'Pose 4: Melet paling lucu',
      hint: 'Julurkan lidah atau tekan Spasi kalau mau gaya bebas.',
      trigger: 'tongue_out',
      effect: 'sparkleBlush',
      background: 'paris_dusk',
    },
  ],
  memories: {
    photos: [],
  },
  music: {
    snippets: [],
  },
  wrapped: {
    slides: ['title', 'stats', 'memories', 'days_together', 'music', 'closing'],
    closingMessage:
      'Terima kasih sudah mau duduk di depan kamera hari ini. Semoga strip kecil ini jadi awal dari banyak foto kita berdua.',
  },
  strip: {
    footerText: 'Strip ke-1 dari seribu yang bakal kita bikin.',
    footerDate: true,
    style: 'vintage',
  },
  detection: {
    smileThreshold: 0.48,
    kissDistanceThreshold: 1.35,
    heartHandsThreshold: 0.14,
    confidenceEnter: 0.78,
    confidenceExit: 0.55,
    holdTimeMs: 400,
    cooldownMs: 1400,
    autoFallbackSec: 16,
  },
  performance: {
    targetFps: 30,
    segmentationScale: 0.35,
    useGpu: true,
    performanceMode: false,
  },
};
