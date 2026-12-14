# Coulomb LAW

Sito educativo in italiano sulla forza di Coulomb tra due cariche puntiformi. Concept: **"un osservatorio"** — una sola scena WebGL fissa con le due cariche protagoniste, che evolve con lo scroll; il testo scorre sopra in una colonna stretta; un pannello letture (q₁, q₂, r, F) è sempre visibile. Finale con hand tracking via webcam.

**Il design è definito in `DESIGN.md`** (palette, font, griglia, animazioni con durate ed easing, comportamento della scena per capitolo). Riferimenti visivi in `references/` (si prendono principi, non asset).

## Stack
- Vite + TypeScript, vanilla (niente framework UI)
- GSAP + ScrollTrigger (animazioni legate allo scroll), Lenis (smooth scroll)
- Three.js per la scena fissa (particelle con shader propri); Canvas 2D come riserva senza WebGL
- Font self-hosted: Inter (testo e titoli, variabile con corsivo) + IBM Plex Mono (etichette e numeri)
- @mediapipe/tasks-vision (HandLandmarker), tutto lato client
- Vitest per i test

## Comandi
- `npm run dev` — server di sviluppo
- `npm test` — test unitari (Vitest)
- `npm run typecheck` — controllo tipi
- `npm run build` / `npm run preview` — build di produzione
- `vite.config.ts`: Three.js e GSAP/Lenis in pezzi separati (cache); MediaPipe è un import() dinamico a parte
- `npm run copy-mediapipe` — copia i wasm di MediaPipe da node_modules in `public/mediapipe/wasm/` (parte da solo prima di `dev` e `build`; la cartella è in .gitignore). Il modello `hand_landmarker.task` è nel repository in `public/mediapipe/`, con LICENSE e README (URL, SHA-256)

## Struttura
```
src/
  physics/   modulo puro: NESSUNA dipendenza da DOM, canvas, Three.js o GSAP
  scene/     scena fissa: state.ts (stato + keyframe, puro e testato), scene.ts (Three.js),
             fieldFlow.ts (particelle lungo le linee, log|E| e velocità per particella), director.ts (scroll → stato),
             flowWindow.ts (particelle solo sui tratti inquadrati: finestra per linea, mappa v → u; puro e testato),
             look.ts (valori della grafica scelti nel lookdev), post.ts (bloom, ACES, sRGB, fondo),
             arrowLayer.ts (frecce: strato opaco sopra la scena, fuori dal bloom),
             budget.ts (conteggio dei punti, testato), shaders.ts, fallback2d.ts
  chapters/  titolo, capitoli 01–03, epilogo e Taratura (markup + reveal); data-scene='{…}' = keyframe della scena;
             taratura.ts (voci <details>, rimandi «→ come funziona», voce «Il codice»), taraturaText.ts (valori calcolati, puro e testato)
  intro/     intro con frasi, barra e pulsante Entra
  ui/        pannello letture, indicatore di capitolo, cursore, slider accessibili (range.ts),
             nota "luce rallentata" durante l'onda (slowLight.ts, fattore c/c′ da look.ts, testato)
  lab/       capitolo 04 laboratorio: model.ts (vincoli, moto libero, inseguimento e spostamenti; puro e testato),
             wave.ts (storie campionate, c′ efficace, forze ritardate; puro e testato), lab.ts (controlli, trascinamento, ciclo per frame)
  hand/      capitolo 05: gesture.ts + oneEuro.ts (apertura normalizzata, calibrazione, filtro; puri e testati),
             tracker.ts (webcam + HandLandmarker, caricati solo al pulsante), chapter05.ts (markup, HUD, slider)
  motion/    setup Lenis/ScrollTrigger, lockScroll, gestione prefers-reduced-motion
  lookdev/   SOLO /lookdev.html (sviluppo, fuori dalla build): main.ts (scena del cap. 02 + lil-gui, con FieldFlow
             e arrowLayer del sito), shaders.ts (shader con i parametri da provare)
  fonts/     glifi in più per Inter e Plex Mono (sottoinsiemi con unicode-range, extra.css; README con fonti e SHA-256)
  i18n/      testi e lingua: it.ts (TUTTI i testi visibili o letti dai lettori di schermo, chiavi per sezione,
             commento con posto e lunghezza massima, segnaposto {nome}), en.ts (stesse chiavi, tutte tradotte; null = italiano),
             messages.ts (puro: fusione, fmt, formatDate), index.ts (LANG da ?lang= / localStorage, selettore
             «IT · EN», ricaricamento che torna allo stesso punto), i18n.test.ts
  theme.ts   colori condivisi (unica fonte di verità, duplicati come variabili CSS in style.css)
public/mediapipe/   modello hand_landmarker.task (+ LICENSE, README con URL e SHA-256); wasm/ copiata, non versionata
public/og.jpg      immagine di anteprima dei link, 1200×630 (scripts/verify/anteprima.mjs); favicon.svg, favicon-32.png, apple-touch-icon.png
README.md, LICENSE   README pubblico (italiano, poi inglese; niente istruzioni interne, quelle restano qui) e licenza MIT del codice (titolare «aclavd», 2026); le licenze di terzi restano accanto ai loro file (public/mediapipe/LICENSE, src/fonts/LICENSE-*.txt)
vite.taratura.ts   plugin di Vite: valori della Taratura letti da file alla build (virtual:taratura: data, test, perf, licenze, peso della mano, pezzi di codice tra «// codice:inizio/fine <id>», al massimo 20 righe; test in vite.taratura.test.ts)
scripts/fonts/make-subsets.py   rigenera src/fonts (release ufficiali di Inter, Plex Mono, Noto; serve fontTools)
scripts/copy-mediapipe.mjs   copia i wasm di MediaPipe (predev, prebuild)
scripts/verify/     verifiche nel browser (Chrome for Testing headless via CDP, aperto solo da lib.mjs): vedi scripts/verify/README.md
```

