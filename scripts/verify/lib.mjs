// Libreria comune delle verifiche nel browser (Chrome headless pilotato via CDP).
// Uso: node scripts/verify/<script>.mjs <cartella per output e profili> <larghezza> <altezza> [porta CDP] …
// Ogni script apre il suo Chrome su una porta propria e lo chiude alla fine, anche se lo script
// fallisce, viene interrotto (Ctrl+C) o ucciso (vedi README, «Il Chrome delle verifiche»).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

/** Server di sviluppo (npm run dev -- --port 5179) e anteprima della build (npm run preview -- --port 4179). */
export const URL_DEV = process.env.COULOMB_URL ?? 'http://localhost:5179/';
export const URL_PREVIEW = process.env.COULOMB_PREVIEW_URL ?? 'http://localhost:4179/';
/**
 * Lingua delle verifiche: ?lang=en in COULOMB_URL (es. http://localhost:5189/?lang=en) le fa in
 * inglese. T = i testi del sito in quella lingua, letti da src/i18n (dove l'inglese è null,
 * l'italiano): gli script cercano blocchi e messaggi con T.ch01.h3More, T.lab.msgFast…, mai con
 * frasi scritte a mano. Node ≥ 22.18 legge i .ts da solo (solo tipi da togliere).
 */
export const LANG = new URL(URL_DEV).searchParams.get('lang') === 'en' ? 'en' : 'it';
const mergeTexts = (base, over) =>
  Object.fromEntries(Object.entries(base).map(([k, v]) => [k, typeof v === 'string' ? (typeof over?.[k] === 'string' ? over[k] : v) : mergeTexts(v, over?.[k])]));
const { it: TEXT_IT } = await import('../../src/i18n/it.ts');
export const T = LANG === 'en' ? mergeTexts(TEXT_IT, (await import('../../src/i18n/en.ts')).en) : TEXT_IT;
/** Inizio fisso di un testo con segnaposto (fino al primo {nome}), per startsWith. */
export const head = (s) => s.split('{')[0];
/** Telefono: touch emulato (vedi open()). */
export const TOUCH = process.env.COULOMB_TOUCH === '1';
/** Cartella per schermate e profili di Chrome (fuori dal repository). */
export const OUT = process.env.VERIFY_OUT ?? join(tmpdir(), 'coulomb-verify');
mkdirSync(OUT, { recursive: true });

/**
 * Quale Chrome. Anche headless, il Chrome di /Applications si registra presso macOS come
 * com.google.Chrome: finché gira, un clic sull'icona di Chrome riattiva lui (senza finestre)
 * invece di aprire il Chrome di chi lavora. Chrome for Testing (com.google.chrome.for.testing)
 * è un'altra app: si usa quello, il più recente tra quelli scaricati da Playwright o Puppeteer.
 * CHROME_PATH sceglie un altro eseguibile; se non c'è nessun Chrome for Testing lo script si
 * ferma subito, con il comando per reinstallarlo.
 */
const CFT_APP = 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const CFT_ROOTS = [
  [join(homedir(), 'Library/Caches/ms-playwright'), (d) => /^chromium-\d+$/.test(d), (d) => ['chrome-mac-arm64', 'chrome-mac', 'chrome-mac-x64'].map((p) => join(d, p, CFT_APP))],
  [join(homedir(), '.cache/puppeteer/chrome'), (d) => /^mac/.test(d), (d) => ['chrome-mac-arm64', 'chrome-mac-x64'].map((p) => join(d, p, CFT_APP))],
];
const num = (d) => d.match(/\d+/g)?.map(Number) ?? [];
const newer = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0); return 0; };
const findCft = () => {
  for (const [root, ok, paths] of CFT_ROOTS) {
    if (!existsSync(root)) continue;
    for (const d of readdirSync(root).filter(ok).sort(newer)) for (const p of paths(join(root, d))) if (existsSync(p)) return p;
  }
  return null;
};
const CHROME = process.env.CHROME_PATH ?? findCft();
if (!CHROME || !existsSync(CHROME)) {
  // Niente ripiego sul Chrome di /Applications: prenderebbe il posto del tuo Chrome nel Dock.
  console.error(`[verifiche] ${CHROME ? `CHROME_PATH non esiste: ${CHROME}` : 'Chrome for Testing non trovato (cache di Playwright svuotata?).'}
Gli script usano Chrome for Testing, un'app separata dal tuo Chrome. Per reinstallarlo (circa 150 MB):
  npx playwright install chromium
oppure
  npx @puppeteer/browsers install chrome@stable --path ~/.cache/puppeteer
Poi rilancia lo script. (CHROME_PATH=<eseguibile> per usarne un altro: vedi scripts/verify/README.md.)`);
  process.exit(2);
}

/**
 * Chrome aperti da questo processo: si chiudono all'uscita, in qualunque modo avvenga.
 * - fine normale, process.exit(), errore non gestito: evento 'exit';
 * - Ctrl+C, kill, terminale chiuso: SIGINT, SIGTERM, SIGHUP (poi uscita con 128 + segnale);
 * - Node ucciso con SIGKILL o crash: un guardiano (sh staccato) aspetta che il processo
 *   di Node sparisca e chiude il suo Chrome.
 */
const browsers = new Set();
const killAll = () => { for (const c of browsers) { try { c.kill('SIGTERM'); } catch {} } browsers.clear(); };
process.on('exit', killAll);
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
  process.on(sig, () => { console.error(`\n[verifiche] ${sig}: chiudo i Chrome di prova`); killAll(); process.exit(code); });
}

