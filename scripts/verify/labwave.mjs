// Onda nel laboratorio (capitolo 04): trascinamento, slider r, Ripristina, moto libero sotto e sopra 0,8·c′.
// Uso: node scripts/verify/labwave.mjs <cartella output> <larghezza> <altezza> [porta CDP] [reduce] [shots]
// Con "reduce": riduci movimento (niente onda, spostamenti immediati, forze istantanee).
// Con "shots": schermate dell'onda in 3D e in Sezione (4 fotogrammi ciascuna) in <cartella output>.
import { writeFileSync } from 'node:fs';
import { head, open, OUT, T, URL_DEV } from './lib.mjs';
/** Testi attesi, nella lingua delle verifiche: inizio comune dei messaggi del contatto, nota della luce rallentata. */
const TOUCHED = T.lab.msgTouchSame.split(':')[0];
const SLOW_NOTE = T.slowLight.text.replace('{factor}', '9 × 10⁸');
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9495)];
const RM = process.argv.includes('reduce');
const SHOTS = process.argv.includes('shots');
// Profilo di Chrome sempre nella cartella temporanea: dentro il progetto Vite vedrebbe i suoi file HTML e ricaricherebbe la pagina.
const b = await open(OUT, W, H + 100, PORT);
const shot = async (name) => writeFileSync(`${S}/${name}.png`, Buffer.from((await b.send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SHOTS ? 2 : 1, mobile: W < 760 });
if (RM) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await b.send('Page.navigate', { url: URL_DEV });
await b.ready();
await b.enter();
const lab = await b.ev(`document.querySelector('#cap-04').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${lab + H * 0.3})`);
await b.waitFor(`document.querySelector('#cap-04').classList.contains('is-active')`);
await b.sleep(1500);
const L = async () => {
  const t0 = Date.now();
  const r = JSON.parse(await b.ev('JSON.stringify(__labWave())'));
  if (Date.now() - t0 > 2000) console.log(`   (pagina lenta: ${Date.now() - t0} ms per una lettura; registro: ${b.logs.join(' | ') || 'vuoto'})`);
  return r;
};
const scn = async () => JSON.parse(await b.ev('JSON.stringify(__sceneWave())'));
const note = () => b.ev(`document.querySelector('.slow-light').classList.contains('is-on') ? document.querySelector('.slow-light').textContent : ''`);
const panel = () => b.ev(`document.querySelector('.readings [data-r=note]').textContent.replace(/\\u00a0/g,' ')`);
const frame = () => b.ev(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
const V_MAX = 0.8 * 0.35;
let problems = 0;
const check = (ok, label) => { if (!ok) problems++; console.log(`${ok ? 'ok ' : 'NO '} ${label}`); };
/**
 * Segue il laboratorio per `ms`: velocità massima, onda vista, nota, transito, messaggi. Con `until`
 * continua finché la condizione sullo stato è vera (al massimo 20 s in più): con la macchina carica i
 * fotogrammi rallentano e l'orologio del laboratorio va più piano del tempo vero.
 */
const watch = async (ms, until = null, every = 50) => {
  if (SHOTS) ms *= 5; // a DPR 2 la pagina va a pochi fotogrammi al secondo e l'orologio del laboratorio rallenta
  const t0 = Date.now();
  const out = { vMax: 0, wave: false, note: '', transit: '', status: new Set(), cMax: 0, sumMax: 0, lagMax: 0 };
  for (;;) {
    const s = await L();
    out.vMax = Math.max(out.vMax, Math.abs(s.v1), Math.abs(s.v2));
    out.wave ||= s.waveOn;
    out.cMax = Math.max(out.cMax, s.c);
    const F = Math.max(Math.abs(s.f[0]), Math.abs(s.f[1]));
    if (F > 0) out.sumMax = Math.max(out.sumMax, Math.abs(s.f[0] + s.f[1]) / F);
    // Scarto dalla forza di Coulomb istantanea nelle posizioni di adesso (ritardo).
    const coul = (8.9875e9 * s.q1 * s.q2 * 1e-12) / (s.x2 - s.x1) ** 2;
    if (F > 0) out.lagMax = Math.max(out.lagMax, Math.abs(Math.abs(s.f[0]) - Math.abs(coul)) / Math.abs(coul));
    const n = await note();
    if (n) out.note = n;
    const p = await panel();
    if (p.startsWith(head(T.readings.noteTransit))) out.transit = p;
    if (s.status) out.status.add(s.status);
    const dt = Date.now() - t0;
    if (dt >= ms && (!until || until(s) || dt >= ms + 20000)) break;
    await b.sleep(every);
  }
  return out;
};
const settle = async () => { for (let i = 0; i < (SHOTS ? 1000 : 200) && (await L()).running; i++) await b.sleep(100); };
const shots = async (name) => {
  if (!SHOTS) return;
  for (const [k, ms] of [[1, 0], [2, 250], [3, 550], [4, 950]].map(([k, ms]) => [k, ms])) {
    await b.sleep(ms - (k > 1 ? [0, 0, 250, 550][k - 1] : 0));
    await shot(`${name}-${k}`);
  }
};
console.log(`\n=== ${W}×${H}${RM ? ' riduci movimento' : ''} ===`);
const s0 = await L();
check(!s0.waveOn && s0.samples === 2, `all'ingresso: niente onda, storia a riposo (${s0.samples} campioni)`);

// 1. Trascinamento: carica 2 di 120 px a destra in un colpo solo.
// La camera si assesta entrando nel laboratorio: si preme sulla carica solo quando è ferma e sopra
// c'è la scena (non il pannello delle letture, dove la pressione selezionerebbe il testo).
await b.waitFor(`(()=>{const a=__labDebug().c2;const p=window.__c2p;window.__c2p=a;return p&&Math.hypot(a[0]-p[0],a[1]-p[1])<0.5&&document.elementFromPoint(a[0],a[1])?.dataset.lab==='stage'})()`, 15000, 200);
const d = JSON.parse(await b.ev('JSON.stringify(__labDebug())'));
const [cx, cy] = d.c2;
await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy });
await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
await frame();
await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx + 120, y: cy, buttons: 1, button: 'left' });
if (SHOTS) await shots(`labwave-3d-${W}`);
const w1 = await watch(1200);
await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx + 120, y: cy, button: 'left', clickCount: 1 });
const after1 = await L();
if (RM) check(!w1.wave && w1.vMax === 0, `trascinamento: posizione subito, niente onda (x₂ ${after1.x2.toFixed(3)} m)`);
else {
  check(w1.wave, 'trascinamento: onda');
  check(w1.vMax <= V_MAX + 1e-9, `trascinamento: velocità massima ${(w1.vMax * 100).toFixed(1)} cm/s ≤ 0,8·c′ = ${(V_MAX * 100).toFixed(0)} cm/s`);
  check(w1.note.replace(/\u00a0/g, ' ').includes(SLOW_NOTE), `nota: «${w1.note.replace(/ /g, ' ')}»`);
  check(w1.transit !== '', `pannello in transito: «${w1.transit}»`);
}
await settle();
await b.sleep(500); // la scena disegna il frame dopo l'ultimo del laboratorio
const rest = await L();
const sw = await scn();
check(!rest.waveOn && !sw.active && Math.abs(rest.f[0] + rest.f[1]) < 1e-9 * Math.abs(rest.f[0]), `finita l'onda: Coulomb, F₁ = −F₂ (${rest.f[0].toFixed(4)} N), pannello «${await panel()}», nota ${(await note()) ? 'accesa' : 'spenta'}`);

