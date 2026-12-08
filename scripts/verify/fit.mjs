import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9370)];
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
await b.send('Page.navigate', { url: URL_DEV });
await b.ready();
await b.enter();
console.log(`\n=== ${W}×${H} ===`);
// Misure di pagina per una posizione di scroll: testo visibile, pannello, indicatore.
const PAGE = `(()=>{
  const vis = (r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
  const sel = '.title-copy > *, .chapter-col h2, .chapter-col h3, .chapter-col p, .chapter-col dl, .chapter-col figure, .chapter-col svg, .chapter-col .formula, .lab-panel h2, .lab-panel p, .lab-range, .lab-buttons';
  const text = [...document.querySelectorAll(sel)].filter(e => getComputedStyle(e).display !== 'none' && !e.closest('.giant')).map(e => {const r=e.getBoundingClientRect(); return {name:(e.textContent||e.className).trim().slice(0,30), l:r.left,r:r.right,t:r.top,b:r.bottom}}).filter(r => vis({width:r.r-r.l,height:r.b-r.t,bottom:r.b,top:r.t}));
  const pr = document.querySelector('.readings').getBoundingClientRect();
  const ir = document.querySelector('.chapter-indicator').getBoundingClientRect();
  return {text, panel:{l:pr.left,r:pr.right,t:pr.top,b:pr.bottom}, ind:{l:ir.left,r:ir.right,t:ir.top,b:ir.bottom}};
})()`;
const hit = (a, r) => a.left < r.r && a.right > r.l && a.top < r.b && a.bottom > r.t;
const check = (geo, page, where, out) => {
  const things = [...geo.charges.map((c, i) => ['carica ' + (i + 1), c]), ...geo.arrows.map((a, i) => ['freccia ' + (i + 1), a])];
  for (const [name, box] of things) {
    for (const t of page.text) if (hit(box, t)) out.push(`${where}: ${name} tocca il testo «${t.name}»`);
    if (hit(box, page.panel)) out.push(`${where}: ${name} tocca il pannello`);
    if (hit(box, page.ind)) out.push(`${where}: ${name} tocca l'indicatore`);
  }
};
// 1) Tutta la pagina a passi di 1/8 di schermo, con lo stato bersaglio (salta il laboratorio).
const max = await b.ev('document.documentElement.scrollHeight - innerHeight');
const labRange = JSON.parse(await b.ev(`JSON.stringify((()=>{const r=document.querySelector('#cap-04').getBoundingClientRect();return [r.top+scrollY, r.bottom+scrollY]})())`));
const problems = [];
let n = 0;
const desktop = W >= 760;
for (let y = 0; y <= max; y += H / 8) {
  if (y > labRange[0] - H && y < labRange[1]) continue;
  await b.ev(`window.scrollTo(0, ${y})`);
  await b.ev(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
  const geo = JSON.parse(await b.ev(`JSON.stringify(__sceneGeometryFor(__sceneTargetAt(${y})))`));
  const page = JSON.parse(await b.ev(`JSON.stringify(${PAGE})`));
  // Su mobile il testo scorre sopra la scena (una colonna sola): si controlla solo a blocco allineato (punto 3).
  if (desktop) check(geo, page, `y=${Math.round(y)}`, problems);
  n++;
}
console.log(desktop ? `pagina intera: ${n} posizioni, ${problems.length} sovrapposizioni` : `mobile: il controllo a ogni posizione è sostituito da quello a blocco allineato`);
problems.slice(0, 8).forEach((p) => console.log('  ' + p));
// 2) Ogni blocco nella sua posizione di lettura, stato mostrato (scena assestata): sovrapposizioni e % della coppia.
const blocks = JSON.parse(await b.ev(`JSON.stringify(__sceneBlocks())`));
console.log('| blocco | coppia (% larghezza) | tocca? |');
console.log('|---|---|---|');
for (const bl of blocks.filter((x) => !x.lab)) {
  // desktop: metà banda di lettura; mobile: testo all'altezza prevista (sotto il 50% dello schermo)
  const y = desktop ? (bl.top - 0.7 * H + bl.bottom - 0.3 * H) / 2 : bl.top - 0.5 * H;
  await b.ev(`window.scrollTo(0, ${y})`); await b.sleep(2600);
  const geo = JSON.parse(await b.ev(`JSON.stringify(__sceneGeometry())`));
  const page = JSON.parse(await b.ev(`JSON.stringify(${PAGE})`));
  const out = [];
  check(geo, page, bl.name, out);
  console.log(`| ${bl.name} | ${(geo.pairFraction * 100).toFixed(1)}%${geo.charges.length < 2 ? ' (1 carica)' : ''} | ${out.length ? out.map((o) => o.split(': ')[1]).join('; ') : 'no'} |`);
  if (bl.name.includes('seconda carica')) await b.shot(`fit-c02-${W}`);
  if (bl.name.includes('3/3')) await b.shot(`fit-c03-${W}`);
}
// 3) Laboratorio: stato iniziale, carica 2 trascinata verso destra, r = 50 cm con lo slider, +2/+4 µC libere.
const labTop = labRange[0];
await b.ev(`window.scrollTo(0, ${labTop + H * 0.3})`); await b.sleep(2600);
const lab = async (label) => {
  const geo = JSON.parse(await b.ev(`JSON.stringify(__sceneGeometry())`));
  const page = JSON.parse(await b.ev(`JSON.stringify(${PAGE})`));
  const out = [];
  check(geo, page, label, out);
  console.log(`| lab · ${label} | ${(geo.pairFraction * 100).toFixed(1)}% | ${out.length ? out.map((o) => o.split(': ')[1]).join('; ') : 'no'} |`);
};
await lab('iniziale (16 cm)');
const pos = JSON.parse(await b.ev(`JSON.stringify(__labDebug())`));
const [x, yy] = pos.c2;
await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: yy });
await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y: yy, button: 'left', clickCount: 1 });
for (let i = 1; i <= 30; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + i * 30, y: yy, button: 'left', buttons: 1 }); await b.sleep(25); }
await b.sleep(600);
await lab('q₂ trascinata a destra (durante)');
await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + 900, y: yy, button: 'left', clickCount: 1 });
await b.sleep(2600);
await lab(`dopo il rilascio, r = ${await b.ev(`document.querySelector('[data-lab=r-out]').textContent`)}`);
if (W >= 760) await b.shot(`fit-lab-drag-${W}`);
await b.ev(`(()=>{const i=document.querySelector('[data-lab=r]'); i.value='50'; i.dispatchEvent(new Event('input'))})()`); await b.sleep(2600);
await lab('r = 50 cm (slider)');
await b.ev(`(()=>{const i=document.querySelector('[data-lab=q1]'); i.value='5'; i.dispatchEvent(new Event('input'));const j=document.querySelector('[data-lab=q2]'); j.value='5'; j.dispatchEvent(new Event('input'))})()`); await b.sleep(2600);
await lab('q₁ = q₂ = +5 µC, r = 50 cm');
// Ripristina sposta le cariche in ≥ 1,05 s (con l'onda): si aspetta che siano ferme a ±8 cm.
await b.ev(`document.querySelector('[data-lab=reset]').click()`);
const home = await b.waitFor(`(()=>{const s=__labWave();return !s.plans.some(Boolean) && Math.abs(s.x2-s.x1-0.16)<1e-6})()`, 30000);
if (!home) console.log('lab · PROBLEMA: dopo Ripristina le cariche non tornano a 16 cm');
await b.ev(`(()=>{const j=document.querySelector('[data-lab=q2]'); j.value='4'; j.dispatchEvent(new Event('input'))})()`); await b.sleep(300);
// Niente pareti: +2/+4 si respingono e volano via. Si segue lo stato del laboratorio (__labWave), non il
// tempo, così il risultato non dipende dalla velocità della macchina: la distanza non diminuisce mai; a
// r ≥ 30 cm si controlla l'inquadratura in volo; poi la simulazione si ferma da sola con il messaggio delle
// cariche uscite dalla vista e Ripristina in evidenza. Il limite di 2 minuti serve solo a non restare appesi.
const FREE = `(()=>{const s=__labWave();return {r:s.x2-s.x1, free:s.free, status:s.status, hint:document.querySelector('[data-lab=reset]').classList.contains('is-suggested')}})()`;
const free0 = JSON.parse(await b.ev(`JSON.stringify(${FREE})`));
await b.ev(`document.querySelector('[data-lab=free]').click()`);
let fs = free0, rMax = free0.r, back = 0, inFlight = false;
for (const t0 = Date.now(); Date.now() - t0 < 120000; await b.sleep(100)) {
  fs = JSON.parse(await b.ev(`JSON.stringify(${FREE})`));
  if (fs.r < rMax - 1e-6) back++;
  rMax = Math.max(rMax, fs.r);
  if (!inFlight && fs.r >= 0.3) { inFlight = true; await lab(`+2/+4 µC libere, in volo (r = ${(fs.r * 100).toFixed(0)} cm)`); await b.shot(`fit-lab-free-${W}`); }
  if (!fs.free) break;
}
const awayOk = !fs.free && fs.status.startsWith('Le cariche sono uscite dalla vista') && fs.hint;
console.log(`lab · +2/+4 µC libere: si allontanano ${back ? `NO (la distanza è diminuita ${back} volte)` : 'sì'} (r ${(free0.r * 100).toFixed(0)} → ${(fs.r * 100).toFixed(0)} cm) · in volo controllate ${inFlight ? 'sì' : 'NO'} · uscite dalla vista: ${awayOk ? 'sì (simulazione ferma, messaggio, Ripristina in evidenza)' : `NO (libere: ${fs.free}, Ripristina in evidenza: ${fs.hint}, pannello «${fs.status}»)`}`);
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close();
