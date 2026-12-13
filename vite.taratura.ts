/**
 * Valori della "Taratura dello strumento" (src/chapters/taratura.ts) che si
 * leggono da file o da programmi esterni, al momento della build: mai scritti
 * a mano. Il sito li importa da `virtual:taratura`.
 *
 * - data: giorno della build (AAAA-MM-GG nell'ora della macchina che la fa: su Vercel UTC; la pagina
 *   la scrive nella sua lingua). È separata dalla data della misura di perf.mjs: la pagina le mostra tutte e due;
 * - test: Vitest, eseguito qui (`vitest run --reporter=json`): il numero di
 *   test passati (quelli saltati, come «nessun null» finché la traduzione
 *   non è finita, non contano) e il fatto che passino tutti (se uno fallisce
 *   la build si ferma);
 * - fotogrammi al secondo, lavoro per fotogramma senza vsync e byte scaricati
 *   alla prima visita: l'ultima misura di scripts/verify/perf.mjs, salvata da
 *   quello script, con data e dispositivo, in scripts/verify/perf-ultima.json
 *   (versionato);
 * - licenze: lette dai file LICENSE in node_modules (GSAP e MediaPipe Tasks
 *   Vision non ne hanno uno: dal campo "license" del loro package.json);
 * - peso della mano: dai file della build (generateBundle, quando il bundle è
 *   finito): modello (hand_landmarker.task) e motore (wasm di MediaPipe con il
 *   suo codice JS), che si scaricano solo con il pulsante. In sviluppo è
 *   quello dell'ultima build in dist/ (se c'è). MB decimali (10⁶ byte);
 * - codice (voce «Il codice»): i pezzi tra i segnaposto «// codice:inizio <id>»
 *   e «// codice:fine <id>» dei file in CODE_PIECES, al massimo 20 righe
 *   ciascuno (se un segnaposto manca o un pezzo è più lungo la build si ferma).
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
const TOKENS = { model: '__TARATURA_PESO_MODELLO__', engine: '__TARATURA_PESO_MOTORE__', hand: '__TARATURA_PESO_MANO__' } as const;

/** Il computer dell'ultima misura di perf.mjs: la frase la compone la pagina, nella sua lingua (taratura.device). */
export interface PerfDevice {
  gpu: string;
  chrome: string;
  w: number;
  h: number;
  /** DPR del canvas (il sito si ferma a 1,5). */
  dpr: number;
  /** CPU rallentata (1 = no). */
  cpu: number;
}

/**
 * Dispositivo di una misura: i dati salvati da perf.mjs (dispositivoDati) o, per una misura
 * salvata prima, la frase italiana di allora riletta; se non si riconosce, null.
 */
export function perfDevice(perf: { dispositivo?: string; dispositivoDati?: PerfDevice }): PerfDevice | null {
  if (perf.dispositivoDati) return perf.dispositivoDati;
  const m = /^(.*), Chrome (\d+), finestra (\d+)×(\d+), DPR del canvas ([\d,.]+)(?:, CPU ×(\d+))?$/.exec(perf.dispositivo ?? '');
  if (!m) return null;
  return { gpu: m[1]!, chrome: m[2]!, w: +m[3]!, h: +m[4]!, dpr: +m[5]!.replace(',', '.'), cpu: m[6] ? +m[6] : 1 };
}

export interface TaraturaData {
  /** Giorno della build, AAAA-MM-GG (ora locale): la pagina lo scrive nella sua lingua. */
  date: string;
  /** Test di Vitest (tutti passati), o null se non si sono potuti contare. */
  tests: number | null;
  /**
   * Ultima misura di perf.mjs (data e dispositivo): fotogrammi al secondo
   * durante lo scroll, ms di lavoro per fotogramma senza vsync (mediana) e
   * byte scaricati alla prima visita (compressi, solo i file caricati).
   */
  perf: { date: string; device: PerfDevice | null; fps: number; workMs: number; firstVisitBytes: number } | null;
  /** MB con il punto decimale ("23.0"; la pagina li scrive nella sua lingua): riconoscimento della mano = modello + motore. */
  weight: { hand: string; model: string; engine: string } | null;
  /** Licenze lette dai file. */
  licenses: Record<'three' | 'gsap' | 'lenis' | 'mediapipe' | 'inter' | 'plexMono' | 'noto', string>;
  /** Pezzi di codice della voce «Il codice», nell'ordine di CODE_PIECES. */
  code: CodePiece[];
}

