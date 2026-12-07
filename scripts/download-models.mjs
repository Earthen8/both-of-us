import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODELS_DIR = path.join(ROOT_DIR, 'public', 'models');

const MODELS = [
  {
    name: 'face_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  },
  {
    name: 'hand_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  },
  {
    name: 'selfie_segmenter.tflite',
    url: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
  },
];

async function fileExistsWithContent(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile() && stat.size > 1024;
  } catch {
    return false;
  }
}

async function downloadModel(model, force) {
  const destPath = path.join(MODELS_DIR, model.name);
  if (!force && (await fileExistsWithContent(destPath))) {
    console.log(`[skip] ${model.name} already exists in public/models/`);
    return;
  }

  console.log(`[download] ${model.name} from ${model.url}`);
  const response = await fetch(model.url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText} while fetching ${model.url}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength < 1024) {
    throw new Error(`Downloaded file ${model.name} is unexpectedly small (${buffer.byteLength} bytes).`);
  }

  await fs.writeFile(destPath, buffer);
  const mb = (buffer.byteLength / (1024 * 1024)).toFixed(2);
  console.log(`[ok] ${model.name} (${mb} MB)`);
}

async function main() {
  const force = process.argv.includes('--force');
  await fs.mkdir(MODELS_DIR, { recursive: true });

  for (const model of MODELS) {
    await downloadModel(model, force);
  }
  console.log('All MediaPipe models are ready in public/models/.');
}

main().catch((err) => {
  console.error('\nFailed to download MediaPipe models:', err.message);
  console.error('Troubleshooting:');
  console.error('  1. Check your internet connection or proxy settings.');
  console.error('  2. Verify the MediaPipe model URLs in scripts/download-models.mjs against official MediaPipe docs.');
  console.error('  3. You can also download the .task/.tflite files manually and place them in public/models/.');
  process.exit(1);
});
