// Solo il laboratorio (?anteprima=laboratorio, src/lab/labOnly.ts): da solo, alla misura data, e dentro l'iframe
// (della stessa misura) di un portfolio finto su un'altra origine, con gli attributi del portfolio.
// Uso: node scripts/verify/labonly.mjs <out> <w> <h> [porta CDP] [porta della pagina esterna]
// Misure del portfolio: 864×540, 768×480, 1100×690. Schermata in <out>/labonly-<w>x<h>.png.
import { createServer } from 'node:http';
const [S, W, H, PORT, HOST_PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9750), +(process.argv[6] ?? 5297)];
// L'iframe di un'altra origine nello stesso processo: CDP ne legge la pagina (contesto principale).
globalThis.EXTRA_FLAGS = ['--disable-site-isolation-trials'];
const { open, URL_DEV } = await import('./lib.mjs');
const site = new URL(URL_DEV);
site.searchParams.set('anteprima', 'laboratorio');
const SITE = site.href;
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok ' : 'NO '} ${what}`); if (!ok) fails++; };

// Webcam e MediaPipe: contati dalla pagina stessa, prima di ogni altro script.
const SPY = `(() => { window.__spy = { gum: 0 }; const md = navigator.mediaDevices;
  if (md) md.getUserMedia = () => { window.__spy.gum++; return Promise.reject(new DOMException('spia', 'NotAllowedError')); }; })()`;

/** Pressione, spostamento in passi e rilascio del mouse (CDP). */
const drag = async (b, x0, y0, dx, dy) => {
  await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 });
  await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 10; i++) {
    await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (dx * i) / 10, y: y0 + (dy * i) / 10, button: 'left', buttons: 1 });
    await b.sleep(30);
  }
  await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x0 + dx, y: y0 + dy, button: 'left', buttons: 0, clickCount: 1 });
};