## Fisica (deve essere corretta)
- k = 8.9875e9 N·m²/C²; tutti i calcoli in unità SI (C, m, N). L'interfaccia mostra µC e cm, ma converte ai bordi.
- Modulo della forza uguale sulle due cariche, versi opposti (terza legge di Newton).
- Distanza minima (`R_MIN`) per evitare la singolarità a r → 0.
- Separare scala fisica e scala visiva: la lunghezza delle frecce usa scala logaritmica/clamp, ma i numeri mostrati sono sempre quelli reali.
- Numeri mostrati in notazione scientifica leggibile (es. `8,99 × 10⁻¹ N`), formato italiano.
- Le cariche sono **sferette conduttrici nel vuoto** di raggio fisso 1,75 cm (< r_min/2, r_min = 4 cm): carica solo in superficie, |q| letto dalla densità dei punti, induzione σ ∝ 1 + a·cos θ con a = −3(q′/q)(R/r)² (`src/physics/induction.ts`). Le forze restano quelle di Coulomb tra cariche puntiformi.
- **Sferetta opaca**: una sfera di raggio 0,985 R che scrive solo la profondità; campo, polvere e segni fantasma usano il depth test, quindi il campo dietro non si vede. I punti della sferetta NO (il depth test tagliava gli sprite: anelli e bordo a scalini): la metà posteriore si nasconde nel vertex shader (normale lontana dalla camera, dissolvenza al bordo) e così i punti dietro l'altra sferetta (test raggio–sfera). Nessun punto al centro.
- **Frecce** (`arrowSpans` in `framing.ts`, disegno in `arrowLayer.ts`): partono dalla superficie (centro + R·verso della forza); strato opaco dopo il post-processing, nel colore esatto di `theme.ts`, 3 px, senza bordo; attenuate con la scena (dim) su mobile. Nessuna parte sopra un conduttore: lunghezza minima 0,16 unità con la punta intera, sotto la punta si rimpicciolisce.
- **Onda del campo** (`src/physics/retarded.ts`, testato): solo quando una carica SI SPOSTA. Campo di Liénard–Wiechert dalla posizione ritardata (storia degli spostamenti, luce rallentata c′): fuori dal fronte Coulomb esatto della posizione vecchia, dentro di quella nuova, nel guscio la piega (radiazione); flusso conservato. Non "Coulomb dalla posizione ritardata": con v/c′ ≈ 0,4 sbaglia il flusso (~1%). Per i cambi di VALORE niente onda (violerebbe Gauss): cambio immediato + impulso.
- **Contatto** (`src/physics/contact.ts`, testato): sferette uguali a r = r_min si dividono la carica, (q₁ + q₂)/2 ciascuna, urto anelastico (quantità di moto conservata). Cambio di valore: niente onda.
- Ogni modifica a `src/physics/` va coperta da test Vitest.

