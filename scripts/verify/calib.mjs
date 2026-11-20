const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9520)];
globalThis.EXTRA_FLAGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
const { open, URL_DEV } = await import('./lib.mjs');
const b = await open(S, W, H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await b.send('Page.navigate', { url: URL_DEV });
await b.sleep(3500);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2000);
const top = await b.ev(`document.querySelector('#cap-05').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${top + H * 0.3})`); await b.sleep(3000);
const dbg = async () => JSON.parse(await b.ev('JSON.stringify(__handDebug())'));
console.log(`\n=== ${W}×${H} ===`);
await b.ev(`document.querySelector('[data-hand=start]').click()`);
let d;
for (let i = 0; i < 60; i++) { await b.sleep(500); d = await dbg(); if (d.phase === 'calibrating') break; }
await b.sleep(3000); // lascia girare il ciclo vero (per l'avviso fps)
d = await dbg();
const set = JSON.parse(await b.ev(`JSON.stringify(document.querySelector('.hand-hud video').srcObject.getVideoTracks()[0].getSettings())`));
console.log(`webcam: ${set.width}×${set.height} a ${set.frameRate} fps · video ${d.video.w}×${d.video.h} · HUD ${Math.round(d.hud.width)}×${Math.round(d.hud.height)} · con la webcam finta (nessuna mano): «${d.hudLine}», verdetto ${d.gate}`);
const geo = JSON.parse(await b.ev(`JSON.stringify((()=>{const g=__sceneGeometry();const h=document.querySelector('.hand-hud').getBoundingClientRect();const hit=(a,c)=>a.left<c.right&&a.right>c.left&&a.top<c.bottom&&a.bottom>c.top;return {over:[...g.charges,...g.arrows].some(r=>hit(r,h)), bottom:g.frame.bottom, hudTop:h.top}})())`));
console.log(`spazio della scena: fondo ${Math.round(geo.bottom)} px, HUD da ${Math.round(geo.hudTop)} px, cariche/frecce sopra l'HUD: ${geo.over}`);
// Ferma il flusso finto: da qui i frame li iniettiamo noi.
await b.ev(`document.querySelector('.hand-hud video').srcObject.getTracks().forEach(t=>t.stop())`); await b.sleep(300);
await b.ev(`(()=>{
  const A = ${set.width}/${set.height};
  window.__t = 1000;
  // Mano finta: open = apertura normalizzata voluta, s = grandezza, cx = posizione
  window.__mk = (open, s=1, cx=0.5, cy=0.5) => { const lm = Array.from({length:21},(_, i)=>({x:cx+0.02*Math.cos(i), y:cy+0.05*s*Math.sin(i)}));
    lm[0]={x:cx,y:cy+0.2*s}; lm[9]={x:cx,y:cy}; lm[4]={x:cx-open*0.1*s/A,y:cy-0.1*s}; lm[8]={x:cx+open*0.1*s/A,y:cy-0.1*s}; return lm; };
  window.__feed = (n, f) => { const out=[]; for (let i=0;i<n;i++){ const [lm, score] = f(i); __handInject({landmarks:lm, time:__t, aspect:A, score}); __t += 1/30; } return __handDebug(); };
})()`);
const step = async (label, n, fn, shot) => {
  const r = JSON.parse(await b.ev(`JSON.stringify(__feed(${n}, ${fn}))`));
  const bar = await b.ev(`document.querySelector('.hud-fill').style.transform + ' · ' + document.querySelector('.hand-hud').classList.contains('is-reading') + ' · ' + [...document.querySelectorAll('.hud-cal-labels span')].map(s=>s.textContent).join(' / ')`);
  console.log(`${label}: fase ${r.phase}, verdetto ${r.gate}, avanzamento ${(r.calibration.progress * 100).toFixed(0)}% (chiuse ${r.calibration.closed}, aperte ${r.calibration.open}) · HUD «${r.hudLine}» · barra ${bar} · stato «${r.status}» · calibrata ${r.calibrated}`);
  if (shot) await b.shot(shot);
  return r;
};
await step('mano che entra (fuori, punteggio 0,5)', 15, `(i)=>[__mk(3, 0.5+i*0.04, 1.05-i*0.02), 0.5]`, `cal-entering-${W}`);
await step('dentro da 0,3 s', 9, `(i)=>[__mk(0.6), 0.95]`, `cal-wait-${W}`);
await step('dentro da 0,6 s', 9, `(i)=>[__mk(0.6), 0.95]`);
await step('salto di dimensione (+40%)', 1, `(i)=>[__mk(0.6, 1.4), 0.95]`);
await step('gesto, 2 s', 60, `(i)=>[__mk(0.1+1.0*(0.5-0.5*Math.cos((i/30)*Math.PI))), 0.95]`, `cal-reading-${W}`);
await step('gesto, altri 2,5 s', 75, `(i)=>[__mk(0.1+1.0*(0.5-0.5*Math.cos((2+i/30)*Math.PI))), 0.95]`, `cal-done-${W}`);
await b.ev(`document.querySelector('[data-hand=recal]').click()`);
await step('ricalibra: gesto piccolo (0,4–0,6), 4,6 s', 140, `(i)=>[__mk(0.4+0.2*(0.5-0.5*Math.cos((i/30)*Math.PI))), 0.95]`, `cal-retry-${W}`);
await step('poco dopo', 30, `(i)=>[__mk(0.5), 0.95]`);
await step('3 s dopo il fallimento', 70, `(i)=>[__mk(0.5), 0.95]`);
console.log('warning/errori in console:', b.logs.length ? b.logs : 'nessuno');
b.close(); process.exit(0);
