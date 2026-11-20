import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT, RM] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9480), process.argv[6] === 'reduce'];
const b = await open(S, W, H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
if (RM) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await b.send('Page.navigate', { url: URL_DEV });
await b.sleep(3500);
const move = async (x, y) => { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await b.ev(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`); };
// intro: stato (d) sul velo, (c) sul pulsante
await move(W / 2, H * 0.2);
const introD = JSON.parse(await b.ev('JSON.stringify(__cursorDebug())')).state;
const enter = JSON.parse(await b.ev(`JSON.stringify((()=>{const r=document.querySelector('[data-intro=skip]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})())`));
await move(enter[0], enter[1]);
const introC = JSON.parse(await b.ev('JSON.stringify(__cursorDebug())')).state;
console.log(`\n=== ${W}×${H}${RM ? ' riduci movimento' : ''} === intro: velo → (${introD}), "Salta intro" → (${introC})`);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2500);
const y02 = await b.ev(`(()=>{const x=__sceneBlocks().find(b=>b.name.includes('seconda carica'));return (x.top-0.7*innerHeight+x.bottom-0.3*innerHeight)/2})()`);
await b.ev(`window.scrollTo(0, ${y02})`); await b.sleep(3000);
// Verifica su una griglia
const CHECK = `(async()=>{
  const phys = await import('/src/physics/index.ts');
  const d = __cursorDebug(); const svg = document.querySelector('.probe-cursor');
  const hit=(a,c)=>a.left<c.right&&a.right>c.left&&a.top<c.bottom&&a.bottom>c.top;
  const vis = svg.style.display !== 'none';
  // elementi disegnati e visibili (escluso il punto centrale, che è il cursore stesso)
  const drawn = vis ? [...svg.querySelectorAll('circle:not([data-p=dot]), line, polyline, text')].filter(e=>{let n=e; while(n&&n!==svg){ if(n.style&&n.style.display==='none') return false; n=n.parentElement;} return true;}).map(e=>e.getBoundingClientRect()).filter(r=>r.width||r.height) : [];
  // per lo stato (a)/(b) i disegni sono ritagliati sullo spazio libero: si confronta la parte visibile
  const f=d.free; const clipR = r => ({left:Math.max(r.left,f.left),right:Math.min(r.right,f.right),top:Math.max(r.top,f.top),bottom:Math.min(r.bottom,f.bottom)});
  const shown = (d.state==='a'||d.state==='b') ? drawn.map(clipR).filter(r=>r.right>r.left&&r.bottom>r.top) : drawn;
  const others=[...document.querySelectorAll('.chapter-col h2,.chapter-col h3,.chapter-col p,.chapter-col figure,.chapter-col .formula,.chapter-col dl,.readings,.chapter-indicator,.lab-panel h2,.lab-panel p,.lab-range,.lab-buttons')].map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.bottom>0&&r.top<innerHeight);
  const touches = d.state==='c' ? 0 : shown.filter(r=>others.some(o=>hit(r,o))).length;
  let valueOk = null;
  if (d.state==='a' && d.probe && d.probe.point) {
    const p=d.probe.point; const st=__sceneGeometryFor ? null : null;
    valueOk = d.text;
    // ricalcolo indipendente di E nel punto con fieldAt e le cariche del pannello
    const dd=[...document.querySelectorAll('.readings dd')].map(x=>x.textContent);
    const q=(t)=>t==='—'?null:parseFloat(t.replace('−','-').replace(',','.'))*1e-6;
    const r=parseFloat(dd[2].replace(',','.'))/100;
    const q1=q(dd[0]), q2=q(dd[1]);
    const ch=[{q:q1,pos:phys.vec(-r/2,0)}]; if(q2!=null) ch.push({q:q2,pos:phys.vec(r/2,0)});
    // il centro della coppia nel cap. 02 è in x = 0
    const E=phys.length(phys.fieldAt(phys.vec(p[0],p[1],p[2]), ch, 0));
    valueOk = d.probe.kind==='field' ? Math.abs(E-d.probe.E)/E < 0.02 : true;
  }
  return JSON.stringify({state:d.state, text:d.text, touches, valueOk, nDrawn: shown.length, cursor:getComputedStyle(document.elementFromPoint(${'${X}'}, ${'${Y}'}) || document.body).cursor});
})()`;
const counts = {}; let touches = 0; let valueBad = 0; let valueN = 0; const samples = {}; let sysOnText = 0, textPts = 0;
const free = JSON.parse(await b.ev('JSON.stringify(__cursorDebug().free)'));
for (let y = 30; y < H; y += 70) for (let x = 30; x < W; x += 90) {
  await move(x, y);
  const r = JSON.parse(await b.ev(CHECK.replace('${X}', x).replace('${Y}', y)));
  counts[r.state] = (counts[r.state] ?? 0) + 1;
  if (r.state === 'a' && r.nDrawn === 0) samples['a-vuoto'] = `(${x},${y}) niente disegnato`;
  touches += r.touches;
  if (r.valueOk !== null) { valueN++; if (r.valueOk === false) valueBad++; }
  if (!samples[r.state]) samples[r.state] = `(${x},${y}) «${r.text}»`;
  const inF = x >= free.left && x <= free.right && y >= free.top && y <= free.bottom;
  if (!inF && r.state === 'd') { textPts++; if (r.cursor !== 'none') sysOnText++; }
  if (inF !== (r.state === 'a')) samples['zona-errata'] = `(${x},${y}) stato ${r.state}`;
}
console.log(`griglia cap. 02: stati ${JSON.stringify(counts)} · contatti con testo/pannello: ${touches} · valori confrontati con fieldAt: ${valueN}, sbagliati: ${valueBad} · cursore di sistema fuori dalla scena: ${sysOnText}/${textPts}`);
for (const [k, v] of Object.entries(samples)) console.log(`  ${k}: ${v}`);
// punto neutro e centro di una sferetta
const g = JSON.parse(await b.ev('JSON.stringify(__sceneGeometry())'));
const c1 = g.charges[0], c2 = g.charges[1];
const mid = [((c1.left + c1.right) / 2 + (c2.left + c2.right) / 2) / 2, ((c1.top + c1.bottom) / 2 + (c2.top + c2.bottom) / 2) / 2];
let found = null; let best = null;
for (let r = 0; r <= 36 && !found; r += 3) {
  for (let a = 0; a < (r ? 16 : 1) && !found; a++) {
    const x = mid[0] + r * Math.cos((a / 16) * 2 * Math.PI), y = mid[1] + r * Math.sin((a / 16) * 2 * Math.PI);
    await move(x, y); await b.sleep(120);
    const d = JSON.parse(await b.ev('JSON.stringify(__cursorDebug())'));
    if (d.text === 'E ≈ 0') found = [x, y];
    const ratio = d.probe?.ratio; if (ratio != null && (!best || ratio < best.ratio)) best = { ratio, x, y, text: d.text };
  }
}
console.log(`punto neutro: ${found ? `«E ≈ 0» trovato a (${found.map(Math.round).join(',')}), ${Math.round(Math.hypot(found[0]-mid[0], found[1]-mid[1]))} px dal punto medio a schermo` : `non trovato, rapporto minimo ${best?.ratio?.toFixed(3)} «${best?.text}»`}`);
await b.shot(`cur-neutral-${W}`);
await move((c2.left + c2.right) / 2, (c2.top + c2.bottom) / 2); await b.sleep(200);
console.log(`centro di q₂: «${JSON.parse(await b.ev('JSON.stringify(__cursorDebug())')).text}»`);
await move(mid[0] + 60, mid[1] - 90); await b.sleep(300); await b.shot(`cur-field-${W}`);
// anello: ritardo (o nessuno con riduci movimento)
await move(mid[0] + 140, mid[1] - 90);
const lag = await b.ev(`(()=>{const t=document.querySelector('[data-p=ring]').getAttribute('transform');const m=t.match(/translate\\(([-\\d.]+) ([-\\d.]+)\\)/);return Math.hypot(+m[1]-${mid[0] + 140}, +m[2]-${mid[1] - 90}).toFixed(1)})()`);
const dotLag = await b.ev(`Math.hypot(+document.querySelector('[data-p=dot]').getAttribute('cx')-${mid[0] + 140}, +document.querySelector('[data-p=dot]').getAttribute('cy')-${mid[1] - 90}).toFixed(1)`);
console.log(`subito dopo uno spostamento di 80 px: anello a ${lag} px dal mouse, punto centrale a ${dotLag} px`);
// laboratorio: (b) sulla sferetta, (c) su slider e pulsante
const lab = await b.ev(`document.querySelector('#cap-04').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${lab + H * 0.3})`); await b.sleep(2500);
const ch = JSON.parse(await b.ev('JSON.stringify(__labDebug())'));
await move(ch.c2[0] + 3, ch.c2[1] + 2); await b.sleep(150);
const sb = JSON.parse(await b.ev(`JSON.stringify((()=>{const d=__cursorDebug();const g=document.querySelector('[data-p=charge]');return {state:d.state, cls:g.getAttribute('class'), box:g.getBoundingClientRect().toJSON()}})())`));
console.log(`lab, sulla sferetta q₂: stato (${sb.state}), parentesi ${sb.cls}, ${Math.round(sb.box.width)}×${Math.round(sb.box.height)} px attorno al raggio ${Math.round(ch.r[1])} px`);
await b.shot(`cur-lab-b-${W}`);
const sl = JSON.parse(await b.ev(`JSON.stringify((()=>{const r=document.querySelector('[data-lab=q1]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})())`));
await move(sl[0], sl[1]); await b.sleep(150);
console.log(`lab, sullo slider q₁: stato (${JSON.parse(await b.ev('JSON.stringify(__cursorDebug())')).state})`);
await b.shot(`cur-lab-c-${W}`);
const bt = JSON.parse(await b.ev(`JSON.stringify((()=>{const r=document.querySelector('[data-lab=free]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})())`));
await move(bt[0], bt[1]); await b.sleep(150);
console.log(`lab, sul pulsante "Lascia libere": stato (${JSON.parse(await b.ev('JSON.stringify(__cursorDebug())')).state})`);
const tx = JSON.parse(await b.ev(`JSON.stringify((()=>{const r=document.querySelector('.lab-hint').getBoundingClientRect();return [r.left+20,r.top+5]})())`));
await move(tx[0], tx[1]); await b.sleep(150);
console.log(`lab, sul testo: stato (${JSON.parse(await b.ev('JSON.stringify(__cursorDebug())')).state})`);
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close();
