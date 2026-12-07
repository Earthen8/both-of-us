export class AudioPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentGain: GainNode | null = null;
  private bufferCache = new Map<string, AudioBuffer | null>();
  private muted = false;

  unlock(): void {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.freqBins = new Uint8Array(this.analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.masterGain.gain.value = this.muted ? 0 : 1;
    }
    if (this.ctx?.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  playShutterClick(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.06);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  async preload(url: string): Promise<boolean> {
    if (!url) return false;
    if (this.bufferCache.has(url)) {
      return this.bufferCache.get(url) !== null;
    }
    this.unlock();
    if (!this.ctx) return false;

    try {
      const normalizedUrl = url.startsWith('/') ? url : `/${url}`;
      const res = await fetch(normalizedUrl);
      if (!res.ok) {
        this.bufferCache.set(url, null);
        return false;
      }
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) {
        this.bufferCache.set(url, null);
        return false;
      }
      const arr = await res.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
      this.bufferCache.set(url, decoded);
      return true;
    } catch {
      this.bufferCache.set(url, null);
      return false;
    }
  }

  async playSnippet(
    url: string,
    startSec: number,
    durationSec: number,
    fadeSec = 1.2,
  ): Promise<boolean> {
    this.stopCurrent(0.3);
    const loaded = await this.preload(url);
    if (!loaded || !this.ctx || !this.masterGain) return false;

    const buffer = this.bufferCache.get(url);
    if (!buffer) return false;

    const safeStart = Math.min(Math.max(0, startSec), Math.max(0, buffer.duration - 1));
    const safeDuration = Math.min(durationSec, Math.max(1, buffer.duration - safeStart));
    const now = this.ctx.currentTime;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.85, now + Math.min(fadeSec, safeDuration * 0.35));

    const fadeOutStart = now + Math.max(0.2, safeDuration - fadeSec);
    gain.gain.setValueAtTime(0.85, fadeOutStart);
    gain.gain.linearRampToValueAtTime(0.001, now + safeDuration);

    source.connect(gain);
    gain.connect(this.masterGain);
    source.start(now, safeStart, safeDuration);

    this.currentSource = source;
    this.currentGain = gain;
    return true;
  }

  stopCurrent(fadeSec = 0.35): void {
    if (!this.ctx || !this.currentSource || !this.currentGain) return;
    const now = this.ctx.currentTime;
    try {
      this.currentGain.gain.cancelScheduledValues(now);
      this.currentGain.gain.setValueAtTime(this.currentGain.gain.value, now);
      this.currentGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      this.currentSource.stop(now + fadeSec + 0.05);
    } catch {
      // Source may already be stopped.
    }
    this.currentSource = null;
    this.currentGain = null;
  }

  sampleSpectrum(bars = 12): number[] {
    if (!this.analyser || !this.freqBins || this.muted) {
      return new Array(bars).fill(0.1);
    }
    this.analyser.getByteFrequencyData(this.freqBins);
    const out: number[] = [];
    const step = Math.max(1, Math.floor(this.freqBins.length / bars));
    for (let i = 0; i < bars; i += 1) {
      const val = this.freqBins[i * step] ?? 0;
      out.push(Math.max(0.08, val / 255));
    }
    return out;
  }
}
