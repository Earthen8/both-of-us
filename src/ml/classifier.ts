import * as tf from '@tensorflow/tfjs';
import { storage } from '../core/storage';
import type { ClassifierMetrics, StoredClassifierMeta, TrainingSample } from '../types';
import type { ModelDomain } from './dataset';
import { computeClassifierMetrics } from './metrics';

export interface TrainProgress {
  epoch: number;
  totalEpochs: number;
  loss: number;
  valAccuracy: number;
}

export interface ExportedModelBundle {
  version: 1;
  domain: ModelDomain;
  meta: StoredClassifierMeta;
  samples: TrainingSample[];
  weights: Array<{ name: string; shape: number[]; data: number[] }>;
}

let backendReady = false;

async function ensureTfBackend(): Promise<void> {
  if (backendReady) return;
  try {
    await tf.setBackend('webgl');
    await tf.ready();
  } catch {
    await tf.setBackend('cpu');
    await tf.ready();
  }
  backendReady = true;
}

function metaKey(domain: ModelDomain): string {
  return `classifier-meta:${domain}`;
}

function modelIdbUrl(domain: ModelDomain): string {
  return `indexeddb://booth-of-us-${domain}-mlp`;
}

export class ExpressionClassifier {
  private model: tf.LayersModel | null = null;
  private meta: StoredClassifierMeta | null = null;

  constructor(readonly domain: ModelDomain) {}

  isTrained(): boolean {
    return this.model !== null && this.meta !== null;
  }

  getMeta(): StoredClassifierMeta | null {
    return this.meta;
  }

  async loadSaved(): Promise<boolean> {
    await ensureTfBackend();
    const meta = await storage.get<StoredClassifierMeta>(metaKey(this.domain));
    if (!meta) return false;
    try {
      this.disposeModel();
      this.model = await tf.loadLayersModel(modelIdbUrl(this.domain));
      this.meta = meta;
      return true;
    } catch {
      return false;
    }
  }

  async train(
    samples: readonly TrainingSample[],
    onProgress?: (p: TrainProgress) => void,
    epochs = 40,
  ): Promise<ClassifierMetrics> {
    await ensureTfBackend();
    const grouped = groupActiveSamples(samples);
    const activeLabels = Array.from(grouped.keys());
    if (activeLabels.length < 2) {
      throw new Error('Minimal 2 label berbeda harus memiliki sampel sebelum melatih.');
    }

    const inputDim = samples[0]?.features.length ?? 0;
    const { trainSamples, valSamples } = splitTrainVal(grouped, activeLabels);
    const { mean, std } = computeFeatureStats(trainSamples, inputDim);
    const augmentedTrain = augmentSamples(trainSamples, 2);

    const xTrainArr = standardizeRows(augmentedTrain.map((s) => s.features), mean, std);
    const yTrainIdx = augmentedTrain.map((s) => activeLabels.indexOf(s.label));
    const xValArr = standardizeRows(valSamples.map((s) => s.features), mean, std);
    const yValIdx = valSamples.map((s) => activeLabels.indexOf(s.label));

    const classWeight = computeClassWeights(yTrainIdx, activeLabels.length);
    const model = buildMlpModel(inputDim, activeLabels.length);

    const xTrain = tf.tensor2d(xTrainArr);
    const yTrain = tf.oneHot(tf.tensor1d(yTrainIdx, 'int32'), activeLabels.length);
    const xVal = tf.tensor2d(xValArr);
    const yVal = tf.oneHot(tf.tensor1d(yValIdx, 'int32'), activeLabels.length);

    try {
      await model.fit(xTrain, yTrain, {
        epochs,
        batchSize: 32,
        shuffle: true,
        validationData: [xVal, yVal],
        classWeight,
        callbacks: {
          onEpochEnd: (epoch, logs) => {
            onProgress?.({
              epoch: epoch + 1,
              totalEpochs: epochs,
              loss: Number(logs?.loss ?? 0),
              valAccuracy: Number(logs?.val_acc ?? logs?.acc ?? 0),
            });
          },
        },
      });

      const predIndices = tf.tidy(() => {
        const probs = model.predict(xVal) as tf.Tensor;
        return Array.from(probs.argMax(-1).dataSync());
      });

      const metrics = computeClassifierMetrics(yValIdx, predIndices, activeLabels, samples.length);
      this.disposeModel();
      this.model = model;
      this.meta = { domain: this.domain, labels: activeLabels, mean, std, metrics };
      await this.persist();
      return metrics;
    } finally {
      xTrain.dispose();
      yTrain.dispose();
      xVal.dispose();
      yVal.dispose();
    }
  }

  predict(features: readonly number[]): Record<string, number> {
    if (!this.model || !this.meta || features.length !== this.meta.mean.length) {
      return {};
    }
    const { mean, std, labels } = this.meta;
    const probs = tf.tidy(() => {
      const normalized = features.map((v, i) => (v - (mean[i] ?? 0)) / (std[i] ?? 1));
      const input = tf.tensor2d([normalized]);
      const out = this.model!.predict(input) as tf.Tensor;
      return Array.from(out.dataSync());
    });

    const result: Record<string, number> = {};
    for (let i = 0; i < labels.length; i += 1) {
      result[labels[i]!] = probs[i] ?? 0;
    }
    return result;
  }