// 1. Da solo, finestra W×H
{
  const b = await open(S, Math.max(W, 500), H + 200, PORT);
  await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  const reqs = [];
  b.on('Network.requestWillBeSent', (p) => reqs.push(p.request.url));
  await b.send('Network.enable');
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: SPY });
  await b.send('Page.navigate', { url: SITE });
  check(await b.waitFor(`typeof __labOnly === 'function' && __labOnly().ready`, 40000), 'pronto');
  await b.sleep(2000);

  const dom = JSON.parse(await b.ev(`JSON.stringify({
    app: [...document.querySelector('#app').children].map((e) => e.id || e.className),
    others: ['.intro', '.chapter-indicator', '.slow-light', '.lang-bar', '.title-screen', '#cap-01', '#cap-02', '#cap-03', '#cap-05', '.epilogue', '#taratura', 'video']
      .filter((s) => document.querySelector(s)),
  })`));
  check(dom.app.length === 1 && dom.app[0] === 'cap-04', `nella pagina solo il capitolo 04 (${dom.app.join(', ')})`);
  check(dom.others.length === 0, `niente intro, altri capitoli, indicatore, nota, lingua, webcam (${dom.others.join(', ') || 'nessuno'})`);
  // Testo visibile fuori da letture, slider e pulsanti (i nomi delle etichette delle frecce sono della scena).
  const texts = JSON.parse(await b.ev(`JSON.stringify((() => {
    const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode, el = n.parentElement, t = n.textContent.trim();
      if (!t || !el || el.closest('.sr-only, script, style, .readings, .lab-controls, .lab-buttons, .arrow-labels')) continue;
      if (el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden') out.push(t.slice(0, 40));
    }
    return out;
  })())`));
  check(texts.length === 0, `nessun testo visibile oltre letture, slider e pulsanti (${texts.join(' | ') || 'nessuno'})`);

  const lay = JSON.parse(await b.ev(`JSON.stringify((() => {
    const R = (e) => e.getBoundingClientRect();
    const rows = [...document.querySelectorAll('.readings-row')].map(R), ranges = [...document.querySelectorAll('.lab-range')].map(R);
    const btns = [...document.querySelectorAll('.lab-btn')].map(R), panel = R(document.querySelector('.lab-panel'));
    const L = __labDebug();
    return {
      sh: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth,
      rowTops: rows.map((r) => Math.round(r.top)), rangeTops: ranges.map((r) => Math.round(r.top)),
      readingsBottom: Math.round(R(document.querySelector('.readings')).bottom), controlsTop: Math.round(ranges[0].top),
      btnsBottom: Math.round(Math.max(...btns.map((r) => r.bottom))), btnsRight: Math.round(Math.max(...btns.map((r) => r.right))),
      panelTop: Math.round(panel.top), cBottom: Math.round(Math.max(L.c1[1] + L.r[0], L.c2[1] + L.r[1])),
      cTop: Math.round(Math.min(L.c1[1] - L.r[0], L.c2[1] - L.r[1])),
      cX: [Math.round(Math.min(L.c1[0] - L.r[0], L.c2[0] - L.r[1])), Math.round(Math.max(L.c1[0] + L.r[0], L.c2[0] + L.r[1]))],
    };
  })())`));
  check(lay.sh <= H && lay.sw <= W, `nessuno scroll (pagina ${lay.sw}×${lay.sh})`);
  check(new Set(lay.rowTops).size === 1 && lay.rowTops.length === 4, `letture in una riga: q₁, q₂, r, F (${lay.rowTops.join(', ')})`);
  check(new Set(lay.rangeTops).size === 1 && lay.rangeTops.length === 3 && lay.readingsBottom <= lay.controlsTop, `sotto, i tre slider in fila (${lay.rangeTops.join(', ')})`);
  check(lay.btnsBottom <= H && lay.btnsRight <= W, `pulsanti dentro la finestra (fondo ${lay.btnsBottom}, destra ${lay.btnsRight})`);
  check(lay.cBottom < lay.panelTop && lay.cTop >= 0 && lay.cX[0] >= 0 && lay.cX[1] <= W, `cariche sopra le letture (da ${lay.cTop} a ${lay.cBottom}, fascia da ${lay.panelTop})`);

  // Rotella: la pagina resta ferma.
  for (let i = 0; i < 5; i++) await b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 3, deltaX: 0, deltaY: 300 });
  await b.sleep(400);
  check((await b.ev('scrollY')) === 0, 'la rotella non scorre la pagina');

  // Trascinare la carica 2 verso destra, girare la vista trascinando il vuoto, uno slider da tastiera.
  const L = JSON.parse(await b.ev('JSON.stringify(__labDebug())'));
  const x2 = await b.ev('__labWave().x2');
  await drag(b, L.c2[0], L.c2[1], 50, 0);
  await b.sleep(1500);
  const x2b = await b.ev('__labWave().x2');
  check(x2b > x2 + 0.005, `trascinare la carica 2: x₂ da ${(x2 * 100).toFixed(1)} a ${(x2b * 100).toFixed(1)} cm`);
  const yaw = await b.ev('__sceneShown().camYaw');
  await drag(b, W / 2, 30, 80, 0);
  await b.sleep(600);
  const yawB = await b.ev('__sceneShown().camYaw');
  check(Math.abs(yawB - yaw) > 5, `girare la vista: yaw da ${yaw.toFixed(1)} a ${yawB.toFixed(1)}°`);
  const r0 = await b.ev(`document.querySelector('[data-lab="r-out"]').textContent`);
  await b.ev(`document.querySelector('[data-lab="r"]').focus()`);
  for (let i = 0; i < 4; i++) for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await b.sleep(1500);
  const r1 = await b.ev(`document.querySelector('[data-lab="r-out"]').textContent`);
  check(r1 !== r0, `slider r da tastiera: ${r0} → ${r1}`);
  await b.ev(`document.querySelector('[data-lab="reset"]').click()`);
  await b.sleep(2000);
  await b.shot(`labonly-${W}x${H}`);

  const spy = JSON.parse(await b.ev('JSON.stringify(window.__spy)'));
  const mp = reqs.filter((u) => /mediapipe|vision_bundle|tasks-vision/.test(u));
  check(spy.gum === 0 && mp.length === 0, `webcam chiesta ${spy.gum} volte, file di MediaPipe ${mp.length}`);
  check(b.logs.length === 0, `errori: ${b.logs.length ? b.logs.join(' / ') : 'nessuno'}`);
  b.close();
}

