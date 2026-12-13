const [S, W, H, PORT, MODE] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9510), process.argv[6] ?? 'allow'];
globalThis.EXTRA_FLAGS = ['--use-fake-device-for-media-stream', MODE === 'deny' ? '--deny-permission-prompts' : '--use-fake-ui-for-media-stream'];
const { open, T, URL_DEV } = await import('./lib.mjs');
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
const reqs = [];
await b.send('Network.enable');
const origEv = b.ev;
// raccoglie le richieste di rete
const ws = b;
await b.send('Page.navigate', { url: URL_DEV });
await b.ready({ dev: false });
// Server di sviluppo: agganci __handDebug e __sceneGeometry. Build (anteprima o indirizzo pubblico, COULOMB_URL):
// niente agganci, fase e tracce lette dalla pagina (messaggio di stato, video della webcam).
const DEV = await b.waitFor(`typeof __sceneBlocks === 'function'`, 5000);
if (!DEV) console.log('build senza agganci di sviluppo: fase dal messaggio di stato, niente controllo dell\'HUD contro la scena');
await b.enter();
const top = await b.ev(`document.querySelector('#cap-05').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${top + H * 0.3})`); await b.sleep(3000);
/** Fase dal messaggio di stato (build): i messaggi di avvio e di calibrazione nella lingua della pagina, gli altri = spenta. */
const PHASE = { [T.hand.msgCamera]: 'camera', [T.hand.msgModel]: 'model', [T.hand.msgCalibrate]: 'calibrating', [T.hand.msgReady]: 'tracking', [T.hand.msgCalibrated]: 'tracking' };
const dbg = async () => JSON.parse(await b.ev(DEV ? 'JSON.stringify(__handDebug())' : `JSON.stringify((() => {
  const s = document.querySelector('#cap-05 [data-hand=status]').textContent, btn = document.querySelector('#cap-05 [data-hand=start]'), v = document.querySelector('.hand-hud video');
  const tracks = v && v.srcObject ? v.srcObject.getTracks().map((t) => t.readyState) : [];
  // Il messaggio resta dopo lo spegnimento: senza una traccia viva, calibrazione e inseguimento = spenta.
  let phase = ${JSON.stringify(PHASE)}[s] ?? 'off';
  if ((phase === 'calibrating' || phase === 'tracking') && !tracks.includes('live')) phase = 'off';
  return { phase, active: 'n.d.', status: s, button: btn.hidden ? null : btn.textContent.trim(), tracks };
})())`));
const res = async () => JSON.parse(await b.ev(`JSON.stringify(performance.getEntriesByType('resource').map(e=>e.name))`));
console.log(`\n=== ${W}×${H} · permesso ${MODE} ===`);
let d = await dbg();
console.log(`prima del pulsante: fase ${d.phase}, attiva ${d.active}, tracce ${JSON.stringify(d.tracks)}, pulsante «${d.button}», richieste MediaPipe: ${(await res()).filter((u) => /mediapipe|vision_bundle|hand_landmarker/.test(u)).length}`);
console.log('nota privacy:', await b.ev(`document.querySelector('[data-hand=privacy]').textContent`));
if (W < 760) { await b.shot(`hand-mobile-${W}`); console.log('errori:', b.logs.length ? b.logs : 'nessuno'); b.close(); process.exit(0); }
await b.ev(`document.querySelector('[data-hand=start]').click()`);
let phase = '';
for (let i = 0; i < 60; i++) { await b.sleep(500); d = await dbg(); if (d.phase !== phase) { phase = d.phase; console.log(`  ${((i + 1) / 2).toFixed(1)} s: fase ${d.phase} · «${d.status}»`); } if (d.phase === 'calibrating' || (d.phase === 'off' && i > 2)) break; }
const urls = await res();
const mp = urls.filter((u) => /mediapipe|vision_bundle|hand_landmarker/.test(u)).map((u) => u.replace(/^https?:\/\/[^/]+/, '').replace(/\?.*/, ''));
const external = urls.filter((u) => !u.startsWith(new URL(URL_DEV).origin) && !u.startsWith('data:') && !u.startsWith('blob:'));
console.log(`dopo il pulsante: tracce ${JSON.stringify(d.tracks)}, file MediaPipe ${JSON.stringify([...new Set(mp)])}, richieste fuori da localhost: ${external.length ? external : 'nessuna'}`);
if (MODE === 'allow' && d.phase === 'calibrating') {
  await b.sleep(1500);
  const g = !DEV ? null : JSON.parse(await b.ev(`JSON.stringify((()=>{const g=__sceneGeometry();const h=document.querySelector('.hand-hud').getBoundingClientRect();const hit=(a,c)=>a.left<c.right&&a.right>c.left&&a.top<c.bottom&&a.bottom>c.top;const p=document.querySelector('.readings').getBoundingClientRect();const col=[...document.querySelectorAll('.lab-panel > *')].map(e=>e.getBoundingClientRect());return {hud:h.toJSON(), free:g.frame, sceneOverHud:[...g.charges,...g.arrows].some(r=>hit(r,h)), hudOverPanel:hit(h,p), hudOverText:col.some(c=>c.width&&hit(h,c)), hudVisible:getComputedStyle(document.querySelector('.hand-hud')).display, mirrored:getComputedStyle(document.querySelector('.hand-hud video')).transform, mode:document.querySelector('[data-r=mode]').textContent}})())`));
  if (!DEV) console.log(`HUD visibile: ${await b.ev(`getComputedStyle(document.querySelector('.hand-hud')).display`)}, intestazione letture «${await b.ev(`document.querySelector('[data-r=mode]').textContent`)}»`);
  else console.log(`HUD ${Math.round(g.hud.width)}×${Math.round(g.hud.height)} a (${Math.round(g.hud.left)},${Math.round(g.hud.top)}), visibile ${g.hudVisible}, video specchiato ${g.mirrored} · spazio della scena ridotto: fondo ${Math.round(g.free.bottom)} px (HUD da ${Math.round(g.hud.top)}) · cariche/frecce sopra l'HUD: ${g.sceneOverHud} · HUD sopra pannello: ${g.hudOverPanel} · sopra il testo: ${g.hudOverText} · intestazione letture «${g.mode}»`);
  await b.shot(`hand-cal-${W}`);
  await b.ev(`window.__tracks=document.querySelector('.hand-hud video').srcObject.getTracks()`);
  await b.ev(`window.scrollTo(0, ${top - H * 2})`); await b.sleep(2000);
  console.log(`uscendo dalla sezione: tracce ${JSON.stringify(await b.ev('JSON.stringify(__tracks.map(t=>t.readyState))'))}, video ${await b.ev(`document.querySelector('.hand-hud video').srcObject ? 'collegato' : 'staccato'`)}, HUD ${await b.ev(`getComputedStyle(document.querySelector('.hand-hud')).display`)}`);
  await b.ev(`window.scrollTo(0, ${top + H * 0.3})`); await b.sleep(2500);
  d = await dbg();
  console.log(`rientrando: fase ${d.phase}, pulsante «${d.button}», tracce ${JSON.stringify(d.tracks)}`);
}
if (MODE === 'deny') {
  await b.ev(`(()=>{const i=document.querySelector('[data-hand=r]');i.value='8';i.dispatchEvent(new Event('input'))})()`); await b.sleep(1500);
  console.log(`slider r a 8 cm → pannello r = ${await b.ev(`document.querySelectorAll('.readings dd')[2].textContent`)}, F = ${await b.ev(`document.querySelectorAll('.readings dd')[3].textContent`)}`);
  await b.shot(`hand-deny-${W}`);
}
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close();
