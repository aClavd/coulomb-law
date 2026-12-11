// Testi nel loro spazio, in qualunque lingua (?lang=en in COULOMB_URL per l'inglese): pulsanti, voci
// <summary>, pannello delle letture (su telefono 4 colonne), indicatore di capitolo e selettore IT · EN,
// intro, HUD della mano (webcam finta), etichette del grafico del cap. 03. Per ogni elemento: il testo non
// esce dal suo riquadro (scrollWidth, righe del testo) né dalla finestra, e i vicini non si sovrappongono.
// In inglese anche: nessuna virgola decimale nel testo visibile, negli SVG e negli attributi letti.
// Con «shots <cartella>»: intro, cap. 01, cap. 03, laboratorio con «Più dettagli» aperto, cap. 05 con HUD
// (su telefono senza: riconoscimento spento), epilogo, Taratura con tutte le voci aperte, firma.
// Uso: node scripts/verify/textfit.mjs <out> <w> <h> [porta] [shots <cartella>]
globalThis.EXTRA_FLAGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
const { open, LANG, T, URL_DEV } = await import('./lib.mjs');
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9530)];
const SHOTS = process.argv[6] === 'shots' ? process.argv[7] : null;
if (SHOTS) (await import('node:fs')).mkdirSync(SHOTS, { recursive: true });
const MOBILE = W < 760;
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: MOBILE ? 2 : 1, mobile: MOBILE });
const shot = async (name) => {
  if (!SHOTS) return;
  const r = await b.send('Page.captureScreenshot', { format: 'png' });
  (await import('node:fs')).writeFileSync(`${SHOTS}/${LANG}-${name}-${W}.png`, Buffer.from(r.result.data, 'base64'));
};
const problems = [];
const report = (where, list) => {
  for (const p of list) problems.push(`${where}: ${p}`);
  console.log(`${where}: ${list.length ? list.join(' · ') : 'ok'}`);
};

// Nella pagina: misura gli elementi di `sel` visibili. `groups`: selettori i cui elementi non devono sovrapporsi tra loro.
const MEASURE = `((sel, groups) => {
  const out = []; const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && r.bottom > 0 && r.top < innerHeight; };
  const name = (e) => (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : e.tagName.toLowerCase()) + ' «' + e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40) + '»';
  for (const e of document.querySelectorAll(sel)) {
    // Il testo solo per i lettori di schermo (.sr-only, ritagliato a 1 px) non si vede: escluso.
    if (!vis(e) || !e.textContent.trim() || e.closest('.sr-only')) continue;
    const r = e.getBoundingClientRect();
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible') out.push(name(e) + ' tagliato (' + e.scrollWidth + ' > ' + e.clientWidth + ' px)');
    const rects = []; const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) { if (n.parentElement.closest('.sr-only')) continue; const rg = document.createRange(); rg.selectNodeContents(n); rects.push(...rg.getClientRects()); }
    for (const q of rects) {
      if (q.width < 1) continue;
      if (q.right > r.right + 1.5 || q.left < r.left - 1.5) { out.push(name(e) + ' esce dal riquadro di ' + Math.round(Math.max(q.right - r.right, r.left - q.left)) + ' px'); break; }
      if (q.right > innerWidth + 0.5 || q.left < -0.5) { out.push(name(e) + ' esce dalla finestra'); break; }
    }
  }
  const hit = (a, c) => a.left < c.right - 0.5 && a.right > c.left + 0.5 && a.top < c.bottom - 0.5 && a.bottom > c.top + 0.5;
  for (const g of groups) {
    const els = [...document.querySelectorAll(g)].filter(vis);
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
      if (hit(els[i].getBoundingClientRect(), els[j].getBoundingClientRect())) out.push(name(els[i]) + ' si sovrappone a ' + name(els[j]));
    }
  }
  if (document.documentElement.scrollWidth > innerWidth) out.push('scroll orizzontale: ' + document.documentElement.scrollWidth + ' px');
  return JSON.stringify(out);
})`;
const measure = async (sel, groups = []) => JSON.parse(await b.ev(`${MEASURE}(${JSON.stringify(sel)}, ${JSON.stringify(groups)})`));

// Virgole decimali (solo inglese): «1,5» sì, «19,404» no (migliaia).
const COMMAS = `(() => {
  const bad = /\\d,(?!\\d{3}(?!\\d))\\d/;
  const texts = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const p = n.parentElement; if (!p || p.closest('script, style, .tar-code, pre, code')) continue; if (bad.test(n.textContent)) texts.push(n.textContent.trim().slice(0, 80)); }
  for (const e of document.querySelectorAll('[aria-label], [aria-valuetext], [title]')) for (const a of ['aria-label', 'aria-valuetext', 'title']) { const v = e.getAttribute(a); if (v && bad.test(v)) texts.push(a + ': ' + v.slice(0, 80)); }
  return JSON.stringify([...new Set(texts)]);
})()`;
const commas = async (where) => { if (LANG !== 'en') return; report(`${where} · virgole decimali`, JSON.parse(await b.ev(COMMAS))); };