/**
 * Flag perché un Chrome di prova non chieda mai niente a macOS:
 * - portachiavi: --use-mock-keychain e --password-store=basic (niente «Safe Storage» nel portachiavi);
 * - connessioni in entrata: debug remoto solo su 127.0.0.1; niente ricerca di dispositivi Cast/DIAL
 *   (Media Router, che apre porte UDP) né connessioni di fondo; niente primo avvio né browser predefinito.
 */
const QUIET = [
  '--use-mock-keychain', '--password-store=basic',
  '--remote-debugging-address=127.0.0.1',
  '--disable-features=MediaRouter,DialMediaRouteProvider', '--disable-background-networking',
  '--no-first-run', '--no-default-browser-check',
];

/**
 * Apre un Chrome headless. Opzioni globali, da impostare prima di chiamare open():
 * - globalThis.EXTRA_FLAGS: flag in più (es. webcam finta: '--use-fake-device-for-media-stream');
 * - globalThis.USE_GPU = true: GPU vera invece di swiftshader (misure di prestazioni).
 */
/**
 * Il profilo di Chrome sta sempre in OUT (cartella temporanea), anche se `S` (schermate) è dentro il
 * progetto: lì Vite vedrebbe i file HTML del profilo e ricaricherebbe la pagina a metà verifica.
 */
export async function open(S, w, h, port = 9334) {
  const gl = globalThis.USE_GPU ? [] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'];
  const profile = `${OUT}/chrome-cdp-${port}`;
  // Un Chrome rimasto aperto sullo stesso profilo (script ucciso prima del guardiano) terrebbe la
  // porta: lo script si collegherebbe a lui e resterebbe fermo. Si chiude prima di partire.
  spawnSync('pkill', ['-f', '--', `--user-data-dir=${profile}`]);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 20 && spawnSync('pgrep', ['-f', '--', `--user-data-dir=${profile}`]).status === 0; i++) await sleep(150);
  // Sempre headless, anche con la GPU vera (USE_GPU): nessuna finestra, nessuna icona nel Dock.
  // QUIET: niente richieste di macOS (portachiavi, connessioni in entrata).
  const chrome = spawn(CHROME, ['--headless=new', ...QUIET, ...(globalThis.EXTRA_FLAGS ?? []), ...gl, `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
  browsers.add(chrome);
  chrome.on('exit', () => browsers.delete(chrome));
  // Guardiano: chiude questo Chrome (il suo PID, non il profilo: lo script dopo può riusare la porta).
  spawn('/bin/sh', ['-c', `while kill -0 ${process.pid} 2>/dev/null; do sleep 1; done; kill ${chrome.pid} 2>/dev/null`], { detached: true, stdio: 'ignore' }).unref();
  let targets;
  for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
  if (!targets) throw new Error(`Chrome non risponde sulla porta ${port} (${CHROME})`);
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); const logs = []; const listeners = [];
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method) for (const [name, cb] of listeners) if (name === m.method) cb(m.params);
    if (m.method === 'Inspector.targetCrashed') logs.push('CRASH del renderer');
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push(m.params.type + ' ' + m.params.args.map((a) => a.value ?? a.description).join(' ')); });
  // Una chiamata senza risposta (pagina ricaricata o bloccata) non blocca lo script per sempre: dopo 60 s errore.
  const send = (method, params = {}) => new Promise((r, reject) => {
    const i = ++id;
    const timer = setTimeout(() => { pending.delete(i); reject(new Error(`CDP ${method}: nessuna risposta in 60 s`)); }, 60000);
    pending.set(i, (m) => { clearTimeout(timer); r(m); });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };
  const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${S}/${name}.png`, Buffer.from(r.result.data, 'base64')); };
  await send('Runtime.enable'); await send('Page.enable'); await send('Inspector.enable');
  // COULOMB_TOUCH=1: schermo touch come un telefono ((hover: none), (pointer: coarse)): niente Lenis,
  // niente cursore «carica di prova». Gli script continuano a scorrere con la rotella e il mouse di CDP.
  if (TOUCH) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  /** Aspetta che `expr` (JavaScript nella pagina) sia vero; false dopo `timeout` ms. */
  const waitFor = async (expr, timeout = 20000, step = 100) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if ((await ev(`(()=>{ try { return !!(${expr}) } catch { return false } })()`)) === true) return true;
      await sleep(step);
    }
    return false;
  };
  /**
   * Pagina pronta: c'è il pulsante Entra dell'intro e, con il server di sviluppo
   * (`dev`), gli agganci della scena. Niente attese a tempo: se il server sta
   * ancora ricompilando le dipendenze (e ricarica la pagina) si aspetta.
   */
  const ready = async ({ dev = true, timeout = 40000 } = {}) => {
    const ok = await waitFor(`document.querySelector('[data-intro=enter]') && document.querySelector('canvas')${dev ? " && typeof __sceneBlocks === 'function'" : ''}`, timeout);
    if (!ok) throw new Error('pagina non pronta: server di sviluppo acceso? (npm run dev -- --port 5179)');
    await sleep(300);
  };
  /** Entra: clic sul pulsante e attesa della fine dell'intro (elemento rimosso, particelle raccolte nella carica). */
  const enter = async (timeout = 15000) => {
    await ev(`document.querySelector('[data-intro=enter]').click()`);
    const ok = await waitFor(`!document.querySelector('.intro') && (typeof __sceneGather !== 'function' || __sceneGather() > 0.999)`, timeout);
    if (!ok) throw new Error("intro non finita dopo il clic su Entra");
    await sleep(300);
  };
  /** Eventi CDP (per esempio 'Network.loadingFinished'): cb(params) a ogni evento. */
  const on = (method, cb) => listeners.push([method, cb]);
  return { send, ev, shot, sleep, logs, waitFor, ready, enter, on, close: () => { ws.close(); chrome.kill(); browsers.delete(chrome); } };
}