// 2. Slider r: 30 cm in un colpo (tastiera o clic sulla barra).
await b.ev(`(()=>{const r=document.querySelector('[data-lab=r]'); r.value='30'; r.dispatchEvent(new Event('input'))})()`);
if (SHOTS) {
  await b.ev(`document.querySelector('[data-lab=view-section]').click()`);
}
const w2 = await watch(2500, (s) => Math.abs(s.x2 - s.x1 - 0.3) < 1e-6);
const s2 = await L();
check(Math.abs(s2.x2 - s2.x1 - 0.3) < 1e-6, `slider r: arrivate a ${((s2.x2 - s2.x1) * 100).toFixed(2)} cm`);
if (!RM) {
  check(w2.wave && w2.vMax <= V_MAX + 1e-9, `slider r: onda, velocità massima ${(w2.vMax * 100).toFixed(1)} cm/s`);
}
await settle();

// 3. Ripristina: tutto torna com'era, con uno spostamento (onda).
if (SHOTS) {
  await b.ev(`(()=>{const r=document.querySelector('[data-lab=r]'); r.value='8'; r.dispatchEvent(new Event('input'))})()`);
  await shots(`labwave-sezione-${W}`);
  await settle();
}
await b.ev(`document.querySelector('[data-lab=reset]').click()`);
const w3 = await watch(1800, (s) => Math.abs(s.x1 + 0.08) < 1e-6 && Math.abs(s.x2 - 0.08) < 1e-6);
const s3 = await L();
check(Math.abs(s3.x1 + 0.08) < 1e-6 && Math.abs(s3.x2 - 0.08) < 1e-6 && s3.q1 === 2 && s3.q2 === -2, `Ripristina: ±2 µC a ±8 cm${RM ? '' : `, onda ${w3.wave ? 'sì' : 'NO'}`}`);
await settle();

