// Onda nel laboratorio (capitolo 04): trascinamento, slider r, Ripristina, moto libero sotto e sopra 0,8·c′.
// Uso: node scripts/verify/labwave.mjs <cartella output> <larghezza> <altezza> [porta CDP] [reduce] [shots]
// Con "reduce": riduci movimento (niente onda, spostamenti immediati, forze istantanee).
// Con "shots": schermate dell'onda in 3D e in Sezione (4 fotogrammi ciascuna) in <cartella output>.
import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9495)];
const RM = process.argv.includes('reduce');
const SHOTS = process.argv.includes('shots');
const b = await open(S, W, H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SHOTS ? 2 : 1, mobile: W < 760 });
if (RM) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await b.send('Page.navigate', { url: URL_DEV });
await b.ready();
await b.enter();
const lab = await b.ev(`document.querySelector('#cap-04').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${lab + H * 0.3})`);
await b.waitFor(`document.querySelector('#cap-04').classList.contains('is-active')`);
await b.sleep(1500);
const L = async () => JSON.parse(await b.ev('JSON.stringify(__labWave())'));
const scn = async () => JSON.parse(await b.ev('JSON.stringify(__sceneWave())'));
const note = () => b.ev(`document.querySelector('.slow-light').classList.contains('is-on') ? document.querySelector('.slow-light').textContent : ''`);
const panel = () => b.ev(`document.querySelector('.readings [data-r=note]').textContent.replace(/\\u00a0/g,' ')`);
const frame = () => b.ev(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
const V_MAX = 0.8 * 0.35;
let problems = 0;
const check = (ok, label) => { if (!ok) problems++; console.log(`${ok ? 'ok ' : 'NO '} ${label}`); };
/** Segue il laboratorio per `ms`: velocità massima, onda vista, nota, transito, messaggi. */
const watch = async (ms, every = 50) => {
  const t0 = Date.now();
  const out = { vMax: 0, wave: false, note: '', transit: '', status: new Set(), cMax: 0, sumMax: 0, lagMax: 0 };
  while (Date.now() - t0 < ms) {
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
    if (p.startsWith('In transito')) out.transit = p;
    if (s.status) out.status.add(s.status);
    await b.sleep(every);
  }
  return out;
};
const settle = async () => { for (let i = 0; i < 200 && (await L()).running; i++) await b.sleep(100); };
const shots = async (name) => {
  if (!SHOTS) return;
  for (const [k, ms] of [[1, 0], [2, 250], [3, 550], [4, 950]].map(([k, ms]) => [k, ms])) {
    await b.sleep(ms - (k > 1 ? [0, 0, 250, 550][k - 1] : 0));
    await b.shot(`${name}-${k}`);
  }
};
console.log(`\n=== ${W}×${H}${RM ? ' riduci movimento' : ''} ===`);
const s0 = await L();
check(!s0.waveOn && s0.samples === 2, `all'ingresso: niente onda, storia a riposo (${s0.samples} campioni)`);

// 1. Trascinamento: carica 2 di 120 px a destra in un colpo solo.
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
  check(/luce rallentata di circa 9 × 10⁸ volte/.test(w1.note.replace(/ /g, ' ')), `nota: «${w1.note.replace(/ /g, ' ')}»`);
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
const w2 = await watch(2500);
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
const w3 = await watch(1800);
const s3 = await L();
check(Math.abs(s3.x1 + 0.08) < 1e-6 && Math.abs(s3.x2 - 0.08) < 1e-6 && s3.q1 === 2 && s3.q2 === -2, `Ripristina: ±2 µC a ±8 cm${RM ? '' : `, onda ${w3.wave ? 'sì' : 'NO'}`}`);
await settle();

// 4. Moto libero sotto 0,8·c′: +2 / −2 a 16 cm, si attirano.
await b.ev(`document.querySelector('[data-lab=free]').click()`);
const w4 = await watch(4000);
const s4 = await L();
if (RM) check(!w4.wave && w4.lagMax < 1e-9, `moto libero: forze istantanee (|F₁+F₂|/F max ${w4.sumMax.toExponential(1)}), niente onda`);
else {
  check(w4.wave && !w4.status.has('Troppo veloce'), `moto libero lento: onda, velocità massima ${(w4.vMax * 100).toFixed(1)} cm/s`);
  // Moto simmetrico (±2 µC, masse uguali): F₁ = −F₂ anche con il ritardo, ma diverse da Coulomb istantaneo.
  check(w4.lagMax > 1e-3, `moto libero: forze dal campo con il ritardo (scarto da Coulomb istantaneo fino a ${(w4.lagMax * 100).toFixed(1)}%)`);
}
console.log(`   fine: r = ${((s4.x2 - s4.x1) * 100).toFixed(2)} cm · messaggi: ${[...w4.status].map((x) => `«${x}»`).join(' · ')}`);
await b.ev(`document.querySelector('[data-lab=reset]').click()`);
await settle();

// 5. Moto libero sopra 0,8·c′: +5 / +5 a 4 cm, si respingono forte.
await b.ev(`(()=>{for(const [k,v] of [['q1','5'],['q2','5'],['r','4']]){const r=document.querySelector('[data-lab='+k+']'); r.value=v; r.dispatchEvent(new Event('input'))}})()`);
await settle();
await b.ev(`document.querySelector('[data-lab=free]').click()`);
const w5 = await watch(3000);
if (RM) check(!w5.wave, 'moto libero veloce: niente onda');
else {
  check(w5.vMax > V_MAX, `moto libero veloce: ${(w5.vMax * 100).toFixed(1)} cm/s > 0,8·c′`);
  check([...w5.status].some((x) => x.startsWith('Troppo veloce')), `messaggio: ${[...w5.status].map((x) => `«${x}»`).join(' · ')}`);
  check(w5.cMax > 100 * 0.35, `c′ efficace fino a ${w5.cMax.toFixed(1)} m/s (dissolvenza verso l'istantaneo)`);
}
await b.ev(`document.querySelector('[data-lab=free]').click()`);
await b.ev(`document.querySelector('[data-lab=reset]').click()`);
await settle();
console.log(`problemi: ${problems || 'nessuno'} · errori: ${b.logs.length ? b.logs : 'nessuno'}`);
b.close();
process.exit(0);