## Regole di animazione
- Parallax e stagger SOLO nelle parti narrative, MAI dentro le simulazioni (capitoli 04–05 interattivi, pannello letture).
- Parallax controllato: solo sulla **polvere di fondo**, spostamento verticale a una frazione dello scroll con clamp 40–60 px (oggi ±50 px, legato al ritmo dei blocchi: `dustOffset` in `scene/state.ts`). 3 livelli: scena ferma (cariche, campo e frecce non si muovono con lo scroll), polvere sfasata, testo. Niente parallax nel laboratorio e con riduci movimento. Niente parole giganti.
- Lo stato della scena segue lo scroll con smorzamento esponenziale nel render loop (niente GSAP nella scena).
- I valori del pannello letture non si animano: mostrano subito il valore vero.
- Stagger: 60–100 ms tra elementi.
- Animare solo `transform` e `opacity` (unica eccezione: `filter: blur` della comparsa parola per parola dei titoli, meno di un secondo, poi tolto).
- Regole del movimento (DESIGN.md §6): un movimento non inverte mai direzione; titoli dei capitoli parola per parola (da sfocata a nitida, salita 8–12 px, 60–90 ms tra le parole); nei passaggi ease-out e mai un momento del tutto fermo tra due movimenti grandi.
- `prefers-reduced-motion`: niente parallax né smooth scroll, reveal istantanei, intro statica, scena senza flusso/respiro/scie/impulso che salta allo stato del capitolo; niente onda e spostamenti immediati.
- 60 fps: `requestAnimationFrame`, niente lavoro pesante nel thread principale durante lo scroll. Le linee di campo si ricalcolano solo quando cambiano cariche o posizioni. Budget: ≤ 20k punti desktop, ≤ 8k mobile (`budget.ts`; oggi 19.404 e 7.660, le frecce non sono punti), DPR ≤ 1,5.
- L'hand tracking gira SOLO quando la sua sezione è visibile; la webcam si attiva SOLO con un pulsante esplicito, mai in automatico, e si spegne (track.stop()) quando si esce dalla sezione.
- Fallback mouse/slider se la webcam è negata o non disponibile; su mobile hand tracking disattivato con messaggio.
- Cursore "carica di prova" (`src/ui/cursor.ts`, misura in `src/scene/probe.ts`): solo con `(hover: hover) and (pointer: fine)`, su touch niente. Misura E con `fieldAt` sul piano delle cariche; "E ≈ 0" con il rapporto di cancellazione |E_tot|/Σ|E_i| < 0,03; dentro una sferetta "E = 0 · dentro il conduttore". Il punto centrale segue il mouse senza ritardo (solo l'anello insegue, mai con riduci movimento). Mai sopra testo o pannello: lì cursore di sistema. È lo stesso strumento della sonda luminosa.

## Design (dettagli in DESIGN.md)
- Fondo blu notte quasi nero; colori da `src/theme.ts`: SOLO caldo = positivo, freddo = negativo; tutto il resto in grigi-blu.
- Grafica della scena (DESIGN.md §4 "Luce e materia"): valori in `src/scene/look.ts`, scelti in `/lookdev.html`. La scena è in luce lineare con bloom selettivo, ACES e conversione sRGB (`post.ts`): i colori sullo schermo sono quelli di `theme.ts`. Per cambiare un valore si prova prima nel lookdev.
- Due livelli tipografici: Inter (titoli, testo, formule) e monospace (etichette, numeri, HUD).
- VIETATO: gradienti decorativi, glassmorphism, card in griglia, icone decorative, emoji, ombre.
- Responsive fino a 360 px, nessuno scroll orizzontale. Testi dell'interfaccia in italiano.
- **Testi**: mai scritti nel codice. Ogni testo nuovo va in `src/i18n/it.ts` (con il commento: dove compare, lunghezza massima se conta) e la stessa chiave a null in `en.ts`; nel codice `M.sezione.chiave` e `fmt(…, { valori })`, mai frasi composte a pezzi. Restano fuori solo la console di sviluppo e il codice della voce «Il codice». I formati (`formatSci`, `formatFixed`, `formatApprox`, `formatInt`, `formatMultiple`, `formatDate`) prendono la lingua come primo argomento (`LANG`).

## Verifiche
- **Unitarie:** `npm test` (258 test passati, `COMPLETE = true` in `i18n.test.ts`: nessun null in inglese) e `npm run typecheck`, sempre verdi prima di un commit.
- **Nel browser:** `scripts/verify/` (README lì). Server di sviluppo su `npm run dev -- --port 5179`; per le prestazioni `npm run build && npm run preview -- --port 4179`. Regressione dopo ogni modifica a scena, capitoli o layout: `bash scripts/verify/run_all.sh 1440 900 1`, poi `1280 720 2` e `375 812 3`. Atteso: nessun warning, nessun `tocca? sì`, `errori: nessuno`. Per il capitolo 05: `hand.mjs` (allow/deny), `calib.mjs`, `cams.mjs`. Per l'onda nel laboratorio: `labwave.mjs` (anche con `reduce`); selezione di testo trascinando: `labselect.mjs`. Glifi (nessun carattere di sistema): `glyphs.mjs`. Per l'accessibilità: `a11y.mjs`. Per le prestazioni: `perf.mjs` (GPU vera; con `salva` vanno in `scripts/verify/perf-ultima.json`, con data e dispositivo, fps, lavoro per fotogramma senza vsync e byte della prima visita, che la Taratura legge alla build: la Taratura mostra la data della misura accanto a tempo per fotogramma e peso, separata da quella della build; vedi «Deploy»). Scena dietro la Taratura aperta su mobile: `tarDim.mjs`. Lingua (selettore, ritorno allo stesso punto, `?lang=`, numeri inglesi): `lang.mjs`. **In inglese**: `COULOMB_URL='http://localhost:5189/?lang=en'` (gli script cercano titoli e messaggi con i testi di `src/i18n`, `T` in `lib.mjs`; `lang.mjs` sempre senza `?lang=`). Testi nel loro spazio in ogni lingua (pulsanti, pannello, HUD, indicatore, selettore) e virgole decimali in inglese, con le schermate: `textfit.mjs … shots <cartella>`.
- **Server di sviluppo:** la prima volta che il sito importa un modulo nuovo di una libreria (es. un passaggio di three/examples), Vite lo ricompila e ricarica la pagina: uno script di verifica lanciato in quel momento trova `__sceneBlocks is not defined`. Basta rilanciarlo.
- **In sviluppo** la console avvisa da sola: `[scena] plateau stretti` (meno di 200 px tra due blocchi), `[mano] riconoscimento a … fps` (sotto 20, con la sorgente video), `[mano] calibrazione non salvata` (motivo e percentili), `[scena] WebGL2 · <GPU>` e `[mano] modello pronto … delegato GPU/CPU`.
- **Chrome di prova** (README, «Il Chrome delle verifiche»): sempre da `open()` di `lib.mjs`, mai a mano. Chrome for Testing (dalla cache di Playwright), non il Chrome dell'utente: anche headless, Chrome si registra presso macOS come `com.google.Chrome` e un clic sull'icona riattivava il Chrome di prova al posto del suo. Sempre headless (anche con la GPU vera), nessuna richiesta di macOS (`--use-mock-keychain`, `--password-store=basic`, debug solo su 127.0.0.1, niente Media Router). Si chiudono da soli anche con errore, Ctrl+C o `kill -9` (guardiano). A fine verifica controllare comunque: `pgrep -fl -- --headless`.
- **Non verificabile qui:** mano vera, Safari (niente automazione: prove a mano, DESIGN.md §7 "Verifica su Safari"), telefoni veri.

## Deploy (Vercel)
Decisione dell'utente: **Vercel**, indirizzo gratuito `*.vercel.app`, nessun dominio, repository privato. Claude prepara e fa push; **importa e pubblica l'utente**.
**Online dal 14 dicembre 2026: https://coulomb-law-nu.vercel.app** (`U=https://coulomb-law-nu.vercel.app`) (ramo `main`, piano Hobby, non annunciato). Per ora **ogni commit va su `main` con il push, e il push ripubblica il sito**: dopo il push controllare che il deploy sia andato a buon fine (`gh api repos/aClavd/coulomb-law/commits/<sha>/status` o il nome nuovo di `assets/index-*.js` in `curl -s $U/`).
- **Configurazione:** `vercel.json` (installazione `npm ci`, build `npm run build`, uscita `dist`, header) e Node `22.x` in `engines` di package.json (Vite vuole ≥ 22.12, Vitest 22 o 24). Header (DESIGN.md §7): `Permissions-Policy: camera=(self)` ovunque; `/` e `/index.html` `no-cache`; `assets/*` `public, max-age=31536000, immutable` (nomi con l'hash); `mediapipe/*` `public, max-age=3600` (senza hash: dopo un'ora il browser riconvalida con l'ETag); `.wasm` `application/wasm`, `.task` `application/octet-stream`.
- **La build su Vercel** fa quello che fa sul Mac: `copy-mediapipe` (prebuild, wasm da node_modules), `tsc`, `vite build` con il plugin della Taratura, che fa girare Vitest (un test rosso ferma il deploy) e legge licenze, pezzi di codice e `scripts/verify/perf-ultima.json` (versionato). Niente Chrome e niente file fuori da git: provato da un clone nuovo con ambiente vuoto (`env -i`, HOME e cache di npm nuove, `CI=1 VERCEL=1`, `npm ci`, `npm run build`). Il package-lock ha le varianti Linux dei pacchetti nativi (TypeScript 7, rolldown, lightningcss).
- **Date della Taratura:** «Dalla build del …» (giorno della build su Vercel, in UTC: particelle, test, peso della mano dai file) e «Dalla misura del …, su …» (perf.mjs dal Mac **sul sito pubblico**, decisione dell'utente: tempo per fotogramma, peso della prima visita come lo serve Vercel, brotli). Per aggiornare la misura, dopo il deploy: `COULOMB_URL=$U/ node scripts/verify/perf.mjs 1440 900 2 1 9901 salva` (con un indirizzo locale `salva` si rifiuta), commit di `perf-ultima.json` (indirizzo e compressione sono nel file), push: il deploy che segue porta i numeri nella Taratura.
- **Condivisione (anteprime dei link):** l'indirizzo del sito è scritto **in un solo posto, `SITE_URL_DEFAULT` in `vite.config.ts`** (oppure la variabile d'ambiente `SITE_URL` alla build, per esempio nelle impostazioni del progetto su Vercel, che vince). Da lì il plugin `i18nHtml` scrive in `index.html` `og:url`, `<link rel="canonical">` e l'URL assoluto di `og:image` / `twitter:image`. **Se cambia l'indirizzo** (dominio rinominato o proprio): cambiare `SITE_URL_DEFAULT`, poi i debugger delle anteprime per svuotare la loro cache. Tag statici (chi crea le anteprime non esegue JavaScript), sempre in italiano: titolo e descrizione da `it.meta`, testo dell'immagine `it.meta.imageAlt`, `og:locale` it_IT con alternativa en_GB. Immagine `public/og.jpg` (1200×630, JPEG, sotto 300 KB): fotogramma vero della scena (cap. 02, +2 e −2 µC, campo pieno) con il titolo, rifatto con `COULOMB_URL=http://localhost:5189/ node scripts/verify/anteprima.mjs` (GPU vera, server di sviluppo; se cambiano le misure, aggiornare `OG_IMAGE` in `vite.config.ts`). Favicon (variante C, «due punti in diagonale», decisione dell'utente: la A con i punti affiancati ricordava il logo di Flickr; rifatta come in `.verifiche/confronti/condivisione/`): `favicon.svg`, `favicon-32.png` per Safari prima del 27 (che non legge le favicon SVG), `apple-touch-icon.png` 180×180 a quadrato pieno (iOS arrotonda da sé). Prove dell'utente: LinkedIn Post Inspector e opengraph.xyz con `$U/`.
- **Primo deploy (l'utente):** vercel.com → Add New → Project → importare `aClavd/coulomb-law` da GitHub (dare all'app di Vercel l'accesso al repository privato) → le impostazioni vengono da `vercel.json` → Deploy. Da lì **ogni push su `main` pubblica** (deploy di produzione); un push su un altro ramo fa un'anteprima con un indirizzo suo.
- **Dopo il primo deploy, controllare** (`U=https://<progetto>.vercel.app`):
  - header: `curl -sI $U/` (`cache-control: no-cache`, `permissions-policy: camera=(self)`); `curl -sI $U/$(curl -s $U/ | grep -o 'assets/index-[^"]*\.js' | head -1)` (`max-age=31536000, immutable`); `curl -sI $U/mediapipe/wasm/vision_wasm_internal.wasm` (`content-type: application/wasm`, `max-age=3600`); `curl -sI $U/mediapipe/hand_landmarker.task` (`application/octet-stream`); `curl -sI "$U/?lang=en"` (stessa pagina, `no-cache`).
  - prestazioni sulla rete vera: `COULOMB_URL=$U/ node scripts/verify/perf.mjs 1440 900 2 1 9901` (con `salva` diventa la misura della Taratura); in inglese `COULOMB_URL="$U/?lang=en"`.
  - anteprime: `curl -s $U/ | grep -E 'og:|twitter:|canonical|rel="(icon|apple-touch-icon)"'` (valori con `$U`), `curl -sI $U/og.jpg` (200, `image/jpeg`, `content-length` sotto 300.000), `curl -sI $U/favicon.svg` (`image/svg+xml`).
  - capitolo 05: `COULOMB_URL=$U/ node scripts/verify/hand.mjs <out> 1440 900 9510 allow`, poi `deny`, e con `?lang=en`: sulla build lo script legge fase e tracce dalla pagina (niente agganci di sviluppo). Atteso: file MediaPipe solo dal sito, nessuna richiesta esterna, tracce `ended` uscendo.
  - a mano, su HTTPS: la webcam vera (Chrome e Safari: il permesso lo chiede l'indirizzo pubblico), la Taratura con le due date, `?lang=en`.
- **Esito dei controlli dopo il primo deploy (14 dicembre 2026):**
  - Header tutti come previsto. `/lookdev.html` dà 404 (è fuori dalla build).
  - `perf.mjs`, in italiano e in inglese: 60 fps, nessun errore, 16 file.
  - Prima visita: 508.735 byte contro i 501.426 dell'anteprima (+7,3 kB, +1,5%). Vercel serve brotli compresso al volo, che sul JS comprime meno del gzip: `three` 138,5 kB in brotli contro 135,5 in gzip. Con brotli al massimo sarebbero circa 45 kB in meno, ma Vercel non serve file già compressi. Da qui la decisione dell'utente: la Taratura prende la misura dal sito pubblico.
  - `hand.mjs` permesso dato e negato, IT e EN: file MediaPipe solo dal sito, tracce `ended` uscendo.
  - Le uniche righe in «errori» sono due avvisi interni del motore di MediaPipe (`gl_context.cc`, `landmark_projection_calculator.cc`), presenti anche nelle verifiche locali.

## Stato e prossimi passi (al 2026-12-14)

### Fatto (commit)
- Fasi A–D e fase E tranne il deploy (fino a `cac59d3`): intro, capitoli 01–05, laboratorio, hand tracking con calibrazione e scelta della webcam, epilogo, accessibilità, prestazioni.
- **Grafica della scena**, portata nel sito a fasi (un commit per fase, regressione alle tre dimensioni):
  - `51ca2b0` **Lookdev**: `/lookdev.html` (solo `npm run dev`, fuori dalla build; lil-gui) dove l'utente ha scelto i valori; `src/physics/retarded.ts` (Liénard–Wiechert) con test.
  - `b5916e3` **Fase 1, luce e materia**: intensità ∝ log|E|, bloom selettivo (valori desktop/mobile), profondità e sfocatura, scie a cometa senza punti in più, ACES + sRGB (`post.ts`), valori in `src/scene/look.ts`, budget con le frecce (`budget.ts`).
  - `1772bc4` **Correzioni**: niente campo dentro le sferette (`clipToSpheres`, le linee partono e finiscono sulla superficie; via la stella bianca), testo del laboratorio in 2 righe serif + `<details>` «Più dettagli».
  - `d946fcb` **Fase 2, onda nel cap. 03**: passaggi 30 → 15 → 7,5 cm come spostamenti a tempo fisso con onda; forze ritardate su frecce, etichette ×N, pannello e grafico; verifica `scripts/verify/wave03.mjs`.
  - `9f4c3f4` **Correzioni**: sferetta su mobile leggibile come superficie (metallo 35%, luce 0,4, punti ×1,7); script di verifica con `b.ready()` / `b.enter()` invece di attese fisse.
  - `5b33a58` **Fase 3 iniziata**: solo la fisica, `SampledTrajectory` in `retarded.ts` (storia campionata, Hermite tra i campioni; test: coincide con lo spostamento analitico, Coulomb esatto fuori/dentro il fronte, flusso conservato).
  - **Correzioni di frecce, sferetta e titolo** (commit di questa sessione, fase 3 ancora da riprendere): frecce dalla superficie, opache sopra il campo (`arrowLayer.ts`), lunghezza minima 0,16 con la punta intera; sferetta opaca; niente punto al centro; titolo del cap. 01 su mobile sotto la sferetta (`padding-top: max(0px, calc(621px − 50svh))`, origine del 621 nel commento in `chapters.css`); lookdev cartella 7 (frecce, bordo, sferetta opaca, aspetto della sferetta per profilo) e frecce da `arrowSpans` del sito. Schermate in `.verifiche/` (fuori da git).
  - `bc47103` **Sferetta opaca leggibile su mobile**: luce del metallo 0,6, punti ×2,2, metallo 35%.
  - **Particelle solo sui tratti inquadrati** (commit di questa sessione): ogni linea (e ogni copia 3D) ha una finestra [u₀, u₁] = tratto nell'inquadratura +10% e già raggiunto dal fronte, larga almeno il 12% della linea; le particelle hanno una coordinata v nella finestra e avanzano con la stessa velocità fisica; bordi smorzati (τ ≈ 170 ms); ricalcolo solo quando cambiano camera, linee, sezione o fronte, e solo per le linee accese (0,2 ms di mediana, 0,6 max con la camera in moto). Linee e budget invariati. Agganci di sviluppo `__sceneFlowStats()` (particelle accese e nell'inquadratura) e `__sceneFlowWindows(on)`.
  - **Campo simmetrico per una carica, sferetta senza anelli** (commit di questa sessione): i semi si accendono a gruppi di quattro simmetrici rispetto all'asse e alla verticale (`GROUP_ORDER` in `fieldFlow.ts`; nel 3D solo gli 8 gruppi pari, niente anello a 87–93° che di lato faceva la colonna; il gruppo sull'asse per ultimo); copie 3D sfasate per gruppo con l'angolo aureo; punti della sferetta senza depth test (vedi Fisica). Budget 19.404 e 7.660.
  - **Fase 4, testi e pulizia** (commit di questa sessione): nota «luce rallentata di circa 4 × 10⁸ volte» durante l'onda del cap. 03 (`ui/slowLight.ts`, fattore da `LOOK.wave`, senza regione live); i due testi approvati sulle forze istantanee («Più dettagli» del laboratorio, epilogo) e una riga sull'onda nell'epilogo; frecce nascoste dietro l'altra sferetta (`arrowLayer.ts`); lookdev con `FieldFlow` (via `lookFlow.ts`), senza frecce di punti, interruttore della sferetta opaca e preset «come il sito oggi»; via `staggerReveal` e `initProgressBar` (mai usate).
  - **Taratura dello strumento** (commit di questa sessione): sezione dopo l'epilogo con cinque voci `<details>` (testi approvati in `.verifiche/taratura-testi.md`); valori calcolati (`taraturaText.ts`) o letti alla build (`vite.taratura.ts`); `inducedForceFraction` in `physics/induction.ts` (ΔF/F ≈ 2(R/r)³(|q₂/q₁| + |q₁/q₂|)); rimandi «→ come funziona» alla fine dei capitoli; `formatSci` con spazi che non vanno a capo; riga sull'onda dell'epilogo accorciata (testo dell'utente); `perf.mjs … salva` → `scripts/verify/perf-ultima.json`; `wave03.mjs` aspetta che il salto iniziale sia finito.
  - **Taratura: numeri misurati e ritocchi** (commit di questa sessione): `perf.mjs … salva` misura anche il lavoro per fotogramma senza vsync (secondo Chrome con `--disable-gpu-vsync --disable-frame-rate-limit`) e i byte scaricati alla prima visita (cache spenta, gzip dell'anteprima, solo i file caricati); mano = modello + motore in MB decimali; licenze accanto al nome; su mobile la Taratura attenua la scena a dim 0,96 (minimo misurato con `tarDim.mjs`); nell'epilogo la riga dei crediti è diventata il rimando «→ fonti e crediti».
  - **Fase 3, onda nel laboratorio** (commit di questa sessione): `src/lab/wave.ts` (`LabWave`, puro e testato) tiene le storie campionate delle due cariche in tempo mostrato (anche c′ è in tempo mostrato: β uguale nei due tempi), c′ efficace e le forze dal campo ritardato; **anche la dinamica del moto libero usa le forze ritardate** (`stepFree` con una funzione di forza, Verlet in tempo mostrato, a = F/(m·50²)); trascinamento = `chase` (v ≤ 0,8·c′, a ≤ 1,5 m/s²); slider r e Ripristina = `planMove` (Hermite da (x, v) a (x′, 0), ≥ 1,05 s, allungato per restare sotto 0,8·c′); troppo veloce: c′ efficace sale in scala logaritmica (τ 0,3 s) verso 1000·c′, sopra 500·c′ linee e forze istantanee, torna giù solo quando la storia veloce è uscita dalla scena; la scena riceve storie, orologio, c′ e forze con `setLabWave` (forze = quelle della dinamica); nota «luce rallentata» con il c′ del laboratorio (spenta durante la dissolvenza); nel pannello «In transito: F₁ = …, F₂ = ….» (anche nel cap. 03); FieldFlow in Sezione traccia i semi della densità ×2,5; testi di «Più dettagli», epilogo, Taratura aggiornati; `scripts/verify/labwave.mjs`; `lib.mjs` con un limite di 60 s per le chiamate CDP.
  - **Laboratorio: cariche libere senza pareti, contatto** (commit di questa sessione): niente pareti nel moto libero (via `restitution`); `frameBox` nello stato (la camera segue le cariche solo sul banco); cariche tutte e due fuori dalla vista → simulazione ferma, messaggio, Ripristina in evidenza (`.is-suggested`), poi Ripristina e slider r immediati; contatto a r_min con `touch` (model.ts) e `contact` (physics), in moto libero, trascinando o con lo slider; al contatto la storia dell'onda riparte (niente onda né radiazione dell'urto); slider delle cariche con due decimali se servono (0,55 µC); `lib.mjs` mette il profilo di Chrome sempre nella cartella temporanea (dentro il progetto Vite ricaricava la pagina a metà verifica).
  - **Correzioni: glifi, selezione, testi** (commit di questa sessione): glifi mancanti di fontsource da sottoinsiemi delle release ufficiali (Inter 4.1, Plex Mono 2.5.0) e, per quello che non hanno, Noto Sans Mono (⁻ ⁺, greco del monospace) e Noto Sans Math (∝), con `unicode-range` nelle stesse famiglie (`src/fonts/`, `scripts/fonts/make-subsets.py`; `glyphs.mjs`: nessun carattere di sistema); voce «Caratteri» della Taratura con Noto; testo «cariche uscite dalla vista» e frase sull'urto in «Cosa è semplificato»; la selezione di testo nelle schermate del laboratorio veniva dallo script (premeva sul pannello mentre la camera si assestava): a mano non succede (`labselect.mjs`), script corretti.
  - **Carattere: Inter** (commit di questa sessione): `@fontsource-variable/inter` (opsz, con corsivo) al posto di Newsreader (tolto dalle dipendenze); variabile `--sans`; titoli 300 più stretti, lead 350, testo 16 px, Taratura 15 px (DESIGN.md §2); spazio sopra il titolo del cap. 01 su mobile rimisurato (`gap01.mjs`): 621 invece di 635; voce «Caratteri» della Taratura con la licenza letta da `@fontsource-variable/inter`.
  - **Firma in fondo, niente lineette** (commit di questa sessione): firma e «Torna all'inizio» in fondo alla pagina (`footer.site-foot` nella Taratura, 4 voci); niente «—»: pannello vuoto (+ «nessun valore» per i lettori di schermo), indicatore ed etichetta di epilogo e Taratura senza numero (`data-chapter=""`, classe `no-num`), formula del cap. 01 su due righe, `formatSci`/`formatApprox` con «∞» e «n.d.», HUD della mano senza apertura finché non c'è, grafico del cap. 03 vuoto all'inizio, Taratura «n.d.» per i valori mancanti; test `noLongDash.test.ts` e controllo in `a11y.mjs` (che ora fa il giro del Tab dal rimando «→ fonti e crediti»).
  - **Taratura: il codice** (commit di questa sessione): voce «Il codice» dopo «Come è costruito», quattro pezzi veri (`retardedTime`, `contact`, `openness`, la luce nello shader) letti alla build tra i segnaposto `// codice:inizio/fine <id>` (`CODE_PIECES` in `vite.taratura.ts`, al massimo 20 righe, test); righe di spiegazione approvate (`CODE_TEXT` in `taratura.ts`); `glyphs.mjs` controlla anche le righe di codice.
  - **Verifiche: Chrome di prova che non intralciano** (commit di questa sessione): `lib.mjs` usa Chrome for Testing (anche headless, Chrome si registrava come `com.google.Chrome` e un clic sull'icona riattivava il Chrome di prova), sempre headless, niente richieste di macOS (portachiavi finto, debug solo su 127.0.0.1, niente Media Router), chiusura con errore, Ctrl+C e `kill -9` (guardiano); `fit.mjs`: +2/+4 µC libere seguite dallo stato (si allontanano, poi il messaggio delle cariche uscite dalla vista) invece di 5 s di rimbalzi.
  - **Deploy: Vercel** (commit di questa sessione): `vercel.json`, Node 22.x; Taratura con due date (build e misura, chiavi `measuredBuild`/`measuredPerf`, il dispositivo passa dalla riga del tempo per fotogramma a quella della misura); misura nuova (13 dicembre: 60 fps, 5,6 ms, 0,50 MB); `hand.mjs` anche sulla build; build provata da un clone pulito. Sezione «Deploy» qui sopra.
  - **Condivisione: anteprime e favicon** (commit di questa sessione): `SITE_URL` in `vite.config.ts` (unico posto) → `og:url`, canonical, `og:image` assoluta; tag Open Graph e Twitter Card statici in `index.html`; `public/og.jpg` da `scripts/verify/anteprima.mjs`; favicon (SVG, PNG 32, apple-touch-icon 180); `perf.mjs … salva` solo sul sito pubblico (misura del 14 dicembre: 60 fps, 5,1 ms, 0,51 MB).
  - **Rilascio: README, licenza, favicon** (commit di questa sessione): `README.md` (italiano e inglese), `LICENSE` MIT, `"license": "MIT"` in package.json; favicon C; via l'interruttore `?scroll=nativo` (Lenis resta, decisione dell'utente); cronologia di git controllata prima di renderla pubblica (nessuna chiave, token, password, `.env`, percorso personale o immagine di terzi; autore dei commit con nome ed email personali, segnalato all'utente).
  - **Traduzione: inglese** (commit di una sessione precedente): `en.ts` scritto dall'utente (inglese britannico), `COMPLETE = true`; licenza di GSAP tradotta (sigla `no-charge` da `vite.taratura.ts`, nome in `taratura.licenseNoCharge`); `<noscript>` con le due lingue; script di verifica indipendenti dalla lingua (`T`/`LANG` in `lib.mjs`), attese di `labwave.mjs` che seguono lo stato (pannello dopo il contatto, cariche uscite dalla vista, +3/−1); `textfit.mjs`; schermate in `.verifiche/confronti/inglese/`.
  - **Traduzione: testi in un file e selettore di lingua** (commit di una sessione precedente): 204 chiavi in `src/i18n/it.ts`, `en.ts` a null; selettore «IT · EN» nell'intro (in alto a sinistra) e nella fascia (dentro `.chapter-indicator`, il testo dell'indicatore in `.ci-text` con `aria-hidden`); cambio di lingua = ricaricamento che torna alla stessa frazione della stessa sezione, con le voci aperte e il focus sul selettore; numeri per lingua (8.99, 19,404), date con `Intl`; alla build data AAAA-MM-GG, pesi con il punto e dispositivo come dati (`perfDevice`); title, description e noscript di index.html da `it.ts` (plugin in vite.config.ts); lib.mjs si ferma se manca Chrome for Testing; `lang.mjs`.

