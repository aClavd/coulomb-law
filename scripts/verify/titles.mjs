import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT, RM] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9500), process.argv[6] === 'reduce'];
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
if (RM) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await b.send('Page.navigate', { url: URL_DEV });
await b.sleep(3500);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2000);
console.log(`\n=== ${W}×${H}${RM ? ' riduci movimento' : ''} ===`);
for (const id of ['c01-title', 'c02-title', 'c03-title', 'c04-title']) {
  const info = JSON.parse(await b.ev(`JSON.stringify((()=>{const h=document.getElementById('${id}');return {text:h.textContent, words:h.querySelectorAll('.title-word').length, top:h.getBoundingClientRect().top+scrollY}})())`));
  // il titolo entra nel punto che fa scattare la comparsa (top all'85% della finestra)
  await b.ev(`window.scrollTo(0, ${info.top - H * 0.8})`);
  const t0 = Date.now(); const series = [];
  for (let k = 0; k < 14; k++) {
    series.push(JSON.parse(await b.ev(`JSON.stringify([...document.getElementById('${id}').querySelectorAll('.title-word')].map(w=>{const cs=getComputedStyle(w);const m=new DOMMatrixReadOnly(cs.transform==='none'?undefined:cs.transform);return {o:+(+cs.opacity).toFixed(2), y:+m.m42.toFixed(1), s:+m.a.toFixed(3), blur:cs.filter}}))`)).concat([{ t: Date.now() - t0 }]));
    await b.sleep(60);
  }
  await b.sleep(1500);
  const end = JSON.parse(await b.ev(`JSON.stringify([...document.getElementById('${id}').querySelectorAll('.title-word')].map(w=>{const cs=getComputedStyle(w);return {o:+cs.opacity, t:cs.transform, f:cs.filter}}))`));
  // primo istante in cui ogni parola ha opacità > 0.02: dà l'intervallo tra le parole
  const firstSeen = end.map((_, i) => series.find((f) => f[i].o > 0.02)?.at(-1).t ?? null);
  const maxY = Math.max(...series.flatMap((f) => f.slice(0, -1).map((w) => w.y)));
  const minY = Math.min(...series.flatMap((f) => f.slice(0, -1).map((w) => w.y)));
  const scales = new Set(series.flatMap((f) => f.slice(0, -1).map((w) => w.s)));
  const blurs = series.flatMap((f) => f.slice(0, -1).map((w) => w.blur)).filter((x) => x !== 'none');
  console.log(`«${info.text}» (${info.words} parole): all'inizio ${JSON.stringify(series[0].slice(0, 2).map(({ o, y, blur }) => ({ o, y, blur })))} · salita da ${maxY} a ${minY} px · scala sempre 1: ${[...scales].every((s) => s === 1)} · prima comparsa delle parole a ${firstSeen.join(', ')} ms · fine: tutte visibili ${end.every((w) => w.o === 1)}, filtri tolti ${end.every((w) => w.f === 'none')}, sfocatura vista ${blurs.length ? 'sì' : 'no'}`);
  if (id === 'c02-title') { await b.ev(`window.scrollTo(0, ${info.top - H * 0.8})`); }
}
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close();