/** Pezzi di codice mostrati nella Taratura (voce «Il codice»), in quest'ordine. */
export const CODE_PIECES = [
  { id: 'tempo-ritardato', file: 'src/physics/retarded.ts' },
  { id: 'contatto', file: 'src/physics/contact.ts' },
  { id: 'apertura', file: 'src/hand/gesture.ts' },
  { id: 'luce', file: 'src/scene/shaders.ts' },
] as const;

/** Righe al massimo per pezzo. */
export const CODE_MAX_LINES = 20;

export interface CodePiece {
  id: string;
  /** Percorso dalla radice del repository. */
  file: string;
  /** Prima e ultima riga del pezzo nel file (da 1), per il link a GitHub. */
  from: number;
  to: number;
  /** Righe, senza il rientro comune e senza spazi in fondo. */
  lines: string[];
}

/**
 * Il pezzo `id` di un file: le righe tra «// codice:inizio <id>» e «// codice:fine <id>»
 * (escluse), senza il rientro comune. Errore se un segnaposto manca o è doppio, se
 * il pezzo è vuoto o se supera CODE_MAX_LINES righe.
 */
export function extractPiece(text: string, id: string, file: string): CodePiece {
  const all = text.split(/\r?\n/);
  const at = (kind: string) => all.flatMap((l, i) => (l.trim() === `// codice:${kind} ${id}` || l.trim().startsWith(`// codice:${kind} ${id} `) ? [i] : []));
  const starts = at('inizio');
  const ends = at('fine');
  if (starts.length !== 1 || ends.length !== 1 || ends[0]! < starts[0]!) {
    throw new Error(`[taratura] ${file}: serve un segnaposto «// codice:inizio ${id}» e uno «// codice:fine ${id}» (trovati ${starts.length} e ${ends.length})`);
  }
  const [a, b] = [starts[0]!, ends[0]!];
  const body = all.slice(a + 1, b).map((l) => l.trimEnd());
  if (!body.some((l) => l)) throw new Error(`[taratura] ${file}: il pezzo «${id}» è vuoto`);
  if (body.length > CODE_MAX_LINES) throw new Error(`[taratura] ${file}: il pezzo «${id}» ha ${body.length} righe (al massimo ${CODE_MAX_LINES})`);
  const indent = Math.min(...body.filter((l) => l).map((l) => l.length - l.trimStart().length));
  return { id, file, from: a + 2, to: b, lines: body.map((l) => l.slice(indent)) };
}

/** Tutti i pezzi di CODE_PIECES, letti dai file. */
export const readCode = (root: string): CodePiece[] =>
  CODE_PIECES.map(({ id, file }) => extractPiece(readFileSync(join(root, file), 'utf8'), id, file));

/**
 * Nome della licenza dal testo del file (o dal campo "license"): se non si riconosce, la build si ferma.
 * Le sigle (MIT, Apache 2.0, SIL OFL 1.1) valgono in ogni lingua; la licenza di GSAP ha un nome da
 * tradurre: qui la sigla NO_CHARGE, il nome lo mette la pagina (taratura.licenseNoCharge in i18n).
 */
