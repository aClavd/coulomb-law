// Copia i file wasm di MediaPipe Tasks Vision da node_modules in public/,
// così il sito li serve in locale (nessun CDN). Parte prima di dev e build.
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const to = join(root, 'public/mediapipe/wasm');
if (!existsSync(from)) {
  console.error('copy-mediapipe: manca node_modules/@mediapipe/tasks-vision (npm install).');
  process.exit(1);
}
mkdirSync(to, { recursive: true });
// Solo la variante usata (vision_wasm_internal), non quella "module".
const files = readdirSync(from).filter((f) => f.startsWith('vision_wasm_internal.'));
for (const f of files) cpSync(join(from, f), join(to, f));
console.log(`copy-mediapipe: ${files.join(', ')} → public/mediapipe/wasm/`);