  async exportBundle(samples: readonly TrainingSample[]): Promise<ExportedModelBundle | null> {
    if (!this.model || !this.meta) return null;
    const weights = this.model.getWeights().map((tensor, idx) => ({
      name: `w_${idx}`,
      shape: tensor.shape,
      data: Array.from(tensor.dataSync()),
    }));
    return {
      version: 1,
      domain: this.domain,
      meta: this.meta,
      samples: [...samples],
      weights,
    };
  }

  async importBundle(bundle: ExportedModelBundle): Promise<boolean> {
    if (bundle.version !== 1 || bundle.domain !== this.domain) return false;
    await ensureTfBackend();
    const inputDim = bundle.meta.mean.length;
    const model = buildMlpModel(inputDim, bundle.meta.labels.length);
    try {
      const tensors = bundle.weights.map((w) => tf.tensor(w.data, w.shape));
      model.setWeights(tensors);
      tensors.forEach((t) => t.dispose());
      this.disposeModel();
      this.model = model;
      this.meta = bundle.meta;
      await this.persist();
      return true;
    } catch {
      model.dispose();
      return false;
    }
  }

  async clearSaved(): Promise<void> {
    this.disposeModel();
    this.meta = null;
    await storage.remove(metaKey(this.domain));
    try {
      await tf.io.removeModel(modelIdbUrl(this.domain));
    } catch {
      // Ignore if model is not stored in IndexedDB.
    }
  }

  private async persist(): Promise<void> {
    if (!this.model || !this.meta) return;
    await storage.set(metaKey(this.domain), this.meta);
    try {
      await this.model.save(modelIdbUrl(this.domain));
    } catch {
      // Private browsing may block IndexedDB model save; keep in-memory model.
    }
  }

  disposeModel(): void {
    this.model?.dispose();
    this.model = null;
  }
}

function buildMlpModel(inputDim: number, numClasses: number): tf.LayersModel {
  const model = tf.sequential();
  model.add(tf.layers.dense({ units: 64, activation: 'relu', inputShape: [inputDim] }));
  model.add(tf.layers.dropout({ rate: 0.2 }));
  model.add(tf.layers.dense({ units: 32, activation: 'relu' }));
  model.add(tf.layers.dense({ units: numClasses, activation: 'softmax' }));
  model.compile({
    optimizer: tf.train.adam(0.002),
    loss: 'categoricalCrossentropy',
    metrics: ['accuracy'],
  });
  return model;
}

function groupActiveSamples(samples: readonly TrainingSample[]): Map<string, TrainingSample[]> {
  const map = new Map<string, TrainingSample[]>();
  for (const s of samples) {
    const arr = map.get(s.label);
    if (arr) arr.push(s);
    else map.set(s.label, [s]);
  }
  return map;
}

function splitTrainVal(
  grouped: Map<string, TrainingSample[]>,
  labels: readonly string[],
): { trainSamples: TrainingSample[]; valSamples: TrainingSample[] } {
  const trainSamples: TrainingSample[] = [];
  const valSamples: TrainingSample[] = [];
  for (const label of labels) {
    const items = [...(grouped.get(label) ?? [])];
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = items[i]!;
      items[i] = items[j]!;
      items[j] = tmp;
    }
    const valCount = Math.max(1, Math.floor(items.length * 0.2));
    valSamples.push(...items.slice(0, valCount));
    trainSamples.push(...items.slice(valCount));
  }
  if (trainSamples.length === 0) {
    trainSamples.push(...valSamples);
  }
  return { trainSamples, valSamples };
}

function computeFeatureStats(
  samples: readonly TrainingSample[],
  dim: number,
): { mean: number[]; std: number[] } {
  const mean = new Array<number>(dim).fill(0);
  const std = new Array<number>(dim).fill(1);
  const n = Math.max(samples.length, 1);

  for (const s of samples) {
    for (let i = 0; i < dim; i += 1) {
      mean[i]! += (s.features[i] ?? 0) / n;
    }
  }
  const variance = new Array<number>(dim).fill(0);
  for (const s of samples) {
    for (let i = 0; i < dim; i += 1) {
      const d = (s.features[i] ?? 0) - mean[i]!;
      variance[i]! += (d * d) / n;
    }
  }
  for (let i = 0; i < dim; i += 1) {
    std[i] = Math.max(Math.sqrt(variance[i]!), 1e-4);
  }
  return { mean, std };
}

function standardizeRows(rows: number[][], mean: number[], std: number[]): number[][] {
  return rows.map((row) => row.map((v, i) => (v - (mean[i] ?? 0)) / (std[i] ?? 1)));
}

function augmentSamples(samples: readonly TrainingSample[], copies: number): TrainingSample[] {
  const out: TrainingSample[] = [...samples];
  for (let c = 0; c < copies; c += 1) {
    for (const s of samples) {
      const scaleJitter = 0.98 + Math.random() * 0.04;
      out.push({
        ...s,
        features: s.features.map((v) => v * scaleJitter + (Math.random() - 0.5) * 0.03),
      });
    }
  }
  return out;
}

function computeClassWeights(indices: readonly number[], numClasses: number): Record<number, number> {
  const counts = new Array<number>(numClasses).fill(0);
  for (const idx of indices) {
    if (idx >= 0 && idx < numClasses) counts[idx]! += 1;
  }
  const total = Math.max(indices.length, 1);
  const weights: Record<number, number> = {};
  for (let c = 0; c < numClasses; c += 1) {
    weights[c] = counts[c]! > 0 ? total / (numClasses * counts[c]!) : 1;
  }
  return weights;
}
