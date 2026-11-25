// /lookdev.html (solo sviluppo): schermate dei preset e ms per frame con la GPU vera.
// Uso: node scripts/verify/lookdev.mjs <cartella output> <larghezza> <altezza> <dpr> [porta CDP]
// Server di sviluppo: npm run dev -- --port 5179 (COULOMB_URL per cambiarlo).
globalThis.USE_GPU = true;
import { open, URL_DEV } from './lib.mjs';
const [OUTDIR, W, H, DPR, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 2), +(process.argv[6] ?? 9361)];
const b = await open(OUTDIR, W, H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
// Ogni esecuzione parte dai valori proposti (niente memoria locale di prove precedenti).
await b.send('Page.navigate', { url: new URL('lookdev.html', URL_DEV).href });
if (!(await b.waitFor('window.__lookdev', 40000))) throw new Error('lookdev non pronta: server di sviluppo acceso?');
await b.ev(`localStorage.clear()`);
await b.send('Page.reload');
await b.sleep(500);
if (!(await b.waitFor('window.__lookdev', 40000))) throw new Error('lookdev non pronta dopo il ricaricamento');
const L = (e) => b.ev(`JSON.stringify(window.__lookdev.${e})`).then((v) => (v === undefined ? undefined : JSON.parse(v)));
const hud = () => b.ev(`document.querySelector('#hud').textContent`);
console.log(`\n=== lookdev ${W}×${H} DPR ${DPR} ===`);
console.log(`conteggi: ${JSON.stringify(await L('counts()'))}`);

for (const profile of ['desktop', 'mobile']) {
  await L(`setProfile('${profile}')`);
  await b.sleep(800);
  for (const [name, label] of [['sito', 'come il sito'], ['proposta', 'valori proposti'], ['tutto', 'tutto acceso (con onde)']]) {
    await L(`preset('${name}')`);
    await b.sleep(name === 'tutto' ? 4300 : 1500); // con "tutto" aspetta un'inversione di q₂ (onda in viaggio)
    if (name === 'tutto') await b.sleep(400);
    await b.shot(`lookdev-${profile}-${name}`);
    const r = await L('measure()');
    console.log(`${profile} · ${label}: ${r.frame.toFixed(2)} ms/frame (p95 ${r.p95.toFixed(2)}) · JS ${r.js.toFixed(2)} ms (flusso ${r.flow.toFixed(2)})`);
  }
  console.log((await hud()).split('\n').slice(0, 2).join('\n'));
  // Onda: q₂ si avvicina di 5 cm; schermate mentre il fronte attraversa la scena, poi ms con l'onda in corso.
  await L(`preset('proposta')`);
  await L('spola(false)');
  await b.sleep(4500); // finisce un'eventuale onda della spola
  await L('move(-0.05)');
  for (const ms of [300, 700, 1300]) {
    await b.sleep(ms - (ms === 300 ? 0 : ms === 700 ? 300 : 700));
    await b.shot(`lookdev-${profile}-onda-${ms}ms`);
  }
  await b.sleep(3500);
  await L('move(0.05)');
  await b.sleep(200);
  const w = await L('measure()');
  console.log(`${profile} · onda in corso: ${w.frame.toFixed(2)} ms/frame (p95 ${w.p95.toFixed(2)}) · JS ${w.js.toFixed(2)} ms · ritraccia ${w.trace.toFixed(2)} ms (${w.lines} linee, onda in ${w.waveFrames}/120 frame)`);
}
// Forze dal campo con il ritardo: q₂ da sola (F₁ ferma finché non arriva il fronte, F₁ ≠ −F₂ in transito), poi cap. 03.
await L(`setProfile('desktop')`);
await L(`preset('proposta')`);
await L('spola(false)');
await b.sleep(4500);
await L('ch02()');
await b.sleep(500);
const fa = await L('forces()');
await L('move(-0.05)');
await b.sleep(250);
const fb = await L('forces()');
const transitText = (await L('panel()')).includes('in transito');
await b.sleep(4500);
const fc = await L('forces()');
console.log(`forze, q₂ si avvicina di 5 cm: prima F₁ ${fa.f1.toFixed(3)} N · dopo 0,25 s F₁ ${fb.f1.toFixed(3)} (deve essere uguale), F₂ ${fb.f2.toFixed(3)}, F₁+F₂ ${(fb.f1 + fb.f2).toFixed(3)} · riga "in transito": ${transitText} · alla fine F₁ ${fc.f1.toFixed(3)}, F₁+F₂ ${(fc.f1 + fc.f2).toExponential(1)}`);
await L('ch03()');
await b.sleep(1500);
const fd = await L('forces()');
await b.shot('lookdev-desktop-cap03');
await b.sleep(4500);
const fe = await L('forces()');
console.log(`forze, cap. 03 30 → 15 cm: a metà F₁ ${fd.f1.toFixed(3)}, F₂ ${fd.f2.toFixed(3)} (speculari) · alla fine r ${((fe.x2 - fe.x1) * 100).toFixed(1)} cm, F₁ ${fe.f1.toFixed(3)} N (Coulomb 1,598)`);

// Riduci movimento: niente scie né onda; lo spostamento è immediato.
await L('ch02()');
await L('setReduced(true)');
const x0 = await L('x2()');
await L('move(-0.05)');
await b.sleep(600); // l'HUD si aggiorna 4 volte al secondo
const red = { hud: (await hud()).includes('RIDUCI'), salto: +((x0 - (await L('x2()'))) * 100).toFixed(2), onda: await L('waveActive()'), scritta: await b.ev(`document.querySelector('#slow').hidden`) };
await b.shot('lookdev-desktop-ridotto');
console.log(`riduci movimento: ${JSON.stringify(red)} (atteso: salto 5 cm subito, onda false, scritta nascosta)`);
console.log(`errori: ${b.logs.length ? b.logs.join('\n') : 'nessuno'}`);
console.log(`schermate in ${OUTDIR}`);
b.close();
process.exit(0);