// 4. Moto libero sotto 0,8·c′: +2 / −2 a 16 cm, si attirano.
await b.ev(`document.querySelector('[data-lab=free]').click()`);
const w4 = await watch(4000, (s) => s.q1 === 0 && Math.abs(s.v1) < 1e-9);
const s4 = await L();
if (RM) check(!w4.wave && w4.lagMax < 1e-9, `moto libero: forze istantanee (|F₁+F₂|/F max ${w4.sumMax.toExponential(1)}), niente onda`);
else {
  check(w4.wave && !w4.status.has(T.lab.msgFast), `moto libero lento: onda, velocità massima ${(w4.vMax * 100).toFixed(1)} cm/s`);
  // Moto simmetrico (±2 µC, masse uguali): F₁ = −F₂ anche con il ritardo, ma diverse da Coulomb istantaneo.
  check(w4.lagMax > 1e-3, `moto libero: forze dal campo con il ritardo (scarto da Coulomb istantaneo fino a ${(w4.lagMax * 100).toFixed(1)}%)`);
}
const contactMsg = [...w4.status].find((x) => x.startsWith(TOUCHED));
check(Math.abs(s4.x2 - s4.x1 - 0.04) < 1e-9 && s4.q1 === 0 && s4.q2 === 0 && Math.abs(s4.v1) < 1e-9, `+2/−2 al contatto: r = ${((s4.x2 - s4.x1) * 100).toFixed(2)} cm, q = ${s4.q1} / ${s4.q2}, ferme`);
check(!!contactMsg, `messaggio: «${contactMsg}»`);
// Il pannello si aggiorna al fotogramma dopo il contatto: si aspetta lui, non un tempo fisso.
await b.waitFor(`document.querySelector('.readings [data-r=note]').textContent === ${JSON.stringify(T.readings.noteNone)}`, 3000);
check((await panel()) === T.readings.noteNone, `pannello: «${await panel()}»`);
await b.ev(`document.querySelector('[data-lab=reset]').click()`);
await settle();

