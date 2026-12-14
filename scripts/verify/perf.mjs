globalThis.USE_GPU = true; // misure con la GPU vera
// Uso: node perf.mjs <w> <h> <dpr> <cpu ×> <porta> [salva]. Con "salva", in perf-ultima.json (versionato, letto
// dalla Taratura in vite.taratura.ts), con data e dispositivo:
// - scroll: durata dei fotogrammi con vsync durante lo scroll di tutta la pagina (fps = 1000 / mediana);
// - lavoro: lo stesso scroll in un secondo Chrome senza vsync né limite di fotogrammi
//   (--disable-gpu-vsync --disable-frame-rate-limit): un fotogramma parte appena è finito il precedente,
//   quindi la mediana è il lavoro per fotogramma (JavaScript, composizione e GPU);
// - primaVisita: byte scaricati davvero alla prima visita (cache spenta: caricamento, Entra, scroll di tutta la
//   pagina; compressi come li serve il sito; solo i file che il browser carica, font compresi).
// Indirizzo: COULOMB_URL se c'è (il sito pubblico), altrimenti l'anteprima (COULOMB_PREVIEW_URL, predefinita la 4179).
// La misura della Taratura ("salva") si fa sul sito vero: con un indirizzo locale lo script si ferma.
import { writeFileSync } from 'node:fs';
import { open, OUT, URL_DEV, URL_PREVIEW } from './lib.mjs';
const [W, H, DPR, THR, PORT] = [+process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5], +process.argv[6]];
const SAVE = process.argv.includes('salva');
const TARGET = process.env.COULOMB_URL ? URL_DEV : URL_PREVIEW;
const HOST = new URL(TARGET).hostname;
if (SAVE && (HOST === 'localhost' || HOST === '127.0.0.1')) {
  console.error(`perf.mjs salva: la misura della Taratura si fa sul sito pubblico, non su ${TARGET}.\nEsempio: COULOMB_URL=https://coulomb-law-nu.vercel.app/ node scripts/verify/perf.mjs 1440 900 2 1 9901 salva`);
  process.exit(1);
}
console.log(`indirizzo: ${TARGET}`);
const b = await open(OUT, Math.max(W, 500), H + 100, PORT);
const mobile = W < 760;
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile });
if (THR > 1) await b.send('Emulation.setCPUThrottlingRate', { rate: THR });
// Prima visita: cache spenta, ogni risposta contata con i byte trasferiti (compressi).
const net = new Map();
b.on('Network.responseReceived', (p) => net.set(p.requestId, { url: p.response.url, type: p.type, bytes: 0, enc: Object.entries(p.response.headers).find(([k]) => k.toLowerCase() === 'content-encoding')?.[1] ?? null }));
b.on('Network.loadingFinished', (p) => { const r = net.get(p.requestId); if (r) r.bytes = p.encodedDataLength; });
await b.send('Network.enable');
await b.send('Network.setCacheDisabled', { cacheDisabled: true });
await b.send('Page.navigate', { url: TARGET });
await b.ready({ dev: false });
const load = JSON.parse(await b.ev(`JSON.stringify((()=>{const n=performance.getEntriesByType('navigation')[0]; const p=Object.fromEntries(performance.getEntriesByType('paint').map(e=>[e.name,Math.round(e.startTime)])); const r=performance.getEntriesByType('resource'); return {dcl:Math.round(n.domContentLoadedEventEnd), load:Math.round(n.loadEventEnd), fcp:p['first-contentful-paint'], kb:Math.round(r.reduce((a,e)=>a+(e.transferSize||e.encodedBodySize||0),0)/1024), n:r.length, mp:r.filter(e=>/mediapipe|vision/.test(e.name)).length}})())`));
console.log(`\n=== ${W}×${H} DPR ${DPR}${THR > 1 ? ` CPU ×${THR}` : ''} ===`);
console.log(`caricamento: FCP ${load.fcp} ms · DOMContentLoaded ${load.dcl} ms · load ${load.load} ms · ${load.n} file, ${load.kb} kB trasferiti · file MediaPipe: ${load.mp}`);
await b.enter();
const canvas = JSON.parse(await b.ev(`JSON.stringify((()=>{const c=document.querySelector('canvas.scene'); return {w:c.width, cw:c.clientWidth}})())`));
console.log(`canvas: ${canvas.w} px per ${canvas.cw} px CSS → DPR effettivo ${(canvas.w / canvas.cw).toFixed(2)}`);
const rec = `(()=>{window.__fr=[]; window.__lt=[]; let last=performance.now(); const f=(t)=>{__fr.push(t-last); last=t; if(window.__rec) requestAnimationFrame(f)}; window.__rec=true; requestAnimationFrame(f);
  try{ new PerformanceObserver(l=>{for(const e of l.getEntries()) __lt.push(Math.round(e.duration))}).observe({type:'longtask', buffered:false}) }catch{} })()`;
