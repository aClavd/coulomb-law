import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT, RM] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9490), process.argv[6] === 'reduce'];
const b = await open(S, W, H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
if (RM) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await b.send('Page.navigate', { url: URL_DEV });
await b.sleep(3500);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2000);
const lab = await b.ev(`document.querySelector('#cap-04').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${lab + H * 0.3})`); await b.sleep(3000);
const move = async (x, y, buttons = 0) => { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons, button: buttons ? 'left' : 'none' }); await b.ev(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`); };
const CHECK = `JSON.stringify((()=>{
  const hit=(a,c)=>a.left<c.right&&a.right>c.left&&a.top<c.bottom&&a.bottom>c.top;
  const g=__sceneGeometry(); const f=g.frame;
  const boxes=[...g.charges,...g.arrows];
  const inside=boxes.every(r=>r.left>=f.left-0.5&&r.right<=f.right+0.5&&r.top>=f.top-0.5&&r.bottom<=f.bottom+0.5);
  const others=[...document.querySelectorAll('.lab-panel h2,.lab-panel p,.lab-range,.lab-buttons,.readings,.chapter-indicator')].map(e=>e.getBoundingClientRect()).filter(r=>r.width);
  const touch=boxes.filter(r=>others.some(o=>hit(r,o))).length;
  const s=__sceneShown();
  return {inside, touch, yaw:s.camYaw.toFixed(1), pitch:s.camPitch.toFixed(1), section:s.section.toFixed(3), pair:(g.pairFraction*100).toFixed(1)};
})())`;
const rep = async (label) => { const r = JSON.parse(await b.ev(CHECK)); console.log(`${label}: yaw ${r.yaw}°, pitch ${r.pitch}°, section ${r.section}, coppia ${r.pair}% · tutto nello spazio libero: ${r.inside ? 'sì' : 'NO'} · contatti: ${r.touch}`); return r; };
console.log(`\n=== ${W}×${H}${RM ? ' riduci movimento' : ''} ===`);
console.log('pulsanti vista:', await b.ev(`[...document.querySelectorAll('.lab-views button')].map(x=>x.textContent.trim()+(x.getAttribute('aria-pressed')==='true'?'*':'')).join(' · ')`));
await rep('3D all\'ingresso'); await b.shot(`lv-3d-${W}${RM ? '-rm' : ''}`);
// orbita trascinando il vuoto (3D)
const free = JSON.parse(await b.ev('JSON.stringify(__cursorDebug().free)'));
const ex = free.left + 30, ey = free.top + 40;
await move(ex, ey); await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: ex, y: ey, button: 'left', clickCount: 1 });
for (let i = 1; i <= 10; i++) await move(ex + i * 12, ey, 1);
await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: ex + 120, y: ey, button: 'left', clickCount: 1 }); await b.sleep(1500);
await rep('3D dopo aver trascinato il vuoto di 120 px');
// passaggio alla sezione: tempo della dissolvenza
await b.ev(`document.querySelector('[data-lab=view-section]').click()`);
const t0 = Date.now(); const samples = [];
for (const ms of [100, 200, 400, 700]) { while (Date.now() - t0 < ms) await b.sleep(10); samples.push(`${ms} ms: ${(+JSON.parse(await b.ev('JSON.stringify(__sceneShown())')).section).toFixed(2)}`); }
console.log('sezione, avanzamento della dissolvenza:', samples.join(' · '));
await b.sleep(1500); await rep('Sezione'); await b.shot(`lv-sec-${W}${RM ? '-rm' : ''}`);
// in sezione il vuoto non fa girare
await move(ex, ey); await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: ex, y: ey, button: 'left', clickCount: 1 });
for (let i = 1; i <= 10; i++) await move(ex + i * 12, ey, 1);
await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: ex + 120, y: ey, button: 'left', clickCount: 1 }); await b.sleep(1200);
await rep('Sezione dopo aver trascinato il vuoto (deve restare frontale)');
// cursore in sezione
const ch = JSON.parse(await b.ev('JSON.stringify(__labDebug())'));
await move((ch.c1[0] + ch.c2[0]) / 2, ch.c1[1] - 70); await b.sleep(300);
const cd = JSON.parse(await b.ev('JSON.stringify(__cursorDebug())'));
console.log(`cursore in sezione: stato (${cd.state}) «${cd.text}»${cd.probe?.point ? `, punto z = ${cd.probe.point[2].toExponential(1)} m` : ''}`);
await b.shot(`lv-sec-cursor-${W}`);
// casi estremi in sezione: r = 50 cm, q = ±5
await b.ev(`(()=>{for(const [k,v] of [['r',50],['q1',5],['q2',-5]]){const i=document.querySelector('[data-lab='+k+']');i.value=String(v);i.dispatchEvent(new Event('input'))}})()`); await b.sleep(2500);
await rep('Sezione, r = 50 cm, +5/−5 µC');
await b.ev(`document.querySelector('[data-lab=view-3d]').click()`); await b.sleep(2500);
await rep('di nuovo 3D, r = 50 cm');
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close();