// 5. Moto libero sopra 0,8·c′: +5 / +5 a 4 cm (si toccano: stessa carica), si respingono forte e volano via.
await b.ev(`(()=>{for(const [k,v] of [['q1','5'],['q2','5'],['r','4']]){const r=document.querySelector('[data-lab='+k+']'); r.value=v; r.dispatchEvent(new Event('input'))}})()`);
await settle();
await b.ev(`document.querySelector('[data-lab=free]').click()`);
const w5 = await watch(9000, (s) => !s.free); // fino a quando escono dalla vista (segue lo stato: con swiftshader il moto è più lento)
const s5 = await L();
if (RM) check(!w5.wave, 'moto libero veloce: niente onda');
else {
  check(w5.vMax > V_MAX, `moto libero veloce: ${(w5.vMax * 100).toFixed(1)} cm/s > 0,8·c′`);
  check([...w5.status].some((x) => x === T.lab.msgFast), 'messaggio «Troppo veloce…»');
  check(w5.cMax > 100 * 0.35, `c′ efficace fino a ${w5.cMax.toFixed(1)} m/s (dissolvenza verso l'istantaneo)`);
}
const away = [...w5.status].find((x) => x.startsWith(T.lab.msgAway));
const hint = await b.ev(`document.querySelector('[data-lab=reset]').classList.contains('is-suggested')`);
check(!s5.free && !!away && hint, `volate via (x = ${s5.x1.toFixed(2)} / ${s5.x2.toFixed(2)} m): simulazione ferma, Ripristina in evidenza, «${away}»`);
if (SHOTS) await shot(`lab-volate-via-${W}`);
await b.ev(`document.querySelector('[data-lab=reset]').click()`);
await b.sleep(300);
const s5b = await L();
check(Math.abs(s5b.x1 + 0.08) < 1e-9 && !(await b.ev(`document.querySelector('[data-lab=reset]').classList.contains('is-suggested')`)), 'Ripristina da lontano: subito a ±8 cm');
await settle();

// 6. Contatto +3 / −1: diventano +1 / +1 e si respingono.
await b.ev(`(()=>{for(const [k,v] of [['q1','3'],['q2','-1']]){const r=document.querySelector('[data-lab='+k+']'); r.value=v; r.dispatchEvent(new Event('input'))}})()`);
await settle();
await b.ev(`document.querySelector('[data-lab=free]').click()`);
let pre = null;
for (let i = 0; i < (SHOTS ? 3000 : 300); i++) {
  const s = await L();
  if (s.q1 === 3 && s.x2 - s.x1 < 0.07 && !pre) { pre = s; if (SHOTS) await shot(`lab-contatto-prima-${W}`); }
  if (s.q1 === 1) break;
  await b.sleep(SHOTS ? 0 : 30);
}
const w6 = await watch(1500, (s) => s.x2 - s.x1 > 0.045); // finché si sono allontanate (segue lo stato)
const s6 = await L();
if (SHOTS) await shot(`lab-contatto-dopo-${W}`);
const msg6 = [...w6.status].find((x) => x.startsWith(TOUCHED)) ?? s6.status;
check(s6.q1 === 1 && s6.q2 === 1 && s6.x2 - s6.x1 > 0.045 && s6.v2 > 0, `+3/−1: dopo il contatto q = ${s6.q1} / ${s6.q2}, si respingono (r = ${((s6.x2 - s6.x1) * 100).toFixed(1)} cm)`);
const sliders = await b.ev(`[...document.querySelectorAll('.lab-range output, [data-lab$=-out]')].map(e=>e.textContent.replace(/\u00a0/g,' ')).join(' · ')`);
console.log(`   messaggio: «${msg6.replace(/\u00a0/g, ' ')}» · slider: ${sliders} · pannello: «${await panel()}»`);
await b.ev(`document.querySelector('[data-lab=reset]').click()`);
await settle();
console.log(`problemi: ${problems || 'nessuno'} · errori: ${b.logs.length ? b.logs : 'nessuno'}`);
b.close();
process.exit(0);
