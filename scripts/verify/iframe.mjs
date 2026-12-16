// Modo anteprima (?anteprima=1, src/preview.ts): il sito da solo e dentro l'iframe di una pagina di un'altra origine.
// Uso: node scripts/verify/iframe.mjs <out> <w> <h> [porta CDP] [porta della pagina esterna]
// La pagina esterna (un portfolio finto, servita dallo script su 127.0.0.1: origine diversa da localhost) ha
// l'iframe in mezzo, con spazio sopra e sotto per vedere se la rotella passa dall'iframe alla pagina.
// Attributi dell'iframe come nel portfolio: allow vuoto (niente fotocamera), sandbox con solo script e stessa origine.
import { createServer } from 'node:http';
const [S, W, H, PORT, HOST_PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9690), +(process.argv[6] ?? 5298)];
// L'iframe di un'altra origine nello stesso processo: così CDP legge la sua pagina con Page.createIsolatedWorld.
globalThis.EXTRA_FLAGS = ['--disable-site-isolation-trials'];
const { open, T, URL_DEV } = await import('./lib.mjs');
const site = new URL(URL_DEV);
site.searchParams.set('anteprima', '1');
const SITE = site.href;
const HOST_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>portfolio finto</title>
<style>body{margin:0;font:16px sans-serif;background:#eee}.pad{height:900px}iframe{display:block;width:min(1100px,calc(100% - 20px));height:min(700px,80vh);border:0;margin:0 auto}</style></head>
<body><div class="pad"></div><iframe id="f" src="${SITE}" title="Coulomb LAW" allow="" sandbox="allow-scripts allow-same-origin"></iframe><div class="pad"></div></body></html>`;
const host = createServer((_, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(HOST_PAGE); });
await new Promise((r) => host.listen(HOST_PORT, '127.0.0.1', r));
const HOST = `http://127.0.0.1:${HOST_PORT}/`;
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok ' : 'NO '} ${what}`); if (!ok) fails++; };
/**
 * Errori della console. Gli avvisi «plateau stretti» dipendono solo dall'altezza della finestra (sotto ~650 px
 * alcuni blocchi sono troppo vicini, anche senza anteprima): si stampano a parte, non contano come errori.
 */
const consoleCheck = (logs, where) => {
  const tight = logs.filter((l) => l.includes('plateau stretti'));
  const rest = logs.filter((l) => !l.includes('plateau stretti'));
  check(rest.length === 0, `${where}: errori ${rest.length ? rest.join(' / ') : 'nessuno'}`);
  if (tight.length) console.log(`    ${where}: ${tight.length} avvisi «plateau stretti» (${tight[0].match(/finestra [^)]*/)?.[0]}): altezza bassa per il ritmo dei blocchi`);
};

// Webcam, audio e MediaPipe: contati dalla pagina stessa, prima di ogni altro script.
const SPY = `(() => {
  window.__spy = { gum: 0, audio: 0 };
  const md = navigator.mediaDevices;
  if (md) md.getUserMedia = () => { window.__spy.gum++; return Promise.reject(new DOMException('spia', 'NotAllowedError')); };
  for (const k of ['AudioContext', 'webkitAudioContext']) if (window[k]) { const A = window[k]; window[k] = function (...a) { window.__spy.audio++; return new A(...a); }; }
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { if (!(this instanceof HTMLVideoElement)) window.__spy.audio++; return play.call(this); };
})()`;

// 1. Il sito da solo con ?anteprima=1
{
  const b = await open(S, Math.max(W, 500), H + 200, PORT);
  await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
  const reqs = [];
  b.on('Network.requestWillBeSent', (p) => reqs.push(p.request.url));
  await b.send('Network.enable');
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: SPY });
  await b.send('Page.navigate', { url: SITE });
  await b.waitFor(`typeof __sceneBlocks === 'function' && document.querySelector('canvas')`, 40000);
  check(await b.waitFor(`document.querySelector('#app').style.visibility === ''`, 20000), 'testo visibile dopo il salto');
  const s = JSON.parse(await b.ev(`JSON.stringify(__sceneShown())`));
  check(s.q2Visible > 0.99 && Math.abs(s.q2 - 2) < 0.01, `due cariche già in scena (q1 ${s.q1.toFixed(2)}, q2 ${s.q2.toFixed(2)}, q2 visibile ${s.q2Visible.toFixed(2)})`);
  check(!(await b.ev(`!!document.querySelector('.intro')`)), 'niente intro');
  check(!(await b.ev(`document.documentElement.classList.contains('lenis')`)), 'niente Lenis');
  const blocks = JSON.parse(await b.ev(`JSON.stringify(__sceneBlocks())`));
  const first = blocks[blocks.findIndex((x) => x.name.includes(T.ch02.title))];
  // Tratto in cui il blocco si legge (testo tra il 30% e il 70% della finestra: la scena è ferma sul suo stato).
  const [from, to] = [Math.round(first.top - 0.7 * H), Math.round(first.bottom - 0.3 * H)];
  const y = await b.ev('Math.round(scrollY)');
  check(y >= from && y <= to, `parte dal primo blocco del capitolo 02 (scroll ${y}, tratto del blocco ${from}–${to}, centro ${Math.round((from + to) / 2)})`);
  const ext = JSON.parse(await b.ev(`JSON.stringify([...document.querySelectorAll('a[href^="http"]')].map(a => [a.href, a.target]))`));
  check(ext.length > 0 && ext.every(([, t]) => t === '_blank'), `link esterni in una scheda nuova (${ext.length})`);
  // Fino in fondo con la rotella, passando dal capitolo 05.
  const top5 = await b.ev(`document.querySelector('#cap-05').getBoundingClientRect().top + scrollY`);
  await b.ev(`window.scrollTo(0, ${top5 + H * 0.3})`); await b.sleep(1500);
  const hand = JSON.parse(await b.ev(`JSON.stringify({ btn: document.querySelector('#cap-05 [data-hand=start]').hidden, line: document.querySelector('#cap-05 [data-hand=privacy]').textContent, href: document.querySelector('#cap-05 [data-hand=privacy] a')?.href, target: document.querySelector('#cap-05 [data-hand=privacy] a')?.target })`));
  check(hand.btn, 'capitolo 05: nessun pulsante della webcam');
  check(!!hand.href && !hand.href.includes('anteprima') && hand.href.endsWith('#cap-05') && hand.target === '_blank', `capitolo 05: «${hand.line}» → ${hand.href}`);
  for (let i = 0; i < 400 && (await b.ev('scrollY + innerHeight < document.documentElement.scrollHeight - 2')); i++) {
    await b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 2, deltaX: 0, deltaY: 400 });
    await b.sleep(40);
  }
  check(await b.ev('scrollY + innerHeight >= document.documentElement.scrollHeight - 2'), 'in fondo con la rotella');
  const spy = JSON.parse(await b.ev('JSON.stringify(window.__spy)'));
  check(spy.gum === 0 && spy.audio === 0, `webcam chiesta ${spy.gum} volte, audio ${spy.audio}`);
  const mp = reqs.filter((u) => /mediapipe|vision_bundle|tasks-vision/.test(u));
  check(mp.length === 0, `file di MediaPipe scaricati: ${mp.length}`);
  consoleCheck(b.logs, 'sito');
  b.close();
}