### Decisioni prese (dall'utente, non ridiscutere)
- **Conversione sRGB accesa**: i colori sullo schermo sono quelli di `theme.ts`; per mantenere la gerarchia di luce: luce minima 0,025, esposizione 0,9 (rapporto lontano/vicino misurato sulle schermate ≈ 3–6%).
- **Particelle a cometa**, testa piccola (tetto 5 px); scie ∝ v·(v/vmax)², accorciate di (277 / px per unità)^1,5 dove la scena è più ingrandita del cap. 02 (cap. 01); impulso 0,7.
- **Onda solo sugli spostamenti** (Liénard–Wiechert dalla posizione ritardata, luce rallentata c′). Per i cambi di valore niente onda (violerebbe Gauss): cambio immediato + impulso.
- **c′ per sezione** (`LOOK.wave` in `look.ts`): cap. 03 **70 cm/s, 1,2 s** (picco della forza ×1,08); laboratorio **35 cm/s, 1,05 s**. Forze sempre dal campo con il ritardo (f1, f2 nello stato mostrato, `forcesOf`).
- **Laboratorio**: la carica trascinata segue il mouse con **velocità massima 0,8·c′**; moto libero: onda finché v < 0,8·c′, oltre si spegne in dissolvenza e il pannello scrive "troppo veloce per la luce rallentata".
- Riduci movimento: niente scie, impulso né onda; spostamenti immediati.
- **Frecce**: dalla superficie; opache, fuori dal bloom, nel colore di `theme.ts`, senza bordo; su mobile attenuate con la scena. Nessuna parte sopra un conduttore (minimo 0,16 unità, punta proporzionale sotto).
- **Sferetta opaca** (0,985 R, solo profondità) su desktop e mobile; niente punto al centro. Su mobile metallo 35%, luce del metallo 0,6, punti ×2,2. Ritocchi dell'aspetto: solo proposti e provati nel lookdev, decide l'utente.
- **Titolo del cap. 01 su mobile**: spazio sopra il titolo, a metà banda la sferetta tutta scoperta; l'ultima riga sotto la barra delle letture va bene.
- **Fase 3 (onda nel laboratorio) prima del deploy** (decisione nuova): fatta. Moto libero con forze ritardate anche nella dinamica; in transito F₁ + F₂ ≠ 0 (quantità di moto nel campo, nota nel pannello); sopra 0,8·c′ la dinamica torna con continuità a quella istantanea.
- **Particelle solo sui tratti inquadrati**, margine 10%: stesse linee, stesso budget, stessa velocità fisica; con riduci movimento cambia solo la densità.
- **Campo di una carica isolata uguale in tutte le direzioni**: i primi semi accesi simmetrici rispetto all'asse e alla verticale, in tutti i capitoli; niente yaw nel cap. 01; copie 3D sfasate per gruppo (angolo aureo, seme fisso).
- **Sferetta senza depth test sui suoi punti** (metà posteriore nascosta nel vertex shader); campo e polvere nascosti dalla sfera come prima.
- **Taratura**: testi approvati parola per parola; valori tra parentesi quadre sempre calcolati o letti alla build, mai a mano. **Link al codice spento finché il repository è privato: per accenderlo mettere `CODE_LINK_PUBLIC = true` in `src/chapters/taratura.ts`** (un solo valore; il link compare nella firma in fondo alla pagina e sui percorsi dei pezzi della voce «Il codice»).
- **Voce «Il codice»** (dopo «Come è costruito»): pezzi letti dai file alla build; **i segnaposto `// codice:inizio/fine <id>` in `retarded.ts`, `contact.ts`, `gesture.ts` e `shaders.ts` non vanno tolti**, e un pezzo non supera 20 righe (test). Righe di spiegazione approvate (`CODE_TEXT` in `taratura.ts`).
- **Firma**: senza «costruito con l'aiuto di Claude Code»; non più una voce della Taratura (restano 4 voci) ma una riga in fondo alla pagina, «Progettato da aclavd · github.com/aClavd», subito prima di «Torna all'inizio» (spostato anche lui in fondo, dopo la Taratura).
- **Niente lineette lunghe (—)** nel testo del sito (test `noLongDash.test.ts`, controllo nel browser in `a11y.mjs`); i trattini medi corretti restano.
- **Taratura, numeri**: «60 fotogrammi al secondo» (fps veri se il sito non li tiene) con i ms di lavoro senza vsync; peso = byte scaricati davvero alla prima visita; mano «modello + motore», MB decimali (10⁶ byte). Su mobile scena a dim 0,96 dietro la Taratura.
- **Inter resta** (decisione dell'utente). Glifi mancanti da sottoinsiemi delle release ufficiali; per ∝ Noto Sans Math, per ⁻ del monospace Noto Sans Mono: mai caratteri di sistema.
- **Epilogo**: niente riga dei crediti, al suo posto «→ fonti e crediti» (apre la voce della Taratura).
- **Numeri in notazione scientifica**: mai a capo (spazi che non vanno a capo dentro `formatSci`).

### Prossimi passi, in ordine
1. **Prove a mano** (l'utente):
   - **Soglie della calibrazione** `CALIBRATION.closedMax` 0,35 e `openMin` 0,7 (`src/hand/gesture.ts`): l'utente le fa provare a un'altra persona. Se cambiano, aggiornare i test in `gesture.test.ts` e DESIGN.md §7.
   - **Safari e telefono veri:** l'utente prova a mano (lista in DESIGN.md §7) e riporta le righe della console.
2. **Deploy: fatto** (sito online, non annunciato; controlli dopo il primo deploy fatti, sezione «Deploy»). Decisione dell'utente: per ora push su `main` dopo ogni commit.
3. **Traduzione in inglese: fatta** (regressione completa con `?lang=en` alle tre dimensioni). Un testo nuovo ora va scritto in tutte e due le lingue (il test vuole nessun null).
4. **Rilascio pubblico.** Preparato (README, LICENSE MIT, cronologia controllata). Indirizzo invariato, https://coulomb-law-nu.vercel.app. **Il repository lo rende pubblico l'utente** (GitHub → Settings → Danger Zone → Change visibility). Dopo, in quest'ordine:
   1. Accendere i link al codice: `CODE_LINK_PUBLIC = true` in `src/chapters/taratura.ts`. Test, typecheck, commit e push su `main`: è l'ultimo push diretto su `main`.
   2. Dopo il deploy, verificare i link sul sito vero:
      - la firma in fondo alla pagina porta a `https://github.com/aClavd/coulomb-law`;
      - i percorsi dei quattro pezzi della voce «Il codice» portano a `…/blob/main/<file>#L<da>-L<a>`, con le righe giuste.
      - Controllo: `curl -s` di ogni link senza essere collegati a GitHub (200, non 404) e confronto delle righe con i segnaposto `// codice:inizio/fine`. Tutto in IT e con `?lang=en`.
   3. Creare il ramo `lavoro` da `main` e pubblicarlo (`git switch -c lavoro`, `git push -u origin lavoro`): Vercel fa le anteprime con un indirizzo suo.
   4. **Da lì in poi si lavora solo su `lavoro`:** commit e push solo lì, mai su `main`. **Su `main` porta le modifiche l'utente** (decisione dell'utente). Aggiornare la memoria «push dopo ogni commit» e la sezione «Deploy» (il deploy dopo il push si controlla sull'anteprima del ramo).

### Dopo il rilascio
- Avviso di Vite a ogni build: `vite.config.ts` importa file senza estensione, cosa che il futuro caricatore nativo delle configurazioni (`configLoader: 'native'`) non accetterà. Oggi non blocca niente.
- Librerie da riconsiderare (`.verifiche/supporto-browser.md`, solo resoconto):
  - GSAP: forse, più avanti, con Web Animations API e IntersectionObserver.
  - three, MediaPipe e Fontsource restano; **Lenis resta** (decisione dell'utente, dopo la prova con lo scroll nativo).

### Da valutare (osservati, non chiesti)
- Mobile, cap. 01, primo blocco: a metà banda l'ultima riga va sotto la barra delle letture (1 riga a 375×812, 3 a 360×740): accettato dall'utente.
- 1280×720 con «Più dettagli» aperto nel laboratorio: `[scena] plateau stretti` tra laboratorio e cap. 05 (5 px in italiano, 8 in inglese; chiuso 335 px). Uguale nelle due lingue, non dalla traduzione.
- Spazio sopra il titolo del cap. 01 su mobile in inglese: il minimo misurato (`gap01.mjs`) è 140 px a 375×812 e 200 a 360×740; il 621 ne dà 215 e 251, quindi va bene anche in inglese (un valore per lingua sarebbe più stretto, non deciso).

### Server e verifiche (lezioni di queste sessioni)
- L'utente avvia il suo server con `npm run dev -- --port 5179`. **Mai un secondo Vite sulla stessa cartella di dipendenze**: due server che scrivono insieme in `node_modules/.vite` la rompono (pagina vuota, "does not provide an export named 'ScrollTrigger'"); si ripara con `npm run dev -- --port 5179 --force`.
- Per le verifiche senza disturbare l'utente: un server proprio sulla 5189 con cache separata, `npx vite --config node_modules/.vite-verifiche/vite.config.mjs --port 5189 --strictPort` (file fuori da git: legge `vite.config.ts` con `loadConfigFromFile`, plugin compresi, e cambia solo `cacheDir`; se manca, ricrearlo così), e `COULOMB_URL=http://localhost:5189/` per gli script.
- I server avviati in background si chiudono con la sessione. Chiudere sempre i Chrome di prova (`pkill -f "chrome-cdp-"`): rimasti aperti con swiftshader consumano CPU per ore. Uno aperto a mano in una sessione precedente (profilo `verifica-…`, porta 9300, fuori da `lib.mjs`) girava ancora dopo 40 minuti: niente Chrome aperti a mano.

## Modo di lavorare
Fasi completate (vecchia struttura): 1) setup + fisica + test, 2) simulazione 2D, 3) scrollytelling — poi l'identità visiva è stata rifatta.
Fasi nuove (A–E completate, sito online dal 14 dicembre 2026): A) intro + capitolo 01 + scena fissa, B) capitoli 02–03, C) capitolo 04 laboratorio (assorbe 2D e 3D), D) capitolo 05 hand tracking HUD, E) epilogo, accessibilità, prestazioni, deploy.
Alla fine di ogni fase: fermarsi, spiegare come verificare (comando, cosa guardare), aspettare l'ok. Un commit git per fase.
- **API native del browser prima delle librerie** (regola dell'utente): una libreria si aggiunge solo se serve davvero. Prima di proporre un pacchetto npm, dire all'utente se esiste un modo nativo per farlo e perché non basta.
- **Supporto prima di consegnare** (regola dell'utente): una funzione nuova del browser si controlla su Baseline (web-platform-dx, pacchetto `web-features`) o su MDN prima di consegnarla. Deve essere supportata da Chrome, Safari ≥ 16.4 (macOS e iOS) e Firefox, nelle ultime versioni. Il target di Vite 8 (`baseline-widely-available`: Chrome 111, Firefox 114, Safari 16.4) traduce solo la sintassi, non le API. Stato di oggi in `.verifiche/supporto-browser.md`: il vincolo di Safari 16.4 viene dal wasm SIMD di MediaPipe.
