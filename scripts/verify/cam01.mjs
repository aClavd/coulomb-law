import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9380)];
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
await b.send('Page.navigate', { url: URL_DEV });
await b.sleep(3500);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2000);
const r = JSON.parse(await b.ev(`JSON.stringify((()=>{
  const bl = __sceneBlocks().slice(0, 5);
  const bands = bl.map(x => ({name: x.name, from: x.top - 0.7*innerHeight, to: x.bottom - 0.3*innerHeight}));
  const end = bands[4].to;
  const rows = []; let prev = null, segStart = 0;
  const camAt = y => { const g = __sceneGeometryFor(__sceneTargetAt(y)); return g.dist.toFixed(4) + '/' + g.offX.toFixed(1); };
  // tratti di scroll in cui la camera si muove
  const moving = [];
  for (let y = 0; y <= end; y += 10) {
    const c = camAt(y);
    if (prev !== null && c !== prev) { if (!moving.length || moving.at(-1)[1] < y - 10) moving.push([y - 10, y]); else moving.at(-1)[1] = y; }
    prev = c;
  }
  // dentro ogni banda la camera deve essere identica in ogni punto (dal primo all'ultimo px)
  const inBand = bands.filter(bd => { const ref = camAt((bd.from+bd.to)/2); for (let y = bd.from + 0.5; y <= bd.to - 0.5; y += 5) if (camAt(y) !== ref) return true; return false; }).map(bd => bd.name);
  const pct = bl.map(x => { const y = (x.top - 0.7*innerHeight + x.bottom - 0.3*innerHeight)/2; return x.name + ': ' + (__sceneGeometryFor(__sceneTargetAt(y)).pairFraction*100).toFixed(1) + '%'; });
  return { bands: bands.map(bd => bd.name + ' ' + Math.round(bd.from) + '–' + Math.round(bd.to)), moving: moving.map(m => m.map(Math.round).join('–')), inBand, pct };
})())`));
console.log(`\n=== ${W}×${H} ===`);
console.log('bande di lettura:', r.bands.join(' | '));
console.log('camera in movimento negli intervalli:', r.moving.join(', '));
console.log('camera che si muove durante una lettura:', r.inBand.length ? r.inBand : 'mai');
console.log('carica / coppia (% larghezza) a metà blocco:', r.pct.join(' | '));
for (const name of ['riempie', 'Più carica', 'Il segno']) {
  const y = await b.ev(`(()=>{const x=__sceneBlocks().find(b=>b.name.includes(${JSON.stringify(name)}));return (x.top-0.7*innerHeight+x.bottom-0.3*innerHeight)/2})()`);
  await b.ev(`window.scrollTo(0, ${y})`); await b.sleep(6000);
  console.log(`  mostrato «${name}»: ${(JSON.parse(await b.ev('JSON.stringify(__sceneGeometry())')).pairFraction * 100).toFixed(1)}%`);
  if (name === 'Più carica') await b.shot(`c01-${W}`);
}
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close();
