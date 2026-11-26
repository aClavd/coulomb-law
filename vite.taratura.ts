/**
 * Valori della "Taratura dello strumento" (src/chapters/taratura.ts) che si
 * leggono da file o da programmi esterni, al momento della build: mai scritti
 * a mano. Il sito li importa da `virtual:taratura`.
 *
 * - data: giorno della build;
 * - test: Vitest, eseguito qui (`vitest run --reporter=json`): il numero di
 *   test e il fatto che passino tutti (se uno fallisce la build si ferma);
 * - tempo per fotogramma: l'ultima misura di scripts/verify/perf.mjs, salvata
 *   da quello script in scripts/verify/perf-ultima.json (versionato);
 * - licenze: lette dai file LICENSE in node_modules (GSAP e MediaPipe Tasks
 *   Vision non ne hanno uno: dal campo "license" del loro package.json);
 * - peso: dai file della build (generateBundle, quando il bundle è finito):
 *   pagina = tutto ciò che si scarica senza webcam, contando i font solo in
 *   woff2 (i .woff sono la riserva per browser vecchi); mano = modello, wasm
 *   e codice di MediaPipe, che si scaricano solo con il pulsante. In sviluppo
 *   il peso è quello dell'ultima build in dist/ (se c'è).
 */
import type { Plugin } from 'vite';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';

const ID = 'virtual:taratura';
const RESOLVED = '\0' + ID;
/** Segnaposto nel codice, sostituiti in generateBundle con il peso vero (MB). */
const PAGE_TOKEN = '__TARATURA_PESO_PAGINA__';
const HAND_TOKEN = '__TARATURA_PESO_MANO__';

export interface TaraturaData {
  /** Giorno della build, in italiano ("26 novembre 2026"). */
  date: string;
  /** Test di Vitest (tutti passati), o null se non si sono potuti contare. */
  tests: number | null;
  /** Ultima misura di perf.mjs: mediana dei ms per fotogramma, dispositivo, data. */
  perf: { date: string; device: string; medianMs: number } | null;
  /** MB (stringhe in formato italiano): pagina senza webcam e parte della mano. */
  weight: { page: string; hand: string } | null;
  /** Licenze lette dai file. */
  licenses: Record<'three' | 'gsap' | 'lenis' | 'mediapipe' | 'newsreader' | 'plexMono', string>;
}

/** Nome della licenza dal testo del file (o dal campo "license"): se non si riconosce, la build si ferma. */
export function licenseName(text: string, where: string): string {
  if (/SIL OPEN FONT LICENSE/i.test(text) && /Version 1\.1/i.test(text)) return 'SIL OFL 1.1';
  if (/Apache License[\s\S]*Version 2\.0/i.test(text) || /^Apache-2\.0$/.test(text.trim())) return 'Apache 2.0';
  if (/MIT License/i.test(text) && /Permission is hereby granted, free of charge/i.test(text)) return 'MIT';
  if (/^MIT$/.test(text.trim())) return 'MIT';
  if (/standard 'no charge' license/i.test(text)) return 'licenza Standard “no charge”';
  throw new Error(`[taratura] licenza non riconosciuta in ${where}`);
}

function readLicense(root: string, pkg: string): string {
  const dir = join(root, 'node_modules', pkg);
  const file = readdirSync(dir).find((f) => /^LICEN[CS]E(\.(md|txt))?$/i.test(f));
  if (file) return licenseName(readFileSync(join(dir, file), 'utf8'), `${pkg}/${file}`);
  const field = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).license;
  if (typeof field !== 'string') throw new Error(`[taratura] ${pkg}: niente LICENSE né campo "license"`);
  return licenseName(field, `${pkg}/package.json`);
}

const mb = (bytes: number) => (bytes / 1e6).toFixed(1).replace('.', ',');

/** File che si scaricano solo con la webcam (capitolo 05). */
const isHand = (path: string) => /(^|\/)mediapipe\//.test(path) || /vision_bundle/.test(path);