// 2. Dentro l'iframe di una pagina di un'altra origine
{
  const b = await open(S, Math.max(W, 500), H + 200, PORT + 1);
  await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
  await b.send('Page.navigate', { url: HOST });
  await b.sleep(500);
  // Contesto JavaScript dell'iframe (mondo isolato: stesso DOM, niente agganci della pagina).
  let ctx = null;
  for (let i = 0; i < 100 && !ctx; i++) {
    const tree = (await b.send('Page.getFrameTree')).result.frameTree;
    const child = tree.childFrames?.find((f) => f.frame.url.startsWith(site.origin));
    if (child) ctx = (await b.send('Page.createIsolatedWorld', { frameId: child.frame.id, worldName: 'verifica' })).result.executionContextId;
    else await b.sleep(200);
  }
  check(!!ctx, 'iframe caricato');
  const inFrame = async (expr) => (await b.send('Runtime.evaluate', { expression: expr, contextId: ctx, returnByValue: true })).result.result?.value;
  for (let i = 0; i < 200 && (await inFrame(`document.querySelector('#app')?.style.visibility`)) !== ''; i++) await b.sleep(200);
  const frameRect = JSON.parse(await b.ev(`JSON.stringify((() => { const f = document.getElementById('f'); window.scrollTo(0, f.offsetTop - 60); const r = f.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; })())`));
  // Un attimo perché la pagina esterna sia ferma: il primo evento della rotella va all'iframe.
  await b.sleep(1000);
  const y0 = await inFrame('Math.round(scrollY)');
  const p0 = await b.ev('Math.round(scrollY)');
  check(y0 > 0, `iframe sul primo blocco del capitolo 02 (scroll ${y0})`);
  check((await inFrame(`!document.querySelector('.intro') && !document.documentElement.classList.contains('lenis')`)) === true, 'iframe: niente intro, niente Lenis');
  const wheel = async (dy, n) => { for (let i = 0; i < n; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: frameRect.x, y: frameRect.y, deltaX: 0, deltaY: dy }); await b.sleep(60); } await b.sleep(400); };
  await wheel(300, 4);
  const y1 = await inFrame('Math.round(scrollY)');
  const p1 = await b.ev('Math.round(scrollY)');
  check(y1 > y0 + 600 && p1 === p0, `rotella sull'iframe: scorre l'iframe (${y0} → ${y1}), la pagina esterna resta ferma (${p0} → ${p1})`);
  // In fondo all'iframe la rotella passa alla pagina esterna, in cima anche.
  await inFrame('window.scrollTo(0, document.documentElement.scrollHeight)'); await b.sleep(300);
  await wheel(200, 3);
  const p2 = await b.ev('Math.round(scrollY)');
  check(p2 > p1, `in fondo all'iframe la rotella scorre la pagina esterna (${p1} → ${p2})`);
  await b.ev(`window.scrollTo(0, document.getElementById('f').offsetTop - 60)`); await inFrame('window.scrollTo(0, 0)'); await b.sleep(300);
  const p3 = await b.ev('Math.round(scrollY)');
  await wheel(-200, 3);
  const p4 = await b.ev('Math.round(scrollY)');
  check(p4 < p3, `in cima all'iframe la rotella scorre la pagina esterna (${p3} → ${p4})`);
  consoleCheck(b.logs, 'iframe');
  b.close();
}
host.close();
console.log(fails ? `${fails} controlli non passati` : 'tutto ok');
process.exit(fails ? 1 : 0);