const BAR = '.chapter-indicator .ci-text, .chapter-indicator .lang-switch, .lang-btn, .readings-head span, .readings dt, .readings dd, .readings-note, .slow-light';
const BAR_GROUPS = ['.chapter-indicator .ci-text, .chapter-indicator .lang-switch', '.readings dt, .readings dd', '.readings-head span'];

console.log(`\n=== ${W}×${H} · ${LANG} ===`);
await b.send('Page.navigate', { url: URL_DEV });
await b.ready();
// Intro: le tre frasi, una alla volta; si misurano tutte mostrandole a turno.
report('intro', await measure('.intro-skip, .intro-enter, .lang-intro, .lang-intro .lang-btn, .intro-phrase', ['.intro-skip, .lang-intro, .intro-enter']));
for (let i = 0; i < 3; i++) {
  const r = JSON.parse(await b.ev(`JSON.stringify((() => { const p = document.querySelectorAll('.intro-phrase')[${i}]; const rg = document.createRange(); rg.selectNodeContents(p); const q = [...rg.getClientRects()]; return { lines: new Set(q.map(x => Math.round(x.top))).size, left: Math.min(...q.map(x => x.left)), right: Math.max(...q.map(x => x.right)) }; })())`));
  console.log(`  frase ${i + 1}: ${r.lines} righe, da ${Math.round(r.left)} a ${Math.round(r.right)} px`);
  if (r.left < 0 || r.right > W) problems.push(`intro: frase ${i + 1} fuori dalla finestra`);
}
await b.sleep(4500); // frasi e barra dell'intro
await shot('intro');
await b.enter();
await commas('titolo');

const sectionTop = (sel) => b.ev(`document.querySelector('${sel}').getBoundingClientRect().top + scrollY`);
const scrollTo = async (y, wait = 3500) => { await b.ev(`window.scrollTo(0, ${Math.max(0, Math.round(y))})`); await b.sleep(wait); };
const block = async (name) => b.ev(`(() => { const x = __sceneBlocks().find((b) => b.name.includes(${JSON.stringify(name)})); return (x.top - 0.7 * innerHeight + x.bottom - 0.3 * innerHeight) / 2; })()`);

// Indicatore e pannello in ogni capitolo (il nome cambia), con le cariche del capitolo.
for (const [id, label] of [['#cap-01', '01'], ['#cap-02', '02'], ['#cap-03', '03'], ['#cap-04', '04'], ['#cap-05', '05'], ['#epilogo', 'epilogo'], ['#taratura', 'taratura']]) {
  await scrollTo((await sectionTop(id)) + 0.4 * H, 2500);
  report(`fascia e pannello · ${label} («${await b.ev(`document.querySelector('.chapter-indicator .ci-text').textContent.trim().replace(/\\s+/g, ' ')`)}»)`, await measure(BAR, BAR_GROUPS));
}

// Cap. 01 e 03: schermate; grafico del cap. 03 (etichette e valori) nei tre passaggi.
await scrollTo(await block(T.ch01.h3More), 5000);
await shot('cap01');
for (const [i, tag] of [[1, '30'], [2, '15'], [3, '75']]) {
  const y = await b.ev(`(() => { const x = __sceneBlocks().filter((b) => b.name.includes('law-marker'))[${i - 1}]; return x ? (x.top - 0.7 * innerHeight + x.bottom - 0.3 * innerHeight) / 2 : null; })()`);
  if (y === null) { problems.push(`cap. 03: passaggio ${i} non trovato`); continue; }
  await scrollTo(y, 6000);
  report(`cap. 03 · ${tag} cm`, await measure('.law-graph text, .lg-readout, .lg-readout > span', ['.lg-readout > span']));
  await commas(`cap. 03 · ${tag} cm`);
  if (tag === '15') await shot('cap03');
}

// Laboratorio: pulsanti, «Più dettagli» aperto, messaggi più lunghi nel loro spazio.
await scrollTo((await sectionTop('#cap-04')) + 0.2 * H, 4000);
await b.ev(`document.querySelector('#lab-more').open = true`);
await b.sleep(800);
const LAB = '.lab-btn, .lab-more summary, .lab-panel label, .lab-range *, .lab-status, .lab-panel .how-link, .lab-panel h2';
report('laboratorio', await measure(LAB, ['.lab-btn', '.lab-range > *']));
await commas('laboratorio');
const longest = [T.lab.msgAway, T.lab.msgFast, T.lab.msgTouchSplit.replace('{q}', '+0.55 µC')].sort((a, c) => c.length - a.length)[0];
await b.ev(`(() => { const s = document.querySelector('[data-lab=status]'); window.__st = s.textContent; s.textContent = ${JSON.stringify(longest)}; })()`);
report('laboratorio · messaggio più lungo', await measure('.lab-status', []));
await b.ev(`document.querySelector('[data-lab=status]').textContent = window.__st`);
await scrollTo((await sectionTop('#cap-04')) + 0.2 * H, 1500);
// La colonna del laboratorio con «Più dettagli» aperto: in cima la colonna, in basso i pulsanti.
await b.ev(`document.querySelector('#lab-more').scrollIntoView({ block: 'start' })`);
await b.sleep(3000);
await shot('lab-dettagli');