export const NO_CHARGE = 'no-charge';
export function licenseName(text: string, where: string): string {
  if (/SIL OPEN FONT LICENSE/i.test(text) && /Version 1\.1/i.test(text)) return 'SIL OFL 1.1';
  if (/Apache License[\s\S]*Version 2\.0/i.test(text) || /^Apache-2\.0$/.test(text.trim())) return 'Apache 2.0';
  if (/MIT License/i.test(text) && /Permission is hereby granted, free of charge/i.test(text)) return 'MIT';
  if (/^MIT$/.test(text.trim())) return 'MIT';
  if (/standard 'no charge' license/i.test(text)) return NO_CHARGE;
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

/** MB decimali (10⁶ byte), una cifra decimale, con il punto: il separatore della lingua lo mette la pagina. */
export const mb = (bytes: number) => (bytes / 1e6).toFixed(1);

/**
 * Peso del riconoscimento della mano da una lista di file della build
 * (percorsi relativi alla cartella della build): modello = hand_landmarker.task;
 * motore = wasm di MediaPipe, il suo codice JS e il pezzo vision_bundle.
 */
export function weighHand(files: { path: string; size: number }[]): { model: number; engine: number } {
  let model = 0;
  let engine = 0;
  for (const f of files) {
    if (/(^|\/)mediapipe\/.*\.task$/.test(f.path)) model += f.size;
    else if (/(^|\/)mediapipe\/.*\.(wasm|js)$/.test(f.path) || /vision_bundle[^/]*\.js$/.test(f.path)) engine += f.size;
  }
  return { model, engine };
}

/**
 * Le tre cifre del testo: modello e motore arrotondati, e il totale come loro
 * somma, così «23,0 (modello 7,8, motore 15,2)» torna sempre a chi la rifà.
 * Con il punto decimale ("23.0"): il separatore della lingua lo mette la pagina.
 */
export function handWeight(w: { model: number; engine: number }): { hand: string; model: string; engine: string } {
  const r = (b: number) => Math.round(b / 1e5);
  return { hand: mb((r(w.model) + r(w.engine)) * 1e5), model: mb(w.model), engine: mb(w.engine) };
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
  return r.numPassedTests as number;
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
      if (build) weight = { ...TOKENS };
      else {
        const files = walk(join(root, 'dist'));
        if (files.length) weight = handWeight(weighHand(files));
      }
      const data: TaraturaData = {
        date: new Date().toLocaleDateString('sv'), // AAAA-MM-GG, ora locale
        tests: await countTests(root),
        // Una misura di una versione vecchia di perf.mjs (senza fps, lavoro o prima visita) non vale: «—».
        perf: perf?.scroll?.fps && perf.lavoro?.p50 && perf.primaVisita?.byte
          ? { date: perf.data, device: perfDevice(perf), fps: perf.scroll.fps, workMs: perf.lavoro.p50, firstVisitBytes: perf.primaVisita.byte }
          : null,
        weight,
        licenses: {
          three: readLicense(root, 'three'),
          gsap: readLicense(root, 'gsap'),
          lenis: readLicense(root, 'lenis'),
          mediapipe: readLicense(root, '@mediapipe/tasks-vision'),
          inter: readLicense(root, '@fontsource-variable/inter'),
          plexMono: readLicense(root, '@fontsource/ibm-plex-mono'),
          // Noto Sans Mono e Noto Sans Math: solo alcuni segni (src/fonts, scripts/fonts/make-subsets.py).
          noto: licenseName(readFileSync(join(root, 'src/fonts/LICENSE-Noto.txt'), 'utf8'), 'src/fonts/LICENSE-Noto.txt'),
        },
        code: readCode(root),
      };
      for (const { file } of CODE_PIECES) this.addWatchFile(join(root, file));
      return `export default ${JSON.stringify(data)};`;
    },
    generateBundle(_, bundle) {
      // Peso dai file della build: il bundle finito più la cartella public (copiata così com'è).
      const files = Object.values(bundle).map((f) => ({
        path: f.fileName,
        size: f.type === 'chunk' ? Buffer.byteLength(f.code) : typeof f.source === 'string' ? Buffer.byteLength(f.source) : f.source.byteLength,
      }));
      files.push(...walk(publicDir));
      const w = handWeight(weighHand(files));
      for (const f of Object.values(bundle)) {
        if (f.type !== 'chunk' || !f.code.includes(TOKENS.hand)) continue;
        for (const k of Object.keys(TOKENS) as (keyof typeof TOKENS)[]) f.code = f.code.replace(TOKENS[k], w[k]);
      }
      this.info(`taratura: mano ${w.hand} MB (modello ${w.model}, motore ${w.engine})`);
    },
  };
}
