// Onda nel capitolo 03: passaggi 30 → 15 → 7,5 cm a tempo fisso (1,2 s, c′ = 70 cm/s).
// Per ogni passaggio: posizioni, forze ed etichette nel tempo; sul plateau onda finita, valori fermi
// e uguali a Coulomb, etichette ×4 / ×16. Uso: node scripts/verify/wave03.mjs <out> <w> <h> [porta] [gpu]
import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT, GPU] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9390), process.argv[6]];
const REDUCE = process.argv.includes('reduce');
if (GPU === 'gpu') globalThis.USE_GPU = true;
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
if (REDUCE) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await b.send('Page.navigate', { url: URL_DEV });
await b.ready();
await b.enter();
const blocks = JSON.parse(await b.ev(`JSON.stringify(__sceneBlocks())`)).filter((x) => /law-marker/.test(x.name));
const mid = (bl) => (bl.top - 0.7 * H + bl.bottom - 0.3 * H) / 2;
const K = 8.9875e9, q = 2e-6;
const coulomb = (r) => (K * q * q) / (r * r);
// Nota "luce rallentata" (ui/slowLight.ts): accesa, testo, aria-hidden, e se tocca cariche, frecce o etichette.
const NOTE = `(()=>{const n=document.querySelector('.slow-light'); const r=n.getBoundingClientRect();
  const hit=(a,c)=>a.left<c.right&&a.right>c.left&&a.top<c.bottom&&a.bottom>c.top; const g=__sceneGeometry();
  const boxes=[...g.charges,...g.arrows,...[...document.querySelectorAll('.arrow-label')].filter(e=>+getComputedStyle(e).opacity>0.01).map(e=>e.getBoundingClientRect())];
  return {on:n.classList.contains('is-on'), aria:n.getAttribute('aria-hidden'), text:n.textContent, live:n.getAttribute('aria-live'), touch:boxes.some(x=>hit(r,x))};})()`;
const read = async () => JSON.parse(await b.ev(`JSON.stringify({ s: __sceneShown(), w: __sceneWave(), F: document.querySelector('.readings [data-r=F]')?.textContent, lab: [...document.querySelectorAll('.arrow-label')].map(e => e.textContent).join(' '), g: document.querySelector('[data-lg=F]')?.textContent, note: ${NOTE} })`));
console.log(`\n=== ${W}×${H} · onda nel capitolo 03${REDUCE ? ' · riduci movimento' : ''} ===`);
if (REDUCE) {
  // Riduci movimento: niente onda, spostamento immediato.
  await b.ev(`window.scrollTo(0, ${mid(blocks[0])})`); await b.sleep(1500);
  await b.ev(`window.scrollTo(0, ${(mid(blocks[0]) + mid(blocks[1])) / 2})`); await b.sleep(150);
  const r = await read();
  console.log(`subito dopo lo scroll: r ${((r.s.x2 - r.s.x1) * 100).toFixed(2)} cm · onda ${r.w.active} · etichette ${r.lab} · nota accesa ${r.note.on} (atteso: 15 cm, false, ×4, false)`);
  console.log(`errori: ${b.logs.length ? b.logs : 'nessuno'}`);
  b.close(); process.exit(0);
}
await b.ev(`window.scrollTo(0, ${mid(blocks[0])})`); await b.sleep(1500);
// Lo script salta dall'inizio della pagina al cap. 03: le cariche arrivano lì da 20 cm (cap. 02) con
// uno spostamento che fa partire un'onda. Prima di misurare si aspetta che sia finita, con r = 30 cm e
// q = +2 µC (al massimo 15 s).
const SETTLED = `(()=>{const s=__sceneShown(); return !__sceneWave().active && Math.abs(s.x2-s.x1-0.3)<1e-4 && Math.abs(s.q1-2)<1e-3 && Math.abs(s.q2-2)<1e-3})()`;
for (let k = 0; k < 150 && !JSON.parse(await b.ev(SETTLED)); k++) await b.sleep(100);
await b.sleep(300);
let r = await read();
console.log(`plateau 30 cm: r ${((r.s.x2 - r.s.x1) * 100).toFixed(2)} cm · F₁ ${Math.abs(r.s.f1).toFixed(4)} N (Coulomb ${coulomb(r.s.x2 - r.s.x1).toFixed(4)}) · onda ${r.w.active} · pannello ${r.F} · etichette ${r.lab}`);
let worst = 0;
for (const [i, name] of [[1, '30 → 15'], [2, '15 → 7,5']]) {
  // Lo scroll si ferma nel vuoto tra i due testi (a metà strada): lo spostamento parte da solo e dura 1,2 s.
  const y = (mid(blocks[i - 1]) + mid(blocks[i])) / 2;
  await b.ev(`window.scrollTo(0, ${y})`);
  const t0 = Date.now();
  let peak = 0, waveMs = [], waveLines = 0, endMs = null, noteOk = true, noteSeen = false, noteTouch = false, noteText = '';
  for (let k = 0; k < 40; k++) {
    await b.sleep(100);
    r = await read();
    const ratio = Math.abs(r.s.f1) / coulomb(r.s.x2 - r.s.x1);
    peak = Math.max(peak, Math.abs(r.s.f1));
    if (r.w.active) { waveMs.push(r.w.trace.ms); waveLines = Math.max(waveLines, r.w.trace.lines); }
    // La nota segue l'onda: accesa (aria-hidden false) solo mentre c'è, mai una regione live.
    if (r.note.on !== r.w.active || r.note.aria !== String(!r.w.active) || r.note.live) noteOk = false;
    if (r.note.on) { noteSeen = true; noteText = r.note.text; noteTouch ||= r.note.touch; }
    if (!r.w.active && endMs === null && k > 2) endMs = Date.now() - t0;
    if (k === 6) await b.shot(`wave03-${i}-${W}`);
  }
  r = await read();
  const rFin = r.s.x2 - r.s.x1;
  const err = Math.abs(Math.abs(r.s.f1) - coulomb(rFin)) / coulomb(rFin);
  worst = Math.max(worst, err);
  const avg = waveMs.length ? waveMs.reduce((a, c) => a + c, 0) / waveMs.length : 0;
  console.log(`  nota: «${noteText}» · vista ${noteSeen ? 'sì' : 'NO'} · accesa solo durante l'onda: ${noteOk ? 'sì' : 'NO'} · tocca cariche, frecce o etichette? ${noteTouch ? 'sì' : 'no'}`);
  console.log(`passaggio ${name}: onda finita dopo ~${endMs} ms · picco F ${peak.toFixed(3)} N = ×${(peak / coulomb(rFin)).toFixed(3)} del valore finale · ritraccia ${avg.toFixed(2)} ms (${waveLines} linee durante l'onda)`);
  console.log(`  fermo: r ${(rFin * 100).toFixed(2)} cm · F₁ ${Math.abs(r.s.f1).toFixed(4)} N, F₂ ${Math.abs(r.s.f2).toFixed(4)} N (Coulomb ${coulomb(rFin).toFixed(4)}, errore ${(err * 100).toExponential(1)}%) · pannello ${r.F} · grafico ${r.g} · etichette ${r.lab}`);
  await b.ev(`window.scrollTo(0, ${mid(blocks[i])})`); await b.sleep(1500);
  r = await read();
  console.log(`  plateau: onda ${r.w.active} · etichette ${r.lab} · pannello ${r.F}`);
}
console.log(`valori sui plateau = Coulomb: ${worst < 1e-6 ? 'sì' : 'NO'} · errori: ${b.logs.length ? b.logs : 'nessuno'}`);
b.close(); process.exit(0);
