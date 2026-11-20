import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT, RM] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9470), process.argv[6] === 'reduce'];
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
if (RM) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await b.send('Page.navigate', { url: URL_DEV });
await b.sleep(3500);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2500);
console.log(`\n=== ${W}×${H}${RM ? ' riduci movimento' : ''} ===`);
// 1) "COULOMB" sul titolo
const tw = JSON.parse(await b.ev(`JSON.stringify((()=>{const w=document.querySelector('.title-giant-word');const cs=getComputedStyle(w.parentElement);return {display:cs.display, font:getComputedStyle(w).fontSize}})())`));
console.log(`COULOMB: display ${tw.display}, ${tw.font}`);
if (tw.display !== 'none') {
  const titleEnd = await b.ev(`document.querySelector('.title-screen').getBoundingClientRect().bottom+scrollY`);
  let worst = Infinity, touches = 0, n = 0;
  const hit = (a, c) => a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top;
  for (const mouse of [null, [5, 5], [W - 5, 5], [5, H - 5], [W - 5, H - 5]]) {
    if (mouse) for (let i = 0; i < 4; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: mouse[0] + i, y: mouse[1] }); await b.sleep(30); }
    for (let y = 0; y <= titleEnd; y += H / 8) {
      await b.ev(`window.scrollTo(0, ${y})`); await b.sleep(mouse ? 900 : 1600);
      const r = JSON.parse(await b.ev(`JSON.stringify((()=>{const w=document.querySelector('.title-giant-word');const rg=document.createRange();rg.selectNodeContents(w);const g=rg.getBoundingClientRect();
        const s=__sceneGeometry().charges[0]; const others=[...document.querySelectorAll('.title-copy > *, .chapter-col h2, .chapter-col p, .readings, .chapter-indicator')].map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.bottom>0&&r.top<innerHeight);
        return {g:{left:g.left,right:g.right,top:g.top,bottom:g.bottom}, s, others}})())`));
      if (r.g.bottom < 0) continue;
      n++;
      worst = Math.min(worst, r.s.top - r.g.bottom);
      if (hit(r.g, r.s) || r.others.some((o) => hit(r.g, o))) touches++;
    }
  }
  console.log(`COULOMB: ${n} controlli (scroll del titolo × cursore fermo e ai 4 angoli), contatti con sferetta/testo/pannello: ${touches}, distanza minima dalla sferetta ${Math.round(worst)} px`);
  await b.ev(`window.scrollTo(0, 0)`); await b.sleep(2500); await b.shot(`d-title-${W}`);
}
// 2) polvere: spostamento lungo tutta la pagina
const max = await b.ev('document.documentElement.scrollHeight - innerHeight');
const lab = JSON.parse(await b.ev(`JSON.stringify((()=>{const r=document.querySelector('#cap-04').getBoundingClientRect();return [r.top+scrollY, r.bottom+scrollY-innerHeight]})())`));
let prev = null, maxAbs = 0, maxJump = 0, maxSlope = 0, labVals = new Set();
const step = 40;
for (let y = 0; y <= max; y += step) {
  await b.ev(`window.scrollTo(0, ${y})`); await b.ev(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
  const d = JSON.parse(await b.ev(`JSON.stringify(__sceneDust())`));
  maxAbs = Math.max(maxAbs, Math.abs(d.applied / (W < 760 ? 1 : 1)));
  if (prev !== null) { maxJump = Math.max(maxJump, Math.abs(d.css - prev)); maxSlope = Math.max(maxSlope, Math.abs(d.css - prev) / step); }
  if (y > lab[0] && y < lab[1]) labVals.add(d.css.toFixed(2));
  prev = d.css;
}
console.log(`polvere: spostamento applicato max ${maxAbs.toFixed(1)} px (buffer, DPR 1), salto max tra due posizioni a ${step} px: ${maxJump.toFixed(2)} px, velocità max ${(maxSlope * 100).toFixed(1)}% dello scroll, nel laboratorio valori distinti: ${labVals.size}`);
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close();
