import { storage } from '../core/storage';
import type { TrainingSample } from '../types';

export type ModelDomain = 'face' | 'hand';

export const DEFAULT_LABELS: Record<ModelDomain, string[]> = {
  face: ['neutral', 'smile', 'big_smile', 'tongue_out', 'kiss_lips', 'wink', 'surprised'],
  hand: ['none', 'peace', 'thumbs_up', 'heart_half', 'open_palm'],
};

interface StoredDataset {
  labels: string[];
  samples: TrainingSample[];
}

function keyFor(domain: ModelDomain): string {
  return `dataset:${domain}`;
}

export class DatasetManager {
  private cache: Record<ModelDomain, StoredDataset> = {
    face: { labels: [...DEFAULT_LABELS.face], samples: [] },
    hand: { labels: [...DEFAULT_LABELS.hand], samples: [] },
  };

  async load(domain: ModelDomain): Promise<StoredDataset> {
    const stored = await storage.get<StoredDataset>(keyFor(domain));
    if (stored && Array.isArray(stored.labels) && Array.isArray(stored.samples)) {
      this.cache[domain] = stored;
    }
    return this.cache[domain];
  }

  getSnapshot(domain: ModelDomain): StoredDataset {
    return this.cache[domain];
  }

  async addLabel(domain: ModelDomain, rawName: string): Promise<string | null> {
    const clean = rawName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!clean) return null;
    if (!this.cache[domain].labels.includes(clean)) {
      this.cache[domain].labels.push(clean);
      await storage.set(keyFor(domain), this.cache[domain]);
    }
    return clean;
  }

  async addSamples(domain: ModelDomain, label: string, featureVectors: number[][]): Promise<void> {
    if (!this.cache[domain].labels.includes(label)) {
      this.cache[domain].labels.push(label);
    }
    const now = Date.now();
    for (let i = 0; i < featureVectors.length; i += 1) {
      this.cache[domain].samples.push({
        id: `${now}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        domain,
        label,
        features: featureVectors[i]!,
        createdAt: now,
      });
    }
    await storage.set(keyFor(domain), this.cache[domain]);
  }

  async clearLabel(domain: ModelDomain, label: string): Promise<void> {
    this.cache[domain].samples = this.cache[domain].samples.filter((s) => s.label !== label);
    await storage.set(keyFor(domain), this.cache[domain]);
  }

  async resetDomain(domain: ModelDomain): Promise<void> {
    this.cache[domain] = { labels: [...DEFAULT_LABELS[domain]], samples: [] };
    await storage.set(keyFor(domain), this.cache[domain]);
  }

  countByLabel(domain: ModelDomain): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const label of this.cache[domain].labels) {
      counts[label] = 0;
    }
    for (const sample of this.cache[domain].samples) {
      counts[sample.label] = (counts[sample.label] ?? 0) + 1;
    }
    return counts;
  }

  exportJson(domain: ModelDomain): string {
    return JSON.stringify(this.cache[domain], null, 2);
  }

  async importJson(domain: ModelDomain, rawJson: string): Promise<boolean> {
    try {
      const parsed = JSON.parse(rawJson) as Partial<StoredDataset>;
      if (!Array.isArray(parsed.labels) || !Array.isArray(parsed.samples)) {
        return false;
      }
      this.cache[domain] = {
        labels: parsed.labels.map(String),
        samples: parsed.samples.filter(
          (s): s is TrainingSample =>
            Boolean(s && typeof s.label === 'string' && Array.isArray(s.features)),
        ),
      };
      await storage.set(keyFor(domain), this.cache[domain]);
      return true;
    } catch {
      return false;
    }
  }
}
