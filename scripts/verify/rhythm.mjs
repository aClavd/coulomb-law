import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9350)];
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
await b.send('Page.navigate', { url: URL_DEV });
await b.sleep(3500);
await b.ev(`document.querySelector('[data-intro=enter]').click()`);
await b.sleep(2500);
const Hh = await b.ev('innerHeight');
console.log(`\n=== ${await b.ev('innerWidth')}×${Hh} ===`);
// Blocchi come li misura il director; plateau verificato sullo stato bersaglio (esatto, non dipende dagli fps).
const blocks = JSON.parse(await b.ev(`JSON.stringify(__sceneBlocks())`));
const res = JSON.parse(await b.ev(`JSON.stringify(__sceneBlocks().map(bl=>{
  if (bl.lab) return {ok:'—'};
  const from=bl.top-0.7*innerHeight, to=bl.bottom-0.3*innerHeight;
  const ref=JSON.stringify(__sceneTargetAt((from+to)/2));
  let bad=0; for(let k=0;k<=20;k++){ if(JSON.stringify(__sceneTargetAt(from+(to-from)*k/20))!==ref) bad++; }
  return {ok: bad? 'NO ('+bad+'/21 punti diversi)':'sì', mid:(from+to)/2};
}))`));
// Controllo visivo: lettura del pannello a metà banda (dopo che la scena si è assestata).
const mids = [];
for (const r of res) {
  if (!r.mid) { mids.push('—'); continue; }
  await b.ev(`window.scrollTo(0, ${r.mid})`); await b.sleep(2500);
  mids.push(await b.ev(`[...document.querySelectorAll('.readings dd')].map(d=>d.textContent).join(' | ')`));
}
console.log('| passaggio | spazio | plateau prima / dopo |');
console.log('|---|---|---|');
for (let i = 1; i < blocks.length; i++) {
  const p = blocks[i - 1], n = blocks[i];
  const space = Math.round(n.top - p.bottom - 0.4 * Hh);
  console.log(`| ${p.name} → ${n.name} | ${space} px${space < 200 ? ' ⚠' : ''} | ${res[i - 1].ok} / ${res[i].ok} |`);
}
console.log('\nletture a metà blocco:');
blocks.forEach((bl, i) => console.log(`  ${bl.name}: ${mids[i]}`));
if (process.argv[6] === 'titles') {
  const t = await b.ev(`(async()=>{const hs=[...document.querySelectorAll('h1,h2,h3')];let worst=0,where=[];const max=document.documentElement.scrollHeight-innerHeight;
    for(let y=0;y<=max;y+=15){window.scrollTo(0,y);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const vis=hs.filter(h=>{const r=h.getBoundingClientRect();const cs=getComputedStyle(h);return r.height>0&&cs.display!=='none'&&cs.visibility!=='hidden'&&r.bottom>0&&r.top<innerHeight}).map(h=>h.textContent.trim().slice(0,28));
      if(vis.length>worst){worst=vis.length;where=[y,vis]} }
    return JSON.stringify({maxTitoliInsieme:worst, dove:where})})()`);
  console.log('\ntitoli:', t);
}
const warns = b.logs.filter((l) => l.startsWith('warning'));
console.log('warning in console:', warns.length ? warns : 'nessuno');
const errs = b.logs.filter((l) => !l.startsWith('warning'));
console.log('errori:', errs.length ? errs : 'nessuno');
console.log('altezza pagina:', await b.ev('document.documentElement.scrollHeight'), 'px =', (await b.ev('document.documentElement.scrollHeight/innerHeight')).toFixed(1), 'schermate');
b.close();
