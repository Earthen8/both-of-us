import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_WASM_DIR = path.join(ROOT_DIR, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const TARGET_WASM_DIR = path.join(ROOT_DIR, 'public', 'wasm');

async function main() {
  try {
    await fs.access(SOURCE_WASM_DIR);
  } catch {
    throw new Error(
      `Missing ${SOURCE_WASM_DIR}. Run "npm install" first so @mediapipe/tasks-vision is installed.`,
    );
  }

  await fs.mkdir(TARGET_WASM_DIR, { recursive: true });
  const entries = await fs.readdir(SOURCE_WASM_DIR, { withFileTypes: true });
  let copiedCount = 0;

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const src = path.join(SOURCE_WASM_DIR, entry.name);
    const dest = path.join(TARGET_WASM_DIR, entry.name);
    await fs.copyFile(src, dest);
    copiedCount += 1;
  }

  if (copiedCount === 0) {
    throw new Error(`No files found inside ${SOURCE_WASM_DIR}.`);
  }

  console.log(`[ok] Copied ${copiedCount} MediaPipe WASM runtime files to public/wasm/.`);
}

main().catch((err) => {
  console.error('\nFailed to copy MediaPipe WASM files:', err.message);
  process.exit(1);
});