// Cap. 05: HUD con la webcam finta (solo desktop), le scritte più lunghe una per una.
await scrollTo((await sectionTop('#cap-05')) + 0.3 * H, 3000);
report('cap. 05', await measure('.btn-bracket, [data-hand], .hand-camera *, .lab-range > *', ['.btn-bracket, [data-hand=recal], .hand-camera']));
await commas('cap. 05');
if (!MOBILE) {
  await b.ev(`document.querySelector('[data-hand=start]').click()`);
  const ok = await b.waitFor(`__handDebug().phase === 'calibrating'`, 30000, 300);
  if (!ok) problems.push('cap. 05: calibrazione non partita con la webcam finta');
  await b.sleep(1500);
  const hudTexts = Object.entries(T.hand).filter(([k]) => k.startsWith('hud') && !['hudThumb', 'hudIndex', 'hudClosed', 'hudOpen', 'hudClosedOk', 'hudOpenOk'].includes(k)).map(([, v]) => v.replace('{p}', '100').replace('{r}', '50.0').replace('{a}', '1.40'));
  hudTexts.push(T.hand.retry);
  const hudBad = [];
  for (const t of hudTexts) {
    const r = JSON.parse(await b.ev(`(() => { const l = document.querySelector('.hud-line'); l.textContent = ${JSON.stringify(t)}; return ${MEASURE}('.hud-line', []); })()`));
    hudBad.push(...r);
  }
  // Tacche della barra: le scritte «· OK», le più lunghe, non si sovrappongono e restano nell'HUD.
  const cal = JSON.parse(await b.ev(`(() => { const c = document.querySelector('[data-c=closed]'), o = document.querySelector('[data-c=open]'); const keep = [c.textContent, o.textContent];
    c.textContent = ${JSON.stringify(T.hand.hudClosedOk)}; o.textContent = ${JSON.stringify(T.hand.hudOpenOk)};
    const a = c.getBoundingClientRect(), d = o.getBoundingClientRect(), h = document.querySelector('.hand-hud').getBoundingClientRect();
    const res = { overlap: a.right > d.left - 2, outside: a.left < h.left || d.right > h.right, gap: Math.round(d.left - a.right), right: Math.round(h.right - d.right) };
    c.textContent = keep[0]; o.textContent = keep[1]; return JSON.stringify(res); })()`));
  if (cal.overlap) hudBad.push(`tacche «${T.hand.hudClosedOk}» e «${T.hand.hudOpenOk}» si sovrappongono`);
  if (cal.outside) hudBad.push('tacche fuori dall\'HUD');
  report(`HUD (${hudTexts.length} scritte; tacche: ${cal.gap} px tra le due, ${cal.right} px dal bordo)`, hudBad);
  await b.sleep(1200);
  await shot('cap05-hud');
} else await shot('cap05');

// Epilogo e Taratura (tutte le voci aperte), firma in fondo.
await scrollTo((await sectionTop('#epilogo')) + 0.25 * H, 4000);
report('epilogo', await measure('#epilogo dt, #epilogo dd, #epilogo .how-link', ['#epilogo dt, #epilogo dd']));
await commas('epilogo');
await shot('epilogo');
await b.ev(`document.querySelectorAll('#taratura details').forEach((d) => (d.open = true))`);
await b.sleep(800);
const tarTop = await sectionTop('#taratura');
const end = await b.ev('document.documentElement.scrollHeight - innerHeight');
let k = 0;
for (let y = tarTop - 0.15 * H; y < end + H * 0.5; y += H * 0.85) {
  await scrollTo(Math.min(y, end), 2500);
  report(`Taratura · ${++k}`, await measure('#taratura summary, #taratura .tar-code-file, .site-foot *', ['.site-foot > *']));
  await shot(`taratura-${k}`);
  if (y >= end) break;
}
await commas('Taratura');
await scrollTo(end, 2500);
report('firma', await measure('.site-foot, .site-foot *', []));
await shot('firma');

console.log(`\nproblemi: ${problems.length ? '\n  ' + problems.join('\n  ') : 'nessuno'}`);
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close();
process.exit(problems.length ? 1 : 0);