/** Peso di pagina e mano da una lista di file della build (percorsi relativi alla cartella della build). */
export function weighFiles(files: { path: string; size: number }[]): { page: number; hand: number } {
  let page = 0;
  let hand = 0;
  for (const f of files) {
    if (/\.(map)$/.test(f.path) || /(^|\/)(LICENSE|README\.md)$/.test(f.path)) continue;
    if (isHand(f.path)) {
      if (/\.(task|wasm|js)$/.test(f.path)) hand += f.size;
    } else if (!/\.woff$/.test(f.path)) page += f.size;
  }
  return { page, hand };
}

function walk(dir: string, base = dir): { path: string; size: number }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    const st = statSync(p);
    return st.isDirectory() ? walk(p, base) : [{ path: relative(base, p).split('\\').join('/'), size: st.size }];
  });
}

async function countTests(root: string): Promise<number | null> {
  if (process.env.VITEST) return null; // dentro Vitest stesso: niente ricorsione
  const out = join(mkdtempSync(join(tmpdir(), 'taratura-')), 'vitest.json');
  try {
    await promisify(execFile)('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${out}`], { cwd: root });
  } catch {
    /* esce con codice ≠ 0 se un test fallisce: si legge comunque il resoconto */
  }
  if (!existsSync(out)) return null;
  const r = JSON.parse(readFileSync(out, 'utf8'));
  if (!r.success) throw new Error(`[taratura] test non tutti verdi (${r.numFailedTests} falliti): build fermata`);
  return r.numTotalTests as number;
}

export function taratura(): Plugin {
  let root = process.cwd();
  let publicDir = '';
  let build = false;
  return {
    name: 'coulomb-taratura',
    enforce: 'post',
    configResolved(c) {
      root = c.root;
      publicDir = c.publicDir;
      build = c.command === 'build';
    },
    resolveId(id) {
      return id === ID ? RESOLVED : undefined;
    },
    async load(id) {
      if (id !== RESOLVED) return;
      const perfFile = join(root, 'scripts/verify/perf-ultima.json');
      const perf = existsSync(perfFile) ? JSON.parse(readFileSync(perfFile, 'utf8')) : null;
      let weight: TaraturaData['weight'] = null;
      if (build) weight = { page: PAGE_TOKEN, hand: HAND_TOKEN };
      else {
        const files = walk(join(root, 'dist'));
        if (files.length) {
          const w = weighFiles(files);
          weight = { page: mb(w.page), hand: mb(w.hand) };
        }
      }
      const data: TaraturaData = {
        date: new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }),
        tests: await countTests(root),
        perf: perf && { date: perf.data, device: perf.dispositivo, medianMs: perf.scroll.p50 },
        weight,
        licenses: {
          three: readLicense(root, 'three'),
          gsap: readLicense(root, 'gsap'),
          lenis: readLicense(root, 'lenis'),
          mediapipe: readLicense(root, '@mediapipe/tasks-vision'),
          newsreader: readLicense(root, '@fontsource-variable/newsreader'),
          plexMono: readLicense(root, '@fontsource/ibm-plex-mono'),
        },
      };
      return `export default ${JSON.stringify(data)};`;
    },
    generateBundle(_, bundle) {
      // Peso dai file della build: il bundle finito più la cartella public (copiata così com'è).
      const files = Object.values(bundle).map((f) => ({
        path: f.fileName,
        size: f.type === 'chunk' ? Buffer.byteLength(f.code) : typeof f.source === 'string' ? Buffer.byteLength(f.source) : f.source.byteLength,
      }));
      files.push(...walk(publicDir));
      const w = weighFiles(files);
      for (const f of Object.values(bundle)) {
        if (f.type === 'chunk' && f.code.includes(PAGE_TOKEN)) f.code = f.code.replace(PAGE_TOKEN, mb(w.page)).replace(HAND_TOKEN, mb(w.hand));
      }
      this.info(`taratura: pagina ${mb(w.page)} MB, mano ${mb(w.hand)} MB`);
    },
  };
}
