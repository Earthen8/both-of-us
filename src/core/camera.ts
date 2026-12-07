export type CameraErrorKind = 'denied' | 'not_found' | 'in_use' | 'unknown';

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

export class CameraManager {
  readonly video: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private lumCanvas: HTMLCanvasElement;
  private lumCtx: CanvasRenderingContext2D | null;

  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.video.autoplay = true;

    this.lumCanvas = document.createElement('canvas');
    this.lumCanvas.width = 48;
    this.lumCanvas.height = 27;
    this.lumCtx = this.lumCanvas.getContext('2d', { willReadFrequently: true });
  }

  async start(deviceId?: string): Promise<{ ok: true } | { ok: false; kind: CameraErrorKind; message: string }> {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      return { ok: false, kind: 'not_found', message: 'Browser tidak mendukung akses kamera.' };
    }

    const videoConstraint: MediaTrackConstraints = {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 30 },
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
    };

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint, audio: false });
      this.video.srcObject = this.stream;
      await this.video.play();
      return { ok: true };
    } catch (err) {
      return { ok: false, ...classifyCameraError(err) };
    }
  }

  async listDevices(): Promise<CameraDeviceOption[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Kamera ${idx + 1}`,
        }));
    } catch {
      return [];
    }
  }

  sampleLuminance(): number {
    if (!this.lumCtx || this.video.readyState < 2 || this.video.videoWidth === 0) {
      return 128;
    }
    this.lumCtx.drawImage(this.video, 0, 0, this.lumCanvas.width, this.lumCanvas.height);
    const data = this.lumCtx.getImageData(0, 0, this.lumCanvas.width, this.lumCanvas.height).data;
    let total = 0;
    const pixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      total += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    return pixels > 0 ? total / pixels : 128;
  }

  isReady(): boolean {
    return this.video.readyState >= 2 && this.video.videoWidth > 0 && this.video.videoHeight > 0;
  }

  stop(): void {
    if (!this.stream) return;
    for (const track of this.stream.getTracks()) {
      track.stop();
    }
    this.stream = null;
    this.video.srcObject = null;
  }
}

export function drawMirroredVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  width: number,
  height: number,
): void {
  ctx.save();
  ctx.scale(-1, 1);
  ctx.drawImage(video, -width, 0, width, height);
  ctx.restore();
}

function classifyCameraError(err: unknown): { kind: CameraErrorKind; message: string } {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return { kind: 'denied', message: 'Izin kamera ditolak oleh pengguna atau browser.' };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return { kind: 'not_found', message: 'Perangkat kamera tidak ditemukan.' };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return { kind: 'in_use', message: 'Kamera sedang dipakai oleh aplikasi lain.' };
  }
  return {
    kind: 'unknown',
    message: err instanceof Error ? err.message : 'Gagal mengakses kamera.',
  };
}
