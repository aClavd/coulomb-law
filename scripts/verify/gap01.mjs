// Cap. 01, primo blocco su mobile: spazio minimo sopra il titolo perché a metà banda
// nessuna riga di testo copra la sferetta. node scripts/verify/gap01.mjs <out> <w> <h> [porta]
globalThis.USE_GPU = true;
import { open, URL_DEV } from './lib.mjs';
const [OUT, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9631)];
const b = await open(OUT, 500, H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: true });
await b.send('Page.navigate', { url: URL_DEV });
await b.ready(); await b.enter();
const test = async (S) => {
  await b.ev(`(()=>{let st=document.getElementById('gap-test');if(!st){st=document.createElement('style');st.id='gap-test';document.head.appendChild(st)}
    st.textContent='#c01-title{padding-top:${S}px !important}';window.dispatchEvent(new Event('resize'))})()`);
  await b.sleep(900);
  return JSON.parse(await b.ev(`(async()=>{const bl=__sceneBlocks()[0];const mid=(bl.top-0.7*innerHeight+bl.bottom-0.3*innerHeight)/2;
    window.scrollTo(0,mid);await new Promise(r=>setTimeout(r,700));
    const c=__sceneGeometry().charges[0];const blk=document.querySelector('#cap-01 .block');
    const lines=[...blk.querySelectorAll('h2,p')].flatMap(el=>{const r=document.createRange();r.selectNodeContents(el);return [...r.getClientRects()]}).filter(r=>r.width>0);
    const hit=lines.filter(l=>l.left<c.right&&l.right>c.left&&l.top<c.bottom&&l.bottom>c.top).length;
    const top=Math.min(...lines.map(l=>l.top)), bottom=Math.max(...lines.map(l=>l.bottom));
    const bar=document.querySelector('.readings').getBoundingClientRect().top;
    return JSON.stringify({hit, sphere:[Math.round(c.top),Math.round(c.bottom)], text:[Math.round(top),Math.round(bottom)], bar:Math.round(bar), mid:Math.round(mid)})})()`));
};
const r0 = await test(0); console.log(`${W}×${H} senza spazio:`, JSON.stringify(r0));
let lo = 0, hi = 400;
while (hi - lo > 2) { const m = Math.round((lo + hi) / 2); const r = await test(m); if (r.hit === 0) hi = m; else lo = m; }
const r = await test(hi);
console.log(`${W}×${H} minimo ${hi} px (${(hi / H * 100).toFixed(1)} svh):`, JSON.stringify(r));
console.log('errori:', b.logs.filter(l => !l.includes('plateau')).length ? b.logs : 'nessuno', '· plateau:', b.logs.filter(l => l.includes('plateau')));
b.close();
process.exit(0);
