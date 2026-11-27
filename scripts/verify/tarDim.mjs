// Taratura su mobile con tutte le voci aperte: quanta parte luminosa della scena sta sotto le righe di testo,
// per alcuni valori di dim del blocco della Taratura (data-scene-mobile di .tar-head).
// «Luminoso» = un pixel della scena su cui il colore della riga avrebbe contrasto < 4,5:1 (WCAG AA).
// Uso: node scripts/verify/tarDim.mjs <larghezza> <altezza> [porta CDP] [dim,dim,…]
import { open, OUT, URL_DEV } from './lib.mjs';
const [W, H, PORT] = [+process.argv[2], +process.argv[3], +(process.argv[4] ?? 9491)];
const DIMS = (process.argv[5] ?? '0.8,0.85,0.9,0.95').split(',').map(Number);
const b = await open(OUT, W, H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
await b.send('Page.navigate', { url: URL_DEV });
await b.ready();
await b.enter();
await b.ev(`document.querySelectorAll('#taratura details').forEach(d => d.open = true)`);
await b.sleep(500);
const head = await b.ev(`document.querySelector('.tar-head h2').getBoundingClientRect().top + scrollY`);
const end = await b.ev('document.documentElement.scrollHeight - innerHeight');
// Da quando il titolo della Taratura è nella banda di lettura (70% della finestra) alla fine della pagina.
const from = Math.round(head - 0.7 * H);
const analyse = `(async (shot) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + shot; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, c.width, c.height).data; const s = c.width / innerWidth;
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 };
  const L = (r, gg, bb) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(bb);
  const out = [];
  for (const { rect, color } of window.__tarLines) {
    if (rect.bottom < 0 || rect.top > innerHeight) continue;
    const m = color.match(/[\\d.]+/g).map(Number); const Lt = L(m[0], m[1], m[2]);
    const maxBg = (Lt + 0.05) / 4.5 - 0.05; // sfondo più chiaro di così: contrasto < 4,5
    let n = 0, bright = 0, peak = 0;
    for (let y = Math.max(0, Math.floor(rect.top * s)); y < Math.min(c.height, rect.bottom * s); y++)
      for (let x = Math.max(0, Math.floor(rect.left * s)); x < Math.min(c.width, rect.right * s); x++) {
        const i = 4 * (y * c.width + x); const l = L(px[i], px[i + 1], px[i + 2]); n++; if (l > maxBg) bright++; if (l > peak) peak = l;
      }
    out.push({ y: Math.round(rect.top), frac: bright / Math.max(1, n), peak });
  }
  return JSON.stringify(out);
})`;
// Righe di testo (riquadri delle righe dei nodi di testo) della Taratura, nella posizione attuale.
const collect = `(() => { const lines = []; const w = document.createTreeWalker(document.querySelector('#taratura'), NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { if (!n.textContent.trim()) continue; const r = document.createRange(); r.selectNodeContents(n);
    const color = getComputedStyle(n.parentElement).color; for (const q of r.getClientRects()) if (q.width > 1) lines.push({ rect: { top: q.top, bottom: q.bottom, left: q.left, right: q.right }, color }); }
  // Le righe sotto la barra delle letture o l'indicatore di capitolo non si leggono comunque: escluse.
  const ui = [...document.querySelectorAll('.readings, .chapter-indicator')].map((e) => e.getBoundingClientRect());
  window.__tarLines = lines.filter(({ rect: q }) => !ui.some((u) => q.top < u.bottom && q.bottom > u.top && q.left < u.right && q.right > u.left));
  return window.__tarLines.length })()`;
// Per la schermata della sola scena: via il testo e l'interfaccia sopra il canvas (lo spazio resta).
const HIDE = '#taratura, .readings, .chapter-indicator, .arrow-labels, .slow-light';
for (const dim of DIMS) {
  // Il director rilegge data-scene-mobile a ogni refresh di ScrollTrigger (lo fa anche il toggle di una voce).
  await b.ev(`(() => { document.querySelector('.tar-head').dataset.sceneMobile = JSON.stringify({ dim: ${dim} }); const d = document.querySelector('#tar-firma'); d.open = false; d.open = true; })()`);
  await b.sleep(400);
  let worst = { frac: 0 }, lines = 0, over = 0, peak = 0;
  for (let y = from; y <= end; y += Math.round(H / 4)) {
    await b.ev(`window.scrollTo(0, ${y})`);
    await b.sleep(1800); // smorzamento della scena
    await b.ev(collect);
    await b.ev(`document.querySelectorAll('${HIDE}').forEach((e) => (e.style.visibility = 'hidden'))`);
    await b.sleep(80);
    const r = await b.send('Page.captureScreenshot', { format: 'png' });
    await b.ev(`document.querySelectorAll('${HIDE}').forEach((e) => (e.style.visibility = ''))`);
    const res = JSON.parse(await b.ev(`${analyse}(${JSON.stringify(r.result.data)})`));
    for (const l of res) { lines++; if (l.frac > 0.02) over++; if (l.frac > worst.frac) worst = { ...l, scroll: y }; peak = Math.max(peak, l.peak); }
  }
  const dimNow = await b.ev(`typeof __sceneTargetAt === 'function' ? __sceneTargetAt(scrollY).dim : null`);
  console.log(`dim ${dim} (bersaglio in fondo ${dimNow}): ${lines} righe misurate · con più del 2% di pixel luminosi: ${over} · peggiore ${(100 * worst.frac).toFixed(1)}% (scroll ${worst.scroll}, riga a y ${worst.y}) · luminanza massima sotto una riga ${peak.toFixed(3)}`);
}
console.log(`errori: ${b.logs.length ? b.logs : 'nessuno'}`);
b.close(); process.exit(0);
