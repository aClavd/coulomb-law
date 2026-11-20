globalThis.USE_GPU = true; // misure con la GPU vera
import { open, OUT, URL_DEV } from './lib.mjs';
const [W, H, DPR, THR, PORT, WHERE] = [+process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5], +process.argv[6], process.argv[7] ?? 'cap-02'];
const b = await open(OUT, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: W < 760 });
await b.send('Page.navigate', { url: URL_DEV }); await b.sleep(4000);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2500);
const top = await b.ev(`document.querySelector('#${WHERE}').getBoundingClientRect().top+scrollY`);
await b.ev(`window.scrollTo(0, ${top + H * 0.6})`); await b.sleep(3000);
if (WHERE === 'cap-04') { await b.ev(`document.querySelector('[data-lab=q2]').value='5'; document.querySelector('[data-lab=q2]').dispatchEvent(new Event('input'))`); await b.ev(`document.querySelector('[data-lab=free]').click()`); await b.sleep(300); }
await b.send('Emulation.setCPUThrottlingRate', { rate: THR });
await b.ev(`(()=>{window.__fr=[];let l=performance.now();const f=t=>{__fr.push(t-l);l=t;requestAnimationFrame(f)};requestAnimationFrame(f)})()`);
await b.send('Profiler.enable'); await b.send('Profiler.setSamplingInterval', { interval: 200 });
await b.send('Profiler.start'); await b.sleep(3000);
const { result: { profile } } = await b.send('Profiler.stop');
const frames = await b.ev('__fr.length'); const free = await b.ev(`document.querySelector('[data-lab=free]')?.getAttribute('aria-pressed')`);
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map(); const dt = profile.timeDeltas; let total = 0;
profile.samples.forEach((id, i) => { const n = byId.get(id); const f = n.callFrame; const k = `${f.functionName || '(anon)'} ${f.url.replace(/.*\/(src|node_modules)\//, '$1/').replace(/\?.*/, '')}:${f.lineNumber + 1}`; const d = dt[i] ?? 0; total += d; self.set(k, (self.get(k) ?? 0) + d); });
console.log(`\n=== ${W}×${H} CPU ×${THR}, ${WHERE}: 3 s, ${frames} frame, libere ${free} ===`);
const busy = [...self].filter(([k]) => !k.startsWith('(idle)')).reduce((a, [, v]) => a + v, 0); console.log(`thread principale occupato: ${(100 * busy / total).toFixed(1)}% → ${(busy / 1000 / frames).toFixed(2)} ms per frame`);
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(`${(100 * v / total).toFixed(1).padStart(5)}%  ${k}`);
b.close(); process.exit(0);
