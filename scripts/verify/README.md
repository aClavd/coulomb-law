# Verifiche nel browser

Script Node (nessuna dipendenza) che pilotano un Chrome headless via CDP
(Chrome for Testing, vedi sotto) e
stampano risultati leggibili. Servono per la regressione dopo ogni modifica
alla scena, ai capitoli o al capitolo 05. Non sostituiscono i test unitari
(`npm test`): misurano layout, inquadratura, ritmo dello scroll, accessibilità
e prestazioni nella pagina vera.

## Prima di partire

- Server di sviluppo sulla porta 5179: `npm run dev -- --port 5179`
  (oppure `COULOMB_URL=http://localhost:5173/` per usarne un altro).
- Per `perf.mjs` (senza `COULOMB_URL`): build e anteprima sulla 4179,
  `npm run build && npm run preview -- --port 4179` (`COULOMB_PREVIEW_URL` per cambiarla).
- Chrome for Testing (vedi «Il Chrome delle verifiche»; `CHROME_PATH` per usare un altro eseguibile).
- Output (schermate, profili di Chrome) in `$VERIFY_OUT`, predefinito
  `$TMPDIR/coulomb-verify`, mai nel repository.

Argomenti comuni: `node scripts/verify/<script>.mjs <cartella output> <larghezza> <altezza> <porta CDP>`.
**In inglese:** `?lang=en` in `COULOMB_URL` (es. `COULOMB_URL='http://localhost:5189/?lang=en'`).
Gli script cercano blocchi e messaggi con i testi di `src/i18n` nella lingua dell'URL (`T` e `LANG`
in `lib.mjs`: `T.ch01.h3More`, `T.lab.msgFast`…), mai con frasi scritte a mano; `lang.mjs` parte
sempre dall'italiano (usare l'URL senza `?lang=`).
**Come un telefono:** `COULOMB_TOUCH=1` emula uno schermo touch (`(hover: none)`, `(pointer: coarse)`):
niente Lenis (si scarica solo con mouse o trackpad) e niente cursore «carica di prova». Le dimensioni
restano quelle date (es. `COULOMB_TOUCH=1 bash run_all.sh 375 812 3`); senza, 375×812 è una finestra
stretta con il mouse, quindi con Lenis.
Le dimensioni di riferimento sono 1440×900, 1280×720 e 375×812.
`titles`, `dust`, `labviews` e `cursor` accettano `reduce` come ultimo argomento
(emula `prefers-reduced-motion: reduce`).

## Attese

Niente attese a tempo fisso all'avvio: `b.ready()` (in `lib.mjs`) aspetta il
pulsante Entra, il canvas e gli agganci della scena (`__sceneBlocks`), anche se
il server di sviluppo sta ricompilando le dipendenze e ricarica la pagina;
`b.enter()` clicca Entra e aspetta che l'intro sia rimossa e le particelle
raccolte nella carica (`__sceneGather() = 1`). Se la pagina non arriva entro
40 s lo script si ferma con un messaggio chiaro invece di proseguire a vuoto.

## Script

