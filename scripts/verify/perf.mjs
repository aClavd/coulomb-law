globalThis.USE_GPU = true; // misure con la GPU vera
import { open, OUT, URL_PREVIEW } from './lib.mjs';
const [W, H, DPR, THR, PORT] = [+process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5], +process.argv[6]];
const b = await open(OUT, Math.max(W, 500), H + 100, PORT);
const mobile = W < 760;
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile });
if (THR > 1) await b.send('Emulation.setCPUThrottlingRate', { rate: THR });
await b.send('Page.navigate', { url: URL_PREVIEW });
await b.sleep(4000);
const load = JSON.parse(await b.ev(`JSON.stringify((()=>{const n=performance.getEntriesByType('navigation')[0]; const p=Object.fromEntries(performance.getEntriesByType('paint').map(e=>[e.name,Math.round(e.startTime)])); const r=performance.getEntriesByType('resource'); return {dcl:Math.round(n.domContentLoadedEventEnd), load:Math.round(n.loadEventEnd), fcp:p['first-contentful-paint'], kb:Math.round(r.reduce((a,e)=>a+(e.transferSize||e.encodedBodySize||0),0)/1024), n:r.length, mp:r.filter(e=>/mediapipe|vision/.test(e.name)).length}})())`));
console.log(`\n=== ${W}×${H} DPR ${DPR}${THR > 1 ? ` CPU ×${THR}` : ''} ===`);
console.log(`caricamento: FCP ${load.fcp} ms · DOMContentLoaded ${load.dcl} ms · load ${load.load} ms · ${load.n} file, ${load.kb} kB trasferiti · file MediaPipe: ${load.mp}`);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2500);
const canvas = JSON.parse(await b.ev(`JSON.stringify((()=>{const c=document.querySelector('canvas.scene'); return {w:c.width, cw:c.clientWidth}})())`));
console.log(`canvas: ${canvas.w} px per ${canvas.cw} px CSS → DPR effettivo ${(canvas.w / canvas.cw).toFixed(2)}`);
const rec = `(()=>{window.__fr=[]; window.__lt=[]; let last=performance.now(); const f=(t)=>{__fr.push(t-last); last=t; if(window.__rec) requestAnimationFrame(f)}; window.__rec=true; requestAnimationFrame(f);
  try{ new PerformanceObserver(l=>{for(const e of l.getEntries()) __lt.push(Math.round(e.duration))}).observe({type:'longtask', buffered:false}) }catch{} })()`;
const stats = async (label) => {
  const r = JSON.parse(await b.ev(`(()=>{window.__rec=false; const d=__fr.slice(2).sort((a,b)=>a-b); const q=(p)=>d[Math.min(d.length-1,Math.floor(p*d.length))]; return JSON.stringify({n:d.length, p50:q(0.5), p95:q(0.95), p99:q(0.99), slow:d.filter(x=>x>25).length, lt:__lt})})()`));
  console.log(`${label}: ${r.n} frame · durata p50 ${r.p50.toFixed(1)} ms, p95 ${r.p95.toFixed(1)}, p99 ${r.p99.toFixed(1)} · frame > 25 ms: ${r.slow} (${(100 * r.slow / r.n).toFixed(1)}%) · task lunghi: ${r.lt.length}${r.lt.length ? ` (max ${Math.max(...r.lt)} ms)` : ''}`);
};
// Scorre tutta la pagina con la rotella (passa da Lenis, come un utente).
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
await stats(`scroll di tutta la pagina (${total} px in ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
// Laboratorio: cariche libere
const top = await b.ev(`document.querySelector('#cap-04').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${top + H * 0.3})`); await b.sleep(2500);
await b.ev(`document.querySelector('[data-lab=q2]').value='5'; document.querySelector('[data-lab=q2]').dispatchEvent(new Event('input'))`);
await b.ev(rec);
await b.ev(`document.querySelector('[data-lab=free]').click()`); await b.sleep(4000);
await stats('laboratorio, "Lascia libere" (4 s)');
await b.ev(rec); await b.sleep(3000); await stats('scena ferma (3 s)');
const mem = await b.ev(`performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : null`);
console.log(`memoria JS: ${mem} MB · errori: ${b.logs.length ? b.logs : 'nessuno'}`);
b.close(); process.exit(0);
