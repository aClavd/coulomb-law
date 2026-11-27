// Libreria comune delle verifiche nel browser (Chrome headless pilotato via CDP).
// Uso: node scripts/verify/<script>.mjs <cartella per output e profili> <larghezza> <altezza> [porta CDP] …
// Ogni script apre il suo Chrome su una porta propria e lo chiude alla fine.
// Se uno script si blocca, quasi sempre c'è un Chrome di prova rimasto aperto
// sulla stessa porta: chiudilo (pkill -f chrome-cdp-<porta>) e riprova.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Server di sviluppo (npm run dev -- --port 5179) e anteprima della build (npm run preview -- --port 4179). */
export const URL_DEV = process.env.COULOMB_URL ?? 'http://localhost:5179/';
export const URL_PREVIEW = process.env.COULOMB_PREVIEW_URL ?? 'http://localhost:4179/';
/** Cartella per schermate e profili di Chrome (fuori dal repository). */
export const OUT = process.env.VERIFY_OUT ?? join(tmpdir(), 'coulomb-verify');
mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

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
  const chrome = spawn(CHROME, ['--headless=new', ...(globalThis.EXTRA_FLAGS ?? []), ...gl, `--user-data-dir=${OUT}/chrome-cdp-${port}`, `--remote-debugging-port=${port}`, `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let targets;
  for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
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
  return { send, ev, shot, sleep, logs, waitFor, ready, enter, on, close: () => { ws.close(); chrome.kill(); } };
}
