import { open, URL_DEV } from './lib.mjs';
const [S, W, H, PORT] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5]];
// Con "taratura-aperta" tutte le voci della Taratura sono aperte durante le verifiche (contrasto, nomi, Tab).
const OPEN = process.argv.includes('taratura-aperta');
const b = await open(S, Math.max(W, 500), H + 100, PORT);
await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 760 });
await b.send('Page.navigate', { url: URL_DEV });
await b.ready();
console.log(`\n=== ${W}×${H}${OPEN ? ' · Taratura aperta' : ' · Taratura chiusa'} ===`);
// 1. Intro: Tab dentro il dialogo
const key = async (k = 'Tab', shift = false) => {
  const code = { Tab: ['Tab', 9], Enter: ['Enter', 13] }[k];
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: code[0], windowsVirtualKeyCode: code[1], modifiers: shift ? 8 : 0 });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: code[0], windowsVirtualKeyCode: code[1], modifiers: shift ? 8 : 0 });
};
const desc = `(()=>{const e=document.activeElement; if(!e||e===document.body) return 'body'; const t=(e.getAttribute('aria-label')||e.textContent||e.dataset.lab||e.dataset.hand||'').trim().replace(/\\s+/g,' ').slice(0,40); const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); const vis=r.bottom>0&&r.top<innerHeight&&r.width>0; const ring=cs.outlineStyle!=='none'&&parseFloat(cs.outlineWidth)>0 || e.classList.contains('btn-bracket') && getComputedStyle(e).getPropertyValue('--br').trim()!=='' ; return e.tagName.toLowerCase()+(e.type?'['+e.type+']':'')+' «'+t+'»'+(vis?'':' FUORI SCHERMO')+(ring?'':' SENZA CONTORNO')})()`;
const order = [];
for (let i = 0; i < 3; i++) { await key(); await b.sleep(150); order.push(await b.ev(desc)); }
console.log('intro, Tab ×3:', order.join(' → '));
await b.enter();
console.log('dopo Entra, focus:', await b.ev(desc));
if (OPEN) await b.ev(`document.querySelectorAll('#taratura details').forEach(d=>d.open=true)`);
// 2. Titoli
console.log('titoli:', await b.ev(`[...document.querySelectorAll('h1,h2,h3')].map(h=>h.tagName+' '+h.textContent.trim().replace(/\\s+/g,' ')).join(' | ')`));
// 3. Contrasto di ogni testo visibile (sfondo: primo antenato opaco, altrimenti --bg)
const contrast = JSON.parse(await b.ev(`JSON.stringify((()=>{
  const lum=(c)=>{const m=c.match(/[\\d.]+/g).map(Number);const f=(v)=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4};return [0.2126*f(m[0])+0.7152*f(m[1])+0.0722*f(m[2]), m[3]??1]};
  const bgOf=(e)=>{for(let n=e;n;n=n.parentElement){const c=getComputedStyle(n).backgroundColor; const a=(c.match(/[\\d.]+/g)||[]).map(Number); if(a.length&&(a[3]===undefined||a[3]>0.5)) return c;} return 'rgb(5,9,19)'};
  const out={}; const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for(let t;(t=walker.nextNode());){ if(!t.textContent.trim()) continue; const e=t.parentElement; if(e.closest('[aria-hidden=true] svg, noscript, script, style')) continue; const cs=getComputedStyle(e);
    if(cs.visibility==='hidden'||cs.display==='none'||e.closest('[hidden]')) continue; const r=e.getBoundingClientRect(); if(!r.width) continue;
    if(e.closest('.sr-only')) continue;
    const [L1,a]=lum(cs.color); const [L2]=lum(bgOf(e)); const ratio=(Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);
    const size=parseFloat(cs.fontSize); const big=size>=24||(size>=18.66&&+cs.fontWeight>=700); const need=big?3:4.5;
    const k=cs.color+' su '+bgOf(e)+' '+size+'px'; if(!out[k]) out[k]={ratio:+ratio.toFixed(2), need, alpha:a, n:0, es:e.className||e.tagName}; out[k].n++; }
  return out; })())`));