| Script | Cosa controlla |
|---|---|
| `run_all.sh <w> <h> <cifra>` | i cinque qui sotto in fila, un file di risultati ciascuno |
| `rhythm.mjs` | spazio tra i blocchi (plateau ≥ 200 px), warning della console, letture a metà banda |
| `fit.mjs` | cariche e frecce sempre nello spazio libero, mai su testo o pannello (tabella `tocca?`); nel laboratorio anche +2/+4 µC libere: la distanza non diminuisce mai, inquadratura controllata in volo (r ≥ 30 cm), poi simulazione ferma con il messaggio delle cariche uscite dalla vista e Ripristina in evidenza (segue lo stato, non il tempo: non dipende dalla velocità della macchina) |
| `labels.mjs` | etichette ×1 / ×4 / ×16 del capitolo 03 (12 px, colore della carica) |
| `cam01.mjs` | camera del capitolo 01 (si allontana solo nel vuoto prima del 02) |
| `arrows.mjs` | frecce dalla superficie (coda a R dal centro, dal lato della forza), verso giusto, niente sopra il conduttore (punta oltre la superficie), scala log ≥ 0,16 unità, lineare 1 : 4 : 16 |
| `cursor.mjs` | cursore "carica di prova": stati a/b/c/d, E confrontato con fieldAt, E ≈ 0 al punto neutro |
| `labviews.mjs` | laboratorio, viste 3D e Sezione: inquadratura e spazio libero |
| `titles.mjs` | titoli parola per parola (A20) |
| `dust.mjs` | parallax della polvere (±50 px, fermo nel laboratorio e con riduci movimento) |
| `epi.mjs` | epilogo: letture, indicatore, "Torna all'inizio" (scroll 0, focus sul titolo) |
| `hand.mjs <…> allow\|deny` | capitolo 05 con webcam finta: niente caricato prima del pulsante, solo richieste locali, HUD, uscita (tracce `ended`), permesso negato, 375 px. Va anche sulla build (anteprima o indirizzo pubblico in `COULOMB_URL`): senza agganci di sviluppo legge fase e tracce dalla pagina e salta il controllo dell'HUD contro la scena |
| `calib.mjs` | calibrazione con frame finti iniettati (`__handInject`): mano che entra, attesa, salto, riuscita, "Riprova" |
| `cams.mjs` | due webcam finte: menu, cambio, webcam scollegata, riaccensione sulla stessa |
| `iframe.mjs <out> <w> <h> [porta] [porta della pagina esterna]` | modo anteprima (`?anteprima=1`): da solo (niente intro né Lenis, parte nel tratto del primo blocco del capitolo 02 con le due cariche già in scena, link esterni in una scheda nuova, capitolo 05 senza pulsante della webcam, fino in fondo con la rotella, webcam chiesta 0 volte, niente audio né MediaPipe) e dentro l'iframe di un portfolio finto servito dallo script su `127.0.0.1` (altra origine, attributi dell'iframe come nel portfolio: `allow` vuoto, `sandbox="allow-scripts allow-same-origin"`): la rotella scorre l'iframe, e in cima e in fondo passa alla pagina esterna. Gli avvisi «plateau stretti» (iframe basso) si stampano a parte |
| `labonly.mjs <out> <w> <h> [porta] [porta della pagina esterna]` | solo il laboratorio (`?anteprima=laboratorio`), alle misure del portfolio (864×540, 768×480, 1100×690): nella pagina solo il capitolo 04, nessun testo visibile oltre letture, slider e pulsanti, nessuno scroll, letture in una riga e slider in fila, pulsanti e cariche dentro la finestra (cariche sopra la fascia), la rotella non scorre, trascinamento della carica 2, orbita, slider da tastiera, niente webcam né MediaPipe; dentro un iframe della stessa misura su un'altra origine (attributi del portfolio): `lab-pronto` e nessun altro dato, la rotella scorre la pagina esterna, disegno fermo con l'iframe fuori vista e di nuovo acceso. Schermata `labonly-<w>x<h>.png` |
| `a11y.mjs <out> <w> <h> <porta> [taratura-aperta]` | Tab nell'intro, titoli, contrasto di ogni testo, controlli senza nome, giro completo col Tab; rimandi «→ come funziona» (nome e ancora), voci della Taratura e Tab da «Torna all'inizio»; con `taratura-aperta` tutte le voci aperte |
| `labwave.mjs <out> <w> <h> [porta] [reduce] [shots]` | onda nel laboratorio: trascinamento (v ≤ 0,8·c′, nota «luce rallentata», pannello «In transito»), poi Coulomb a onda finita; slider r; Ripristina; moto libero lento (forze ritardate, contatto +2/−2: scariche e ferme) e veloce (messaggio, c′ efficace verso l'istantaneo, cariche volate via: simulazione ferma, Ripristina in evidenza e subito a posto); contatto +3/−1 → +1/+1 che si respingono. Con `reduce`: niente onda, spostamenti immediati, forze istantanee. Con `shots`: 4 fotogrammi in 3D e in Sezione (i controlli in quel modo non contano: le schermate rallentano l'orologio) |
| `labselect.mjs <out> <w> <h> [porta] [shot]` | laboratorio: trascinare una carica o il vuoto (3D) non seleziona testo; dopo la selezione funziona; con `shot` schermata del pannello dopo il trascinamento |
| `glyphs.mjs <out> <w> <h> [porta]` | segni speciali (pedici, apici, ∝ ≈ → ≤ ≥ ∞, greco) in tutto il sito: i caratteri usati davvero da Chrome (`CSS.getPlatformFontsForNode`) devono essere Inter, IBM Plex Mono o i Noto di `src/fonts`, mai di sistema |
| `perf.mjs <w> <h> <dpr> <cpu×> <porta> [salva]` | sulla build, con la GPU vera: caricamento, DPR del canvas, fps su tutto lo scroll, byte scaricati alla prima visita (cache spenta, compressi, solo i file caricati), laboratorio con le cariche libere; con `salva` anche il lavoro per fotogramma senza vsync (stesso scroll in un secondo Chrome, porta + 1, `--disable-gpu-vsync --disable-frame-rate-limit`, a primo Chrome chiuso), e tutto, con data e dispositivo, va in `perf-ultima.json` (versionato: la legge la Taratura alla build, con la sua data, separata da quella della build). Indirizzo: `COULOMB_URL` se c'è, altrimenti l'anteprima (`COULOMB_PREVIEW_URL`, 4179). **Misura della Taratura solo sul sito pubblico** (`salva` con un indirizzo locale si ferma): dopo il deploy `COULOMB_URL=https://coulomb-law-nu.vercel.app/ node perf.mjs 1440 900 2 1 <porta> salva`, commit del file (con indirizzo e compressione) e push (Vercel rifà la build) |
| `anteprima.mjs [porta]` | immagine di anteprima dei link `public/og.jpg` (1200×630, JPEG 90): GPU vera, server di sviluppo, secondo blocco del cap. 02 (+2 / −2 µC) a campo pieno, pagina nascosta tranne la scena, titolo «Coulomb LAW» come l'h1; schermata a DPR 2 ridotta con `sips` (macOS) |
| `textfit.mjs <out> <w> <h> [porta] [shots <cartella>]` | testi nel loro spazio, in ogni lingua: intro, indicatore e selettore IT · EN, pannello (4 colonne su telefono) in ogni capitolo, grafico del cap. 03, pulsanti e messaggio più lungo del laboratorio, HUD della mano con tutte le sue scritte (webcam finta, desktop), epilogo, Taratura aperta, firma; in inglese nessuna virgola decimale (testo, SVG, `aria-label`, `aria-valuetext`). Con `shots`: intro, cap. 01, cap. 03, laboratorio con «Più dettagli», cap. 05 (HUD su desktop), epilogo, Taratura aperta, firma. Esce con 1 se qualcosa non va |
| `gap01.mjs <out> <w> <h> [porta]` | mobile, cap. 01 primo blocco: spazio minimo sopra il titolo perché a metà banda nessuna riga copra la sferetta (da qui il valore in `chapters.css`) |
| `lang.mjs <out> <w> <h> [porta]` | lingua: italiano di partenza; selettore della fascia nascosto con l'intro aperta; EN dall'intro (ricarica, intro di nuovo, focus su EN, scelta ricordata); numeri inglesi nel pannello e nella Taratura (19,404, data in inglese); IT dalla fascia (niente intro, stessa sezione e frazione, voce riaperta, focus su IT); `?lang=en` impone senza cambiare la scelta ricordata e si aggiorna a `?lang=it`; Tab e Invio sul selettore; fascia dentro la finestra. Esce con 1 se qualcosa non va |
| `tarDim.mjs <w> <h> [porta] [dim,dim,…]` | mobile, Taratura con tutte le voci aperte: per ogni dim provato, righe di testo con più del 2% dei pixel sopra una parte della scena su cui il loro colore scende sotto 4,5:1 (schermata della sola scena, righe sotto barra e indicatore escluse) |
| `wave03.mjs <out> <w> <h> [porta] [gpu] [reduce]` | onda nel capitolo 03 (prima aspetta che finisca l'onda del salto iniziale, con r = 30 cm e q = +2 µC): passaggi 30 → 15 → 7,5 cm a tempo fisso, picco della forza, ms del ritracciamento; sui plateau onda finita, F₁ = F₂ = Coulomb, etichette ×4 / ×16; nota «luce rallentata» accesa solo durante l'onda, senza regione live, mai sopra cariche, frecce o etichette; con `reduce` spostamento immediato, niente onda né nota |
| `lookdev.mjs <out> <w> <h> <dpr> [porta]` | `/lookdev.html` (server di sviluppo, GPU vera): schermate di "valori proposti" e "tutto acceso" su desktop e telefono, ms per frame senza vsync, budget; onda (q₂ si sposta di 5 cm): schermate durante il passaggio e ms del ritracciamento; forze dal campo con il ritardo (q₂ da sola e cap. 03 30 → 15 cm); riduci movimento (spostamento immediato, niente onda) |
| `prof.mjs <w> <h> <dpr> <cpu×> <porta> <id sezione>` | profilo CPU di 3 s (con `cap-04`: cariche libere) |

## Il Chrome delle verifiche

I Chrome di prova non devono intralciare il Chrome di chi lavora né chiedere
niente a macOS. Tutto questo sta in `open()` di `lib.mjs`: uno script nuovo
deve aprire Chrome da lì, mai da solo.

- **Un'altra app, non Chrome.** Anche headless, il Chrome di `/Applications`
  si registra presso macOS come `com.google.Chrome` (tipo «BackgroundOnly»,
  si vede con `lsappinfo list`). Finché gira, un clic sull'icona di Chrome nel
  Dock riattiva lui, che non ha finestre, e il tuo Chrome sembra non aprirsi.
  Per questo gli script usano **Chrome for Testing**
  (`com.google.chrome.for.testing`, un'app separata, stesso motore): il più
  recente tra quelli in `~/Library/Caches/ms-playwright/chromium-*` e
  `~/.cache/puppeteer/chrome/*`. Se non c'è (per esempio dopo aver svuotato
  la cache di Playwright) lo script si ferma subito con un messaggio e il
  comando per reinstallarlo, senza ripiegare sul tuo Chrome:
  `npx playwright install chromium` oppure
  `npx @puppeteer/browsers install chrome@stable --path ~/.cache/puppeteer`.
- **Sempre headless**, anche con la GPU vera (`USE_GPU`: `perf.mjs`,
  `prof.mjs`, `lookdev.mjs`, `gap01.mjs`, `wave03.mjs … gpu`): nessuna
  finestra, nessuna icona nel Dock, mai l'app attiva. Senza `USE_GPU` WebGL
  gira su swiftshader (CPU).
- **Nessuna richiesta di macOS**: niente portachiavi (`--use-mock-keychain`,
  `--password-store=basic`: Chrome non cerca la sua chiave «Safe Storage»);
  niente connessioni in entrata (debug remoto solo su `127.0.0.1` con
  `--remote-debugging-address=127.0.0.1`; spenta la ricerca di dispositivi
  Cast/DIAL, `--disable-features=MediaRouter,DialMediaRouteProvider`, che
  apre porte UDP; `--disable-background-networking`); niente primo avvio né
  domanda sul browser predefinito.
- **Chiusi sempre**, in qualunque modo finisca lo script: fine normale,
  `process.exit()` o errore (evento `exit`), Ctrl+C, `kill` o terminale
  chiuso (SIGINT, SIGTERM, SIGHUP); se Node viene ucciso con `kill -9`, un
  guardiano (`sh` staccato) si accorge che Node non c'è più e chiude il suo
  Chrome entro un secondo. Prima di partire, uno script chiude un Chrome
  rimasto aperto sul suo stesso profilo (`chrome-cdp-<porta>`), che
  altrimenti terrebbe la porta.

## Se qualcosa si blocca

Uno script che dura più di 3–4 minuti è quasi sicuramente bloccato: Ctrl+C
chiude anche il suo Chrome. Per controllare che non ne sia rimasto nessuno
(con swiftshader un Chrome dimenticato consuma molta CPU per ore):

```sh
pgrep -fl "coulomb-verify/chrome-cdp-"     # elenco
pkill -f "coulomb-verify/chrome-cdp-"      # chiude tutti
```

Un Chrome di prova aperto da uno script fatto a mano, fuori da `lib.mjs`,
non ha nessuna di queste protezioni: `pgrep -fl -- --headless` li mostra tutti.

## Agganci di sviluppo usati dagli script

Esistono solo con `npm run dev` (`import.meta.env.DEV`), non nella build:
`__sceneBlocks`, `__sceneTargetAt` (director), `__sceneGeometry`,
`__sceneGeometryFor`, `__sceneShown`, `__sceneDust`, `__sceneGather`, `__sceneWave` (scena), `__cursorDebug`
(cursore), `__handDebug`, `__handInject` (capitolo 05).
