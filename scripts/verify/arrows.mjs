import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9390)];
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
await b.send('Page.navigate', { url: URL_DEV });
await b.ready();
await b.enter();
console.log(`\n=== ${W}×${H} ===`);
const rows = JSON.parse(await b.ev(`JSON.stringify(__sceneBlocks().filter(x=>!x.lab).map(x=>{
  const y=(x.top-0.7*innerHeight+x.bottom-0.3*innerHeight)/2; const t=__sceneTargetAt(y); const g=__sceneGeometryFor(t);
  if(!g.arrowScreen.length) return null;
  const ch = g.charges.map(c=>[(c.left+c.right)/2,(c.top+c.bottom)/2]);
  const a = g.arrowScreen.map((s,i)=>{
    const fromCenter = Math.hypot(s.center[0]-ch[i][0], s.center[1]-ch[i][1]);
    const other = ch[1-i];
    const towardOther = Math.sign(s.tip[0]-s.center[0]) === Math.sign(other[0]-ch[i][0]);
    // Coda sulla superficie, dal lato della forza: |coda − centro| = R e stesso verso della punta.
    const onSurface = Math.abs(Math.abs(s.tailX-s.centerX)-s.r) < 1e-9 && Math.sign(s.tailX-s.centerX) === Math.sign(s.tipX-s.centerX);
    const extWorld = Math.abs(s.tipX-s.tailX);
    // Nessuna parte sopra il conduttore: il fondo della punta a V (0,46 rad) è oltre la superficie.
    const headOut = Math.abs(s.tipX-s.centerX) - s.head*Math.cos(0.46) >= s.r - 1e-9;
    const pxLen = Math.hypot(s.tip[0]-s.tail[0], s.tip[1]-s.tail[1]);
    return {fromCenter, onSurface, headOut, head: s.head, towardOther, extWorld, pxLen, ghost: !!s.ghost};
  });
  const rep = t.q1*t.q2>0;
  return {name:x.name, rep, a, dist:g.dist, linear:t.arrowLinear};
}).filter(Boolean))`));
for (const r of rows) {
  const ok = r.a.every((a) => a.fromCenter < 1.5 && a.onSurface && a.towardOther === !r.rep);
  const out = r.a.every((a) => a.headOut);
  // Scala log: almeno 0,16 unità (punta intera + un pezzo d'asta).
  const minOk = r.linear || r.a.every((a) => a.extWorld >= 0.16 - 1e-9);
  console.log(`${r.name}: ${r.rep ? 'repulsione' : 'attrazione'}, scala ${r.linear ? 'lineare' : 'log'} · dalla superficie e nel verso giusto: ${ok ? 'sì' : 'NO'} · niente sopra il conduttore: ${out ? 'sì' : 'NO'}${r.linear ? '' : ` · lunghezza ≥ 0,16: ${minOk ? 'sì' : 'NO'}`} · punta ${r.a[0].head.toFixed(3)} u · sporgenza ${r.a.map((a) => a.extWorld.toFixed(3)).join(' / ')} u · fantasma ${r.a[0].ghost ? 'sì' : 'no'} · distanza camera ${r.dist.toFixed(3)}`);
}
const lin = rows.filter((r) => r.linear);
if (lin.length >= 4) {
  const e = lin.slice(1).map((r) => r.a[0].extWorld);
  console.log(`cap. 03, sporgenza relativa a 30 cm: ${e.map((x) => (x / e[0]).toFixed(2)).join(' : ')}`);
}
// screenshot (stato mostrato) di cap. 02 attrazione e dei tre passi del cap. 03
for (const [name, tag] of [['Segni opposti', 'c02b'], ['1/3', 'c03-30'], ['2/3', 'c03-15'], ['3/3', 'c03-75']]) {
  const y = await b.ev(`(()=>{const x=__sceneBlocks().find(b=>b.name.includes(${JSON.stringify(name)}));return (x.top-0.7*innerHeight+x.bottom-0.3*innerHeight)/2})()`);
  await b.ev(`window.scrollTo(0, ${y})`); await b.sleep(5000);
  await b.shot(`ar-${tag}-${W}`);
}
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close();