const bad = Object.entries(contrast).filter(([, v]) => v.ratio < v.need || v.alpha < 1);
console.log(`contrasto: ${Object.keys(contrast).length} combinazioni colore/sfondo/corpo; sotto soglia o semitrasparenti: ${bad.length ? '' : 'nessuna'}`);
for (const [k, v] of bad) console.log(`  ${k}: ${v.ratio}:1 (serve ${v.need}), alfa ${v.alpha}, ${v.n} testi, es. ${v.es}`);
console.log('  minimo:', Math.min(...Object.values(contrast).map((v) => v.ratio)));
// 4. Controlli senza nome (albero di accessibilità)
const ax = await b.send('Accessibility.getFullAXTree');
const nodes = ax.result.nodes.filter((n) => !n.ignored && ['button', 'slider', 'link', 'textbox', 'checkbox'].includes(n.role?.value));
const noName = nodes.filter((n) => !n.name?.value?.trim());
console.log(`controlli: ${nodes.length}, senza nome: ${noName.length ? noName.map((n) => n.role.value).join(', ') : 'nessuno'}`);
console.log('  aria-valuetext nel DOM:', await b.ev(`[...document.querySelectorAll('input[type=range]')].map(i=>i.getAttribute('aria-valuetext')).join(' · ')`));
console.log('  slider:', nodes.filter((n) => n.role.value === 'slider').map((n) => `«${n.name.value}» = ${n.properties?.find((p) => p.name === 'valuetext')?.value?.value ?? n.value?.value}`).join(' · '));
// 5. Giro con il Tab dal titolo in giù
await b.ev(`document.querySelector('#site-title').focus()`);
const seen = [];
for (let i = 0; i < 40; i++) { await key(); await b.sleep(400); const d = await b.ev(desc); seen.push(d); if (d === 'body' || seen.length >= 16) break; }
console.log(`Tab dal titolo (${seen.length}):`); for (const s of seen) console.log('  ' + s);
// 6. Taratura e rimandi «→ come funziona»: nomi accessibili e giro con il Tab dal rimando «→ fonti e crediti» dell'epilogo
//    (dopo vengono le voci della Taratura, la firma e «Torna all'inizio», in fondo alla pagina).
const how = await b.ev(`JSON.stringify([...document.querySelectorAll('a[data-how]')].map(a=>a.getAttribute('aria-label')+' → #'+a.hash.slice(1)+(document.getElementById(a.hash.slice(1))?'':' MANCA')))`);
console.log('rimandi:', JSON.parse(how).join(' · '));
console.log('voci della Taratura:', await b.ev(`[...document.querySelectorAll('#taratura details')].map(d=>d.querySelector('summary').textContent+(d.open?' (aperta)':' (chiusa)')).join(' · ')`));
await b.ev(`document.querySelector('#epilogo a[data-how]').focus()`);
const tar = [];
for (let i = 0; i < 9; i++) { await key(); await b.sleep(250); const d = await b.ev(desc); tar.push(d); if (d === 'body') break; }
console.log(`Tab da «→ fonti e crediti» (${tar.length}):`); for (const s of tar) console.log('  ' + s);
// 7. Nessuna lineetta lunga (—) nel testo visibile (in cima, a metà e in fondo alla pagina; indicatore compreso).
const dashes = new Set();
for (const f of [0, 0.5, 1]) {
  await b.ev(`window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * ${f})`); await b.sleep(900);
  for (const t of JSON.parse(await b.ev(`JSON.stringify(document.body.innerText.split('\\n').filter(l => l.includes('—')))`))) dashes.add(t.trim());
}
console.log(`lineette lunghe nel testo visibile: ${dashes.size ? [...dashes].map((t) => `«${t}»`).join(' · ') : 'nessuna'}`);
console.log('errori:', b.logs.length ? b.logs : 'nessuno');
b.close(); process.exit(0);
