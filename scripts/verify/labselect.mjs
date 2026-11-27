// Laboratorio: trascinare una carica o il vuoto (3D) non deve selezionare testo nella pagina; dopo, la selezione funziona di nuovo.
// Uso: node scripts/verify/labselect.mjs <out> <w> <h> [porta] [shot]   (con "shot": schermata del pannello dopo un trascinamento in <out>)
import { writeFileSync } from 'node:fs';
import { open, OUT, URL_DEV } from './lib.mjs';
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9476)];
const SHOT = process.argv.includes('shot');
const b = await open(OUT, W, H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SHOT ? 2 : 1, mobile: false });
await b.send('Page.navigate', { url: URL_DEV });
await b.ready();
await b.enter();
const lab = await b.ev(`document.querySelector('#cap-04').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${lab + H * 0.3})`);
await b.waitFor(`document.querySelector('#cap-04').classList.contains('is-active')`);
await b.waitFor(`(()=>{const a=__labDebug().c2;const p=window.__c2p;window.__c2p=a;return p&&Math.hypot(a[0]-p[0],a[1]-p[1])<0.5})()`, 15000, 200);
const mouse = (type, x, y, buttons = 0) => b.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: 1 });
const sel = () => b.ev(`JSON.stringify(getSelection().toString())`);
const drag = async (x, y, dx, dy) => {
  await b.ev('getSelection().removeAllRanges()');
  await mouse('mouseMoved', x, y);
  await mouse('mousePressed', x, y, 1);
  let during = '""';
  for (let i = 1; i <= 12; i++) {
    await mouse('mouseMoved', x + (dx * i) / 12, y + (dy * i) / 12, 1);
    await b.sleep(40);
    if (i === 6) during = await sel();
  }
  const end = await sel();
  await mouse('mouseReleased', x + dx, y + dy);
  await b.sleep(400);
  return { during, end, after: await sel() };
};
let problems = 0;
const report = (label, r) => {
  const ok = r.during === '""' && r.end === '""';
  if (!ok) problems++;
  console.log(`${ok ? 'ok ' : 'NO '} ${label}: selezione durante ${r.during} · alla fine ${r.end}`);
};
const d = JSON.parse(await b.ev('JSON.stringify(__labDebug())'));
console.log(`pressione sulla carica 2 in ${d.c2.map(Math.round)}: sotto c'è ${await b.ev(`document.elementFromPoint(${d.c2[0]},${d.c2[1]})?.className`)}`);
// Carica 2 trascinata verso destra e in basso, fin sopra il pannello delle letture.
report('trascinamento di una carica', await drag(d.c2[0], d.c2[1], 260, 220));
await b.sleep(2500);
if (SHOT) writeFileSync(`${S}/pannello-dopo-trascinamento-${W}.png`, Buffer.from((await b.send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
// Vuoto in 3D: dall'alto a sinistra della scena verso il pannello.
const free = JSON.parse(await b.ev('JSON.stringify(__cursorDebug().free)'));
report('trascinamento del vuoto (3D)', await drag(free.left + 30, free.top + 40, 500, 500));
// Dopo: la selezione di testo funziona ancora (doppio clic sul titolo del laboratorio).
const t = JSON.parse(await b.ev(`JSON.stringify((()=>{const r=document.querySelector('#c04-title').getBoundingClientRect();return [r.left+20,r.top+r.height/2]})())`));
await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: t[0], y: t[1], button: 'left', clickCount: 2 });
await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: t[0], y: t[1], button: 'left', clickCount: 2 });
await b.sleep(200);
const after = await sel();
const ok = after !== '""';
if (!ok) problems++;
console.log(`${ok ? 'ok ' : 'NO '} dopo il trascinamento la selezione funziona: ${after}`);
console.log(`problemi: ${problems || 'nessuno'} · errori: ${b.logs.length ? b.logs : 'nessuno'}`);
b.close();
process.exit(0);
