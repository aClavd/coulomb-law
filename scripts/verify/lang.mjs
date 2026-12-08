// Lingua: selettore «IT · EN» nella fascia in alto e nell'intro, scelta ricordata, ?lang= che la impone,
// <html lang>, titolo e descrizione, ritorno allo stesso punto dopo il cambio (stessa sezione, stessa
// frazione, voci <details> riaperte) e focus sul selettore; numeri nel formato della lingua.
// Uso: node scripts/verify/lang.mjs <out> <w> <h> [porta]
import { open, URL_DEV } from './lib.mjs';
const [, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +(process.argv[5] ?? 9478)];
const b = await open('.', Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
let fails = 0;
const check = (ok, what) => { if (!ok) fails++; console.log(`${ok ? 'ok ' : 'NO '} ${what}`); };
const go = async (url) => { await b.send('Page.navigate', { url }); };
const fresh = async (url) => {
  await go(URL_DEV);
  await b.waitFor(`document.readyState === 'complete'`);
  await b.ev(`localStorage.clear(); sessionStorage.clear()`);
  await go(url);
};
/** Pagina pronta dopo un ricaricamento (con o senza intro). */
const pageReady = (lang) => b.waitFor(`document.documentElement.lang === '${lang}' && document.querySelector('canvas') && typeof __sceneBlocks === 'function'`, 40000);
const state = () => b.ev(`(()=>{const y=innerHeight*0.55;const s=[...document.querySelectorAll('[data-chapter]')].find(e=>{const r=e.getBoundingClientRect();return r.top<=y&&r.bottom>y});const r=s&&s.getBoundingClientRect();
  return JSON.stringify({lang:document.documentElement.lang,title:document.title,desc:document.querySelector('meta[name=description]').content.slice(0,30),id:s&&s.id,frac:r?(y-r.top)/r.height:null,
  focus:document.activeElement&&document.activeElement.closest('.lang-switch')?document.activeElement.closest('.lang-switch').className.split(' ').pop()+' '+document.activeElement.dataset.lang:(document.activeElement&&document.activeElement.tagName),
  pressed:[...document.querySelectorAll('.lang-bar button')].map(x=>x.dataset.lang+'='+x.getAttribute('aria-pressed')).join(' '),
  open:[...document.querySelectorAll('details[id]')].filter(d=>d.open).map(d=>d.id).join(','),url:location.search})})()`).then(JSON.parse);

// 1. Italiano di partenza; il selettore della fascia è nascosto finché l'intro è aperta.
await fresh(URL_DEV);
await b.ready();
let s = await state();
check(s.lang === 'it' && s.pressed === 'it=true en=false', `partenza: lang=${s.lang}, ${s.pressed}`);
check(await b.ev(`getComputedStyle(document.querySelector('.lang-bar')).visibility`) === 'hidden', 'intro aperta: selettore della fascia nascosto');
// 2. Dall'intro: EN → ricarica, intro di nuovo (non si era entrati), in inglese, focus sul pulsante EN dell'intro.
await b.ev(`document.querySelector('.lang-intro [data-lang=en]').click()`);
check(await pageReady('en'), 'EN dall\'intro: pagina ricaricata in inglese');
await b.waitFor(`document.activeElement && document.activeElement.matches('.lang-intro [data-lang=en]')`, 10000);
s = await state();
check(s.focus === 'lang-intro en' && !!(await b.ev(`!!document.querySelector('.intro')`)), `intro di nuovo, focus su ${s.focus}`);
check(s.title === 'Coulomb LAW' && (await b.ev(`localStorage.getItem('coulomb-lang')`)) === 'en', 'scelta ricordata (localStorage)');
// 3. Entra; numeri in inglese (pannello letture), poi capitolo 03 con la Taratura aperta in parte.
await b.enter();
await b.ev(`window.scrollTo(0, document.querySelector('#cap-03').getBoundingClientRect().top + scrollY + innerHeight * 0.9)`);
await b.sleep(2500);
const F = await b.ev(`document.querySelector('.readings [data-r=F]').textContent`);
check(/^\d\.\d\d/.test(F) && !F.includes(','), `pannello in inglese: F = ${F}`);
await b.ev(`document.querySelector('#tar-numeri').open = true`);
const nums = await b.ev(`document.querySelector('#tar-numeri').textContent.replace(/\\s+/g,' ')`);
check(/19,404/.test(nums) && /7,660/.test(nums) && /December|January|February|March|April|May|June|July|August|September|October|November/.test(nums), `Taratura in inglese: ${nums.match(/[^.]*19,404[^.]*\./)?.[0]?.trim()} · ${nums.match(/build, ([^.]*)\./)?.[1]}`);
const before = await state();
// 4. Dalla fascia: IT → ricarica, niente intro, stessa sezione e stessa frazione, voce riaperta, focus su IT.
await b.ev(`document.querySelector('.lang-bar [data-lang=it]').click()`);
check(await pageReady('it'), 'IT dalla fascia: pagina ricaricata in italiano');
await b.waitFor(`document.activeElement && document.activeElement.matches('.lang-bar [data-lang=it]')`, 15000);
await b.sleep(500);
s = await state();
check(!(await b.ev(`!!document.querySelector('.intro')`)), 'niente intro dopo il cambio dalla fascia');
check(s.id === before.id && Math.abs(s.frac - before.frac) < 0.02, `stesso punto: ${before.id} ${before.frac?.toFixed(3)} → ${s.id} ${s.frac?.toFixed(3)}`);
check(s.open.split(',').includes('tar-numeri'), `voci riaperte: ${s.open}`);
check(s.focus === 'lang-bar it' && s.pressed === 'it=true en=false', `focus su ${s.focus}, ${s.pressed}`);
// 5. ?lang=en impone l'inglese anche con l'italiano ricordato, senza cambiare la scelta ricordata.
await go(`${URL_DEV}?lang=en`);
check(await pageReady('en'), '?lang=en impone l\'inglese');
check((await b.ev(`localStorage.getItem('coulomb-lang')`)) === 'it', '?lang=en non cambia la scelta ricordata');
// 6. Con ?lang=en nell'indirizzo, scegliere IT aggiorna l'indirizzo (?lang=it).
await b.waitFor(`document.querySelector('.lang-bar [data-lang=it]')`);
await b.ev(`document.documentElement.classList.contains('is-entered') || document.querySelector('[data-intro=enter]')?.click()`);
await b.sleep(1500);
await b.ev(`document.querySelector('.lang-bar [data-lang=it]').click()`);
check(await pageReady('it'), 'IT con ?lang=en nell\'indirizzo');
s = await state();
check(s.url === '?lang=it', `indirizzo: ${s.url}`);
// 7. Tastiera: Tab arriva ai pulsanti della fascia, Invio sceglie la lingua.
await b.waitFor(`document.querySelector('.lang-bar [data-lang=en]')`);
await b.ev(`document.querySelector('.lang-bar [data-lang=it]').focus()`);
await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
const onEn = await b.ev(`document.activeElement.matches('.lang-bar [data-lang=en]')`);
check(onEn, 'Tab da IT a EN nella fascia');
await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
check(await pageReady('en'), 'Invio su EN: inglese');
// La fascia: una riga sola, dentro la finestra, niente scroll orizzontale.
await b.waitFor(`document.documentElement.classList.contains('is-entered')`);
const bar = JSON.parse(await b.ev(`JSON.stringify((()=>{const r=document.querySelector('.chapter-indicator').getBoundingClientRect();const l=document.querySelector('.lang-bar').getBoundingClientRect();return {h:r.height,right:l.right,top:l.top,bottom:l.bottom,ci:document.querySelector('.ci-text').getBoundingClientRect().top,sw:document.documentElement.scrollWidth}})())`));
check(bar.right <= W && bar.sw <= W, `fascia: selettore dentro la finestra (destra ${bar.right.toFixed(0)} di ${W}), niente scroll orizzontale (${bar.sw})`);
console.log(`fascia alta ${bar.h.toFixed(0)} px, selettore ${bar.top.toFixed(0)}–${bar.bottom.toFixed(0)}`);
// Torna all'italiano per non lasciare la scelta nel profilo.
await b.ev(`localStorage.clear(); sessionStorage.clear()`);
console.log(`errori: ${b.logs.length ? b.logs : 'nessuno'}`);
console.log(fails ? `PROBLEMI: ${fails}` : 'tutto ok');
b.close();
process.exit(fails ? 1 : 0);
