import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9395)];
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
await b.send('Page.navigate', { url: URL_DEV });
await b.sleep(3500);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2000);
console.log(`\n=== ${W}×${H} ===`);
const bl = JSON.parse(await b.ev(`JSON.stringify(__sceneBlocks().filter(x=>x.name.includes('riga per')||x.name.includes('law-marker')))`));
const mid = (x) => (x.top - 0.7 * H + x.bottom - 0.3 * H) / 2;
// Mobile: il testo scorre sopra la scena (una colonna); si controlla nella posizione di lettura:
// blocco con il testo da metà schermo, grafico mentre la sezione è ferma (sticky).
const unpin = await b.ev(`(()=>{const r=document.querySelector('.law-scrub').getBoundingClientRect();return r.bottom+scrollY-innerHeight})()`);
const mobile = W < 760;
const readY = (x, i) => (!mobile ? mid(x) : i === 0 ? x.top - 0.5 * H : Math.min(mid(x), unpin - 10));
const spots0 = [
  ['formula, 30 cm', mid(bl[0])],
  ['grafico 30 cm', mid(bl[1])],
  ['passaggio 30→15', (bl[1].bottom - 0.3 * H + bl[2].top - 0.7 * H) / 2],
  ['grafico 15 cm', mid(bl[2])],
  ['passaggio 15→7,5', (bl[2].bottom - 0.3 * H + bl[3].top - 0.7 * H) / 2],
  ['grafico 7,5 cm', mid(bl[3])],
];
const spots = spots0.map(([n, y], k) => [n, ({ 0: readY(bl[0], 0), 1: readY(bl[1], 1), 3: readY(bl[2], 2), 5: readY(bl[3], 3) })[k] ?? y]);
const CHECK = `(()=>{
  const hit=(a,r)=>a.left<r.right&&a.right>r.left&&a.top<r.bottom&&a.bottom>r.top;
  const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}};
  const g=__sceneGeometry();
  const labels=[...document.querySelectorAll('.arrow-label')].filter(e=>+getComputedStyle(e).opacity>0.05);
  const sel='.chapter-col h2,.chapter-col h3,.chapter-col p,.chapter-col dl,.chapter-col .formula,.chapter-col svg,.chapter-col figcaption,.readings,.chapter-indicator';
  const others=[...document.querySelectorAll(sel)].filter(e=>getComputedStyle(e).display!=='none').map(e=>({name:(e.className.baseVal??e.className)+' «'+e.textContent.trim().slice(0,20)+'»',r:rect(e)})).filter(o=>o.r.right>o.r.left&&o.r.bottom>0&&o.r.top<innerHeight);
  const scene=[...g.charges.map((c,i)=>({name:'carica '+(i+1),r:c})),...g.arrows.map((a,i)=>({name:'freccia '+(i+1),r:a}))];
  const out=labels.map((e,i)=>{const r=rect(e);const cs=getComputedStyle(e);
    const bad=[...others,...scene].filter(o=>hit(r,o.r)).map(o=>o.name);
    labels.forEach((f,j)=>{if(j!==i&&hit(r,rect(f)))bad.push('altra etichetta')});
    if(r.left<0||r.right>document.documentElement.clientWidth||r.top<0||r.bottom>innerHeight)bad.push('fuori schermo');
    return {text:e.textContent,size:cs.fontSize,color:cs.color,cls:e.className,bad};
  });
  return JSON.stringify(out);
})()`;
for (const [name, y] of spots) {
  await b.ev(`window.scrollTo(0, ${y})`); await b.sleep(5000);
  const res = JSON.parse(await b.ev(CHECK));
  console.log(`${name}: ${res.length} etichette · ${res.map((r) => `${r.text} ${r.size} ${r.cls.includes('pos') ? 'caldo' : r.cls.includes('neg') ? 'freddo' : '?'} ${r.color}${r.bad.length ? ' TOCCA: ' + r.bad.join(', ') : ''}`).join(' | ')}`);
  if (name.startsWith('grafico 30') || name.startsWith('grafico 7')) await b.shot(`lb-${name.includes('30') ? '30' : '75'}-${W}`);
}
// fuori dal capitolo 03 nessuna etichetta
for (const name of ['seconda carica', 'Le tue mani']) {
  const y = await b.ev(`(()=>{const x=__sceneBlocks().find(b=>b.name.includes(${JSON.stringify(name)}));return (x.top-0.7*innerHeight+x.bottom-0.3*innerHeight)/2})()`);
  await b.ev(`window.scrollTo(0, ${y})`); await b.sleep(4000);
  console.log(`${name}: etichette visibili ${await b.ev(`[...document.querySelectorAll('.arrow-label')].filter(e=>+getComputedStyle(e).opacity>0.05).length`)}`);
}
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close();
