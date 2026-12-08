// Glifi speciali (pedici, apici, ∝, ≈, →, ≤, ≥, ∞, greco) in tutto il sito: per ogni elemento che li
// contiene, i caratteri che Chrome usa davvero (CSS.getPlatformFontsForNode). Devono essere solo i nostri
// (Inter, IBM Plex Mono e, per alcuni segni, Noto Sans Mono / Noto Sans Math da src/fonts), mai un
// carattere di sistema. Più posizioni di scroll (il pannello cambia), Taratura e «Più dettagli» aperti.
// Anche tutte le righe dei blocchi di codice (<code> ha «monospace» dal foglio del browser).
// Uso: node scripts/verify/glyphs.mjs <out> <w> <h> [porta]
import { open, OUT, URL_DEV } from './lib.mjs';
const [, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9474)];
const b = await open(OUT, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
await b.send('Page.navigate', { url: URL_DEV });
await b.ready();
await b.enter();
await b.send('DOM.enable');
await b.send('CSS.enable');
const SPECIAL = '[\\u0370-\\u03FF\\u2070-\\u209F\\u2190-\\u21FF\\u2200-\\u22FF]';
const OURS = /^(Inter|IBM Plex Mono|Noto Sans Mono|Noto Sans Math)/;
const bad = new Map();
const seen = new Set();
let checked = 0;
const scan = async (label) => {
  await b.ev('document.fonts.ready');
  const n = await b.ev(`(()=>{let i=0;document.querySelectorAll('[data-gl]').forEach(e=>e.removeAttribute('data-gl'));
    const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    for(let t;(t=w.nextNode());){if(!/${SPECIAL}/.test(t.textContent))continue;const e=t.parentElement;if(!e||!e.getClientRects().length)continue;e.setAttribute('data-gl',String(i++))}
    // Blocchi di codice (Taratura, «Il codice»): tutte le righe, anche senza segni speciali.
    document.querySelectorAll('pre .cl').forEach(e=>{if(e.getClientRects().length&&!e.hasAttribute('data-gl'))e.setAttribute('data-gl',String(i++))});
    return i})()`);
  const { result: { root } } = await b.send('DOM.getDocument', { depth: 0 });
  const { result: { nodeIds } } = await b.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-gl]' });
  for (const id of nodeIds) {
    const r = await b.send('CSS.getPlatformFontsForNode', { nodeId: id });
    const fonts = r.result?.fonts ?? [];
    const { result: { node } } = await b.send('DOM.describeNode', { nodeId: id });
    const text = (await b.send('DOM.getOuterHTML', { nodeId: id })).result.outerHTML.replace(/<[^>]+>/g, '').trim().slice(0, 60);
    checked++;
    for (const f of fonts) {
      seen.add(`${f.familyName}${f.isCustomFont ? '' : ' (sistema)'}`);
      if (!f.isCustomFont || !OURS.test(f.familyName)) bad.set(`${f.familyName} · ${node.localName} «${text}»`, label);
    }
  }
  console.log(`${label}: ${n} elementi con segni speciali`);
};
const to = async (sel, frac = 0.3) => { await b.ev(`window.scrollTo(0, document.querySelector('${sel}').getBoundingClientRect().top + scrollY - innerHeight * ${frac})`); await b.sleep(2500); };
await to('#c01-title'); await scan('cap. 01');
await to('#cap-02'); await scan('cap. 02');
await to('.law-graph', 0.35); await scan('cap. 03');
const lab = await b.ev(`document.querySelector('#cap-04').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${lab + H * 0.3})`); await b.sleep(2500);
await b.ev(`document.querySelector('.lab-more') && (document.querySelector('.lab-more').open = true)`); await b.sleep(300);
await scan('laboratorio');
await to('#cap-05'); await scan('cap. 05');
await to('#ep-title'); await scan('epilogo');
await b.ev(`document.querySelectorAll('#taratura details').forEach(d => d.open = true)`); await b.sleep(300);
await to('#tar-modello', 0.1); await scan('Taratura');
console.log(`caratteri usati: ${[...seen].sort().join(' · ')}`);
console.log(`elementi controllati: ${checked} · con caratteri di sistema o non nostri: ${bad.size ? '' : 'nessuno'}`);
for (const [k, where] of bad) console.log(`  NO ${where}: ${k}`);
console.log(`errori: ${b.logs.length ? b.logs : 'nessuno'}`);
b.close();
process.exit(0);
