const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5]];
globalThis.EXTRA_FLAGS = ['--use-fake-device-for-media-stream=device-count=2', '--use-fake-ui-for-media-stream'];
const { open, URL_DEV } = await import('./lib.mjs');
const b = await open(S, W, H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await b.send('Page.navigate', { url: URL_DEV }); await b.sleep(3500);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2000);
const top = await b.ev(`document.querySelector('#cap-05').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${top + H * 0.3})`); await b.sleep(3000);
const dbg = async () => JSON.parse(await b.ev('JSON.stringify(__handDebug())'));
await b.ev(`document.querySelector('[data-hand=start]').click()`);
let d; for (let i = 0; i < 60; i++) { await b.sleep(500); d = await dbg(); if (d.phase === 'calibrating') break; }
await b.sleep(800); d = await dbg();
console.log(`acceso: fase ${d.phase}, menu visibile ${d.cameraMenu}, webcam ${JSON.stringify(d.cameras)}, tracce ${JSON.stringify(d.tracks)}`);
await b.shot(`cams-menu-${W}`);
await b.ev(`window.__old = document.querySelector('.hand-hud video').srcObject.getTracks()`);
const before = d.deviceId;
await b.ev(`(()=>{const s=document.querySelector('[data-hand=camera]'); s.selectedIndex = 1 - s.selectedIndex; s.dispatchEvent(new Event('change'))})()`);
await b.sleep(2500); d = await dbg();
console.log(`dopo il cambio: webcam diversa ${d.deviceId !== before}, vecchie tracce ${await b.ev(`JSON.stringify(__old.map(t=>t.readyState))`)}, nuove ${JSON.stringify(d.tracks)}, fase ${d.phase}, stato «${d.status}», menu ${JSON.stringify(d.cameras)}`);
const chosen = d.deviceId;
// La webcam si scollega da sola
await b.ev(`document.querySelector('.hand-hud video').srcObject.getVideoTracks()[0].dispatchEvent(new Event('ended'))`); await b.sleep(800); d = await dbg();
console.log(`webcam scollegata: fase ${d.phase}, tracce ${JSON.stringify(d.tracks)}, pulsante «${d.button}», stato «${d.status}»`);
// Riaccende: deve riaprire quella scelta nella sessione
await b.ev(`document.querySelector('[data-hand=start]').click()`);
for (let i = 0; i < 40; i++) { await b.sleep(500); d = await dbg(); if (d.phase === 'calibrating' || d.phase === 'tracking') break; }
await b.sleep(500); d = await dbg();
console.log(`riaccesa: fase ${d.phase}, stessa webcam scelta ${d.deviceId === chosen}, menu ${JSON.stringify(d.cameras)}`);
// Uscita dalla sezione: tutte spente
await b.ev(`window.__t2 = document.querySelector('.hand-hud video').srcObject.getTracks()`);
await b.ev(`window.scrollTo(0, ${top - H * 2})`); await b.sleep(2000);
console.log(`uscita: tracce ${await b.ev(`JSON.stringify(__t2.map(t=>t.readyState))`)}, menu ${(await dbg()).cameraMenu}`);
console.log('errori:', b.logs.filter((l) => !/gl_context|landmark_projection|riconoscimento a/.test(l)).length ? b.logs : 'nessuno');
b.close(); process.exit(0);