// 2. Dentro l'iframe W×H di un portfolio finto (altra origine), finestra 1440×900
{
  const HOST_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>portfolio finto</title>
<style>body{margin:0;background:#eee}.pad{height:200px}.pad.lungo{height:2000px}iframe{display:block;width:${W}px;height:${H}px;border:0;margin:0 auto}</style></head>
<body><div class="pad"></div><iframe id="f" src="${SITE}" title="Coulomb LAW, il laboratorio" allow="" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe><div class="pad lungo"></div>
<script>window.__msgs = []; addEventListener('message', (e) => __msgs.push(e.data));</script></body></html>`;
  const host = createServer((_, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(HOST_PAGE); });
  await new Promise((r) => host.listen(HOST_PORT, '127.0.0.1', r));
  const b = await open(S, 1440, 1100, PORT + 1);
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const contexts = [];
  b.on('Runtime.executionContextCreated', (p) => contexts.push(p.context));
  await b.send('Page.navigate', { url: `http://127.0.0.1:${HOST_PORT}/` });
  check(await b.waitFor(`__msgs.includes('lab-pronto')`, 40000), 'la pagina esterna riceve «lab-pronto»');
  const msgs = JSON.parse(await b.ev('JSON.stringify(__msgs)'));
  check(msgs.every((m) => m === 'lab-pronto'), `nessun altro dato nei messaggi (${JSON.stringify(msgs)})`);
  const tree = (await b.send('Page.getFrameTree')).result.frameTree;
  const child = tree.childFrames?.find((f) => f.frame.url.startsWith(site.origin));
  const ctx = contexts.find((c) => c.auxData?.frameId === child?.frame.id && c.auxData?.isDefault)?.id;
  check(!!ctx, 'contesto della pagina dell\'iframe');
  const inFrame = async (expr) => (await b.send('Runtime.evaluate', { expression: expr, contextId: ctx, returnByValue: true })).result.result?.value;
  await b.sleep(1000);
  const p0 = await b.ev('scrollY');
  for (let i = 0; i < 4; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 720, y: 200 + H / 3, deltaX: 0, deltaY: 150 }); await b.sleep(60); }
  await b.sleep(500);
  const p1 = await b.ev('scrollY');
  check(p1 > p0 && (await inFrame('scrollY')) === 0, `rotella sull'iframe: scorre la pagina esterna (${p0} → ${p1}), l'iframe resta fermo`);
  await b.ev('window.scrollTo(0, 0)'); await b.sleep(500);
  check((await inFrame('__labOnly().paused')) === false, 'iframe visibile: la scena disegna');
  await b.ev(`window.scrollTo(0, ${200 + H + 400})`); await b.sleep(800);
  check((await inFrame('__labOnly().paused')) === true, 'iframe fuori dalla vista: il disegno si ferma');
  await b.ev('window.scrollTo(0, 0)'); await b.sleep(800);
  check((await inFrame('__labOnly().paused')) === false, 'di nuovo visibile: il disegno riprende');
  check(b.logs.length === 0, `errori: ${b.logs.length ? b.logs.join(' / ') : 'nessuno'}`);
  b.close();
  host.close();
}
console.log(fails ? `${fails} controlli non passati` : 'tutto ok');
process.exit(fails ? 1 : 0);
