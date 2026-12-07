import type { ClassifierMetrics } from '../types';

export function computeClassifierMetrics(
  yTrue: readonly number[],
  yPred: readonly number[],
  labels: readonly string[],
  sampleCount: number,
): ClassifierMetrics {
  const k = labels.length;
  const matrix: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  let correct = 0;

  for (let i = 0; i < yTrue.length; i += 1) {
    const t = yTrue[i] ?? 0;
    const p = yPred[i] ?? 0;
    if (t >= 0 && t < k && p >= 0 && p < k) {
      matrix[t]![p]! += 1;
      if (t === p) correct += 1;
    }
  }

  const perClass = labels.map((label, c) => {
    const tp = matrix[c]?.[c] ?? 0;
    const rowSum = matrix[c]?.reduce((a, b) => a + b, 0) ?? 0;
    let colSum = 0;
    for (let r = 0; r < k; r += 1) {
      colSum += matrix[r]?.[c] ?? 0;
    }
    return {
      label,
      support: rowSum,
      precision: colSum > 0 ? tp / colSum : 0,
      recall: rowSum > 0 ? tp / rowSum : 0,
    };
  });

  return {
    accuracy: yTrue.length > 0 ? correct / yTrue.length : 0,
    labels: [...labels],
    confusionMatrix: matrix,
    perClass,
    trainedAt: Date.now(),
    sampleCount,
  };
}
