globalThis.USE_GPU = true; // fotogramma disegnato con la GPU vera, come per le misure
// Immagine di anteprima dei link (og:image, twitter:image): public/og.jpg, 1200×630.
// Uso: node scripts/verify/anteprima.mjs [porta CDP], con il server di sviluppo (COULOMB_URL, agganci della scena).
// Un fotogramma vero della scena: secondo blocco del cap. 02 (+2 e −2 µC, segni opposti), campo pieno,
// frecce delle forze; tutto il resto della pagina nascosto (testo, pannello, indicatore, etichette) e il
// titolo del sito («Coulomb LAW», Inter 300 come l'h1) nella colonna di sinistra, dove nel sito c'è il testo.
// Schermata a DPR 2 (2400×1260, in $VERIFY_OUT), ridotta a 1200×630 e salvata in JPEG con sips (macOS).
import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { open, OUT, URL_DEV, T } from './lib.mjs';
const PORT = +(process.argv[2] ?? 9611);
const W = 1200, H = 630;
const DEST = join(import.meta.dirname, '../../public/og.jpg');
const b = await open(OUT, W, H + 100, PORT);
try {
  await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: false });
  await b.send('Page.navigate', { url: URL_DEV });
  await b.ready();
  await b.enter();
  const blocks = JSON.parse(await b.ev('JSON.stringify(__sceneBlocks())'));
  const blk = blocks[blocks.findIndex((x) => x.name.includes(T.ch02.title)) + 1];
  console.log('blocco:', blk.name);
  // A metà del plateau del blocco (come cam01.mjs).
  await b.ev(`window.scrollTo(0, ${Math.round((blk.top - 0.7 * H + blk.bottom - 0.3 * H) / 2)})`);
  const arrived = await b.waitFor('Math.abs(__sceneShown().q2 + 2) < 0.01 && Math.abs(__sceneShown().camYaw + 8) < 0.05', 20000);
  const full = await b.waitFor('__sceneShown().reach > 0.999', 20000);
  if (!arrived || !full) throw new Error(`scena non arrivata (stato ${arrived}, campo pieno ${full})`);
  await b.sleep(3000); // particelle a regime
  await b.ev(`(()=>{
    const st = document.createElement('style');
    st.textContent = 'body > :not(canvas.scene):not(.og-title){visibility:hidden !important} html{cursor:none;scrollbar-width:none} ::-webkit-scrollbar{display:none}';
    document.head.append(st);
    const t = document.createElement('div');
    t.className = 'og-title';
    t.innerHTML = 'Coulomb<br><em>LAW</em>';
    Object.assign(t.style, { position: 'fixed', left: '64px', top: '50%', transform: 'translateY(-50%)', zIndex: 10,
      font: '300 96px/1 var(--sans)', letterSpacing: '-0.035em', color: 'var(--text)' });
    document.body.append(t);
  })()`);
  await b.ev('document.fonts.ready.then(() => true)');
  await b.sleep(800);
  await b.shot('anteprima-2x');
  const raw = join(OUT, 'anteprima-2x.png');
  const r = spawnSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', '-z', String(H), String(W), raw, '--out', DEST]);
  if (r.status !== 0) throw new Error('sips: ' + r.stderr);
  console.log(`public/og.jpg: ${W}×${H}, ${(statSync(DEST).size / 1e3).toFixed(0)} kB (sotto 300) · schermata a DPR 2: ${raw}`);
  console.log('errori:', b.logs.filter((l) => !l.includes('plateau stretti')).length ? b.logs : 'nessuno');
} finally { b.close(); }
