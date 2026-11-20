import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5]];
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
await b.send('Page.navigate', { url: URL_DEV });
await b.sleep(3500);
await b.ev(`document.querySelector('[data-intro=enter]').click()`); await b.sleep(2500);
const blocks = JSON.parse(await b.ev(`JSON.stringify(__sceneBlocks().filter(x=>/Quello|modello/.test(x.name)))`));
let i = 0;
for (const bl of blocks) {
  const mid = (bl.top - 0.7 * H + bl.bottom - 0.3 * H) / 2;
  await b.ev(`window.scrollTo(0, ${mid})`); await b.sleep(4000);
  const r = await b.ev(`[...document.querySelectorAll('.readings dd')].map(d=>d.textContent).join(' | ') + ' · ' + document.querySelector('.chapter-indicator').textContent.replace(/\\s+/g,' ').trim()`);
  console.log(`${W}×${H} ${bl.name}: ${r}`);
  await b.shot(`epi-${++i}-${W}`);
}
await b.ev(`document.querySelector('[data-epilogue=top]').click()`); await b.sleep(2500);
console.log(`dopo "Torna all'inizio": scrollY ${await b.ev('scrollY')}, focus su ${await b.ev('document.activeElement.id')}, indicatore ${await b.ev(`document.querySelector('.chapter-indicator').textContent.replace(/\\s+/g,' ').trim()`)}`);
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close(); process.exit(0);
