import type { AppConfig } from '../types';

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<U>
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

// TODO: Copy this file to src/config/config.local.ts (gitignored) and fill in your personal details.
export const LOCAL_CONFIG: DeepPartial<AppConfig> = {
  couple: {
    nameA: 'Raka',
    nameB: 'Nadia',
    anniversaryDate: '2024-05-14',
    specialDates: [
      { label: 'Kencan kopi pertama', date: '2024-05-14' },
      { label: 'Trip ke Bandung', date: '2025-01-19' },
    ],
  },
  intro: {
    title: 'Photobooth-nya baru buka.',
    subtitle: 'Khusus hari ini. Khusus kamu, Nadia.',
  },
  memories: {
    // TODO: Put your couple photos inside public/memories/ and update these file paths.
    photos: [
      {
        file: 'memories/kenangan-1.jpg',
        caption: 'Waktu kehujanan sepulang nonton',
        date: '2024-06-02',
      },
      {
        file: 'memories/kenangan-2.jpg',
        caption: 'Sarapan bubur pagi di Bandung',
        date: '2025-01-19',
      },
    ],
  },
  music: {
    // TODO: Put your .mp3 files inside public/audio/ and tune startSec/durationSec to the chorus.
    ambientFile: 'audio/ambient.mp3',
    snippets: [
      {
        title: 'Lagu Kita (Contoh)',
        artist: 'Artis Favorit',
        file: 'audio/snippet-1.mp3',
        startSec: 42,
        durationSec: 18,
        caption: 'Bagian reff yang selalu kita putar di mobil.',
      },
    ],
  },
  wrapped: {
    closingMessage:
      'Terima kasih sudah jadi rumah paling hangat buat aku. Simpan strip fotonya ya, nanti kita cetak bareng.',
  },
  strip: {
    footerText: 'Strip ke-1 dari seribu yang bakal kita bikin.',
    footerDate: true,
    style: 'vintage',
  },
};