const stats = async (page = b) => {
  const r = JSON.parse(await page.ev(`(()=>{window.__rec=false; const d=__fr.slice(2).sort((a,b)=>a-b); const q=(p)=>d[Math.min(d.length-1,Math.floor(p*d.length))]; return JSON.stringify({n:d.length, p50:q(0.5), p95:q(0.95), p99:q(0.99), slow:d.filter(x=>x>25).length, lt:__lt})})()`));
  return r;
};
const printStats = (label, r) => {
  console.log(`${label}: ${r.n} frame · durata p50 ${r.p50.toFixed(1)} ms, p95 ${r.p95.toFixed(1)}, p99 ${r.p99.toFixed(1)} · frame > 25 ms: ${r.slow} (${(100 * r.slow / r.n).toFixed(1)}%) · task lunghi: ${r.lt.length}${r.lt.length ? ` (max ${Math.max(...r.lt)} ms)` : ''}`);
};
// Scorre tutta la pagina con la rotella (passa da Lenis, come un utente).
const scrollPage = async (b) => {
  await b.ev(rec);
  const total = await b.ev('document.documentElement.scrollHeight - innerHeight');
  const t0 = Date.now();
  for (let i = 0; i < 600; i++) {
    if (mobile) await b.ev(`window.scrollBy(0, 60)`);
    else await b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 2, deltaX: 0, deltaY: 90 });
    await b.sleep(40);
    if (await b.ev('scrollY') >= total - 2) break;
  }
  await b.sleep(1000);
  const r = await stats(b);
  printStats(`scroll di tutta la pagina (${total} px in ${((Date.now() - t0) / 1000).toFixed(0)} s)`, r);
  return r;
};
const scroll = await scrollPage(b);
const fps = Math.round(1000 / scroll.p50);
const files = [...net.values()];
const firstVisit = files.reduce((a, f) => a + f.bytes, 0);
const fonts = files.filter((f) => f.type === 'Font');
console.log(`prima visita: ${files.length} file, ${(firstVisit / 1e6).toFixed(2)} MB trasferiti (font: ${fonts.length}, ${(fonts.reduce((a, f) => a + f.bytes, 0) / 1e3).toFixed(0)} kB) · file MediaPipe: ${files.filter((f) => /mediapipe|vision/.test(f.url)).length}`);
// Laboratorio: cariche libere
const top = await b.ev(`document.querySelector('#cap-04').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${top + H * 0.3})`); await b.sleep(2500);
await b.ev(`document.querySelector('[data-lab=q2]').value='5'; document.querySelector('[data-lab=q2]').dispatchEvent(new Event('input'))`);
await b.ev(rec);
await b.ev(`document.querySelector('[data-lab=free]').click()`); await b.sleep(4000);
printStats('laboratorio, "Lascia libere" (4 s)', await stats());
await b.ev(rec); await b.sleep(3000); printStats('scena ferma (3 s)', await stats());
const mem = await b.ev(`performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : null`);
console.log(`memoria JS: ${mem} MB · errori: ${b.logs.length ? b.logs : 'nessuno'}`);
let dev = null;
let gpu = null;
if (SAVE) {
  // Dispositivo: la GPU (WebGL) e la versione di Chrome; la finestra della misura.
  dev = JSON.parse(await b.ev(`JSON.stringify((()=>{const gl=document.createElement('canvas').getContext('webgl2'); const e=gl&&gl.getExtension('WEBGL_debug_renderer_info');
    const gpu=e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'GPU sconosciuta'; const m=/Chrome[/]([0-9]+)/.exec(navigator.userAgent); return {gpu, chrome:m?m[1]:'?'}})())`));
  gpu = /ANGLE Metal Renderer: ([^,]+)/.exec(dev.gpu)?.[1] ?? /ANGLE \([^,]+, ([^,(]+)/.exec(dev.gpu)?.[1]?.trim() ?? dev.gpu;
}
b.close();
if (SAVE) {
  // Il primo Chrome è chiuso: la misura senza vsync non divide la GPU con nessuno.
  // Lavoro per fotogramma: lo stesso scroll senza vsync, in un secondo Chrome (le opzioni valgono all'avvio).
  globalThis.EXTRA_FLAGS = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];
  const c = await open(OUT, Math.max(W, 500), H + 100, PORT + 1);
  await c.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile });
  if (THR > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: THR });
  await c.send('Page.navigate', { url: TARGET });
  await c.ready({ dev: false });
  await c.enter();
  console.log('senza vsync:');
  const work = await scrollPage(c);
  c.close();
  globalThis.EXTRA_FLAGS = [];
  const file = new URL('./perf-ultima.json', import.meta.url);
  const rec = {
    data: new Date().toLocaleDateString('sv'), // AAAA-MM-GG, ora locale del Mac della misura
    indirizzo: TARGET,
    // DPR del canvas, non dello schermo: il sito si ferma a 1,5.
    dispositivo: `${gpu}, Chrome ${dev.chrome}, finestra ${W}×${H}, DPR del canvas ${(canvas.w / canvas.cw).toFixed(1).replace('.', ',')}${THR > 1 ? `, CPU ×${THR}` : ''}`,
    // Gli stessi dati, per la Taratura: la frase la compone la pagina nella sua lingua (vite.taratura.ts, perfDevice).
    dispositivoDati: { gpu, chrome: String(dev.chrome), w: W, h: H, dpr: +(canvas.w / canvas.cw).toFixed(1), cpu: THR },
    scroll: { fps, p50: +scroll.p50.toFixed(1), p95: +scroll.p95.toFixed(1), lenti: scroll.slow, frame: scroll.n },
    lavoro: { p50: +work.p50.toFixed(1), p95: +work.p95.toFixed(1), frame: work.n },
    primaVisita: { byte: firstVisit, file: files.length, font: fonts.length, compressione: `${[...new Set(files.map((f) => f.enc).filter(Boolean))].join(', ') || 'nessuna'} (${HOST})` },
  };
  writeFileSync(file, JSON.stringify(rec, null, 2) + '\n');
  console.log(`salvata in perf-ultima.json: ${rec.dispositivo} · ${fps} fps · lavoro ${rec.lavoro.p50} ms · prima visita ${(firstVisit / 1e6).toFixed(2)} MB`);
}
process.exit(0);
