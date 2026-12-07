import type { AppConfig, PoseConfig } from '../types';
import { DEFAULT_CONFIG } from './config.default';

type PartialRecord = Record<string, unknown>;

function isPlainObject(value: unknown): value is PartialRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function mergeConfig(base: AppConfig, override: unknown): AppConfig {
  if (!isPlainObject(override)) {
    return structuredClone(base);
  }

  const merged = deepMerge(base as unknown as PartialRecord, override) as unknown as AppConfig;
  if (!Array.isArray(merged.poses) || merged.poses.length !== 4) {
    merged.poses = structuredClone(base.poses);
  } else {
    merged.poses = merged.poses.map((pose, index) => ({
      ...base.poses[index],
      ...pose,
    })) as [PoseConfig, PoseConfig, PoseConfig, PoseConfig];
  }
  return merged;
}

function deepMerge(target: PartialRecord, source: PartialRecord): PartialRecord {
  const result: PartialRecord = { ...target };
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue;
    const baseValue = result[key];
    if (isPlainObject(baseValue) && isPlainObject(value)) {
      result[key] = deepMerge(baseValue, value);
    } else if (Array.isArray(value)) {
      result[key] = structuredClone(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

const localModules = import.meta.glob('./config.local.ts', { eager: true }) as Record<
  string,
  { LOCAL_CONFIG?: unknown; default?: unknown }
>;

export function loadAppConfig(): AppConfig {
  const mod = localModules['./config.local.ts'];
  const localOverride = mod?.LOCAL_CONFIG ?? mod?.default ?? undefined;
  return mergeConfig(DEFAULT_CONFIG, localOverride);
}
