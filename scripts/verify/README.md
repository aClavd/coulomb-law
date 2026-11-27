# Verifiche nel browser

Script Node (nessuna dipendenza) che pilotano un Chrome headless via CDP e
stampano risultati leggibili. Servono per la regressione dopo ogni modifica
alla scena, ai capitoli o al capitolo 05. Non sostituiscono i test unitari
(`npm test`): misurano layout, inquadratura, ritmo dello scroll, accessibilità
e prestazioni nella pagina vera.

## Prima di partire

- Server di sviluppo sulla porta 5179: `npm run dev -- --port 5179`
  (oppure `COULOMB_URL=http://localhost:5173/` per usarne un altro).
- Per `perf.mjs`: build e anteprima sulla 4179,
  `npm run build && npm run preview -- --port 4179` (`COULOMB_PREVIEW_URL` per cambiarla).
- Chrome in `/Applications/Google Chrome.app` (`CHROME_PATH` per cambiarlo).
- Output (schermate, profili di Chrome) in `$VERIFY_OUT`, predefinito
  `$TMPDIR/coulomb-verify`, mai nel repository.

Argomenti comuni: `node scripts/verify/<script>.mjs <cartella output> <larghezza> <altezza> <porta CDP>`.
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
| `fit.mjs` | cariche e frecce sempre nello spazio libero, mai su testo o pannello (tabella `tocca?`) |
| `labels.mjs` | etichette ×1 / ×4 / ×16 del capitolo 03 (12 px, colore della carica) |
| `cam01.mjs` | camera del capitolo 01 (si allontana solo nel vuoto prima del 02) |
| `arrows.mjs` | frecce dalla superficie (coda a R dal centro, dal lato della forza), verso giusto, niente sopra il conduttore (punta oltre la superficie), scala log ≥ 0,16 unità, lineare 1 : 4 : 16 |
| `cursor.mjs` | cursore "carica di prova": stati a/b/c/d, E confrontato con fieldAt, E ≈ 0 al punto neutro |
| `labviews.mjs` | laboratorio, viste 3D e Sezione: inquadratura e spazio libero |
| `titles.mjs` | titoli parola per parola (A20) |
| `dust.mjs` | parallax della polvere (±50 px, fermo nel laboratorio e con riduci movimento) |
| `epi.mjs` | epilogo: letture, indicatore, "Torna all'inizio" (scroll 0, focus sul titolo) |
| `hand.mjs <…> allow\|deny` | capitolo 05 con webcam finta: niente caricato prima del pulsante, solo richieste locali, HUD, uscita (tracce `ended`), permesso negato, 375 px |
| `calib.mjs` | calibrazione con frame finti iniettati (`__handInject`): mano che entra, attesa, salto, riuscita, "Riprova" |
| `cams.mjs` | due webcam finte: menu, cambio, webcam scollegata, riaccensione sulla stessa |
| `a11y.mjs <out> <w> <h> <porta> [taratura-aperta]` | Tab nell'intro, titoli, contrasto di ogni testo, controlli senza nome, giro completo col Tab; rimandi «→ come funziona» (nome e ancora), voci della Taratura e Tab da «Torna all'inizio»; con `taratura-aperta` tutte le voci aperte |
| `labwave.mjs <out> <w> <h> [porta] [reduce] [shots]` | onda nel laboratorio: trascinamento (v ≤ 0,8·c′, nota «luce rallentata», pannello «In transito»), poi Coulomb a onda finita; slider r; Ripristina; moto libero lento (forze ritardate, contatto +2/−2: scariche e ferme) e veloce (messaggio, c′ efficace verso l'istantaneo, cariche volate via: simulazione ferma, Ripristina in evidenza e subito a posto); contatto +3/−1 → +1/+1 che si respingono. Con `reduce`: niente onda, spostamenti immediati, forze istantanee. Con `shots`: 4 fotogrammi in 3D e in Sezione (i controlli in quel modo non contano: le schermate rallentano l'orologio) |
| `labselect.mjs <out> <w> <h> [porta] [shot]` | laboratorio: trascinare una carica o il vuoto (3D) non seleziona testo; dopo la selezione funziona; con `shot` schermata del pannello dopo il trascinamento |
| `glyphs.mjs <out> <w> <h> [porta]` | segni speciali (pedici, apici, ∝ ≈ → ≤ ≥ ∞, greco) in tutto il sito: i caratteri usati davvero da Chrome (`CSS.getPlatformFontsForNode`) devono essere Inter, IBM Plex Mono o i Noto di `src/fonts`, mai di sistema |
| `perf.mjs <w> <h> <dpr> <cpu×> <porta> [salva]` | sulla build, con la GPU vera: caricamento, DPR del canvas, fps su tutto lo scroll, byte scaricati alla prima visita (cache spenta, compressi, solo i file caricati), laboratorio con le cariche libere; con `salva` anche il lavoro per fotogramma senza vsync (stesso scroll in un secondo Chrome, porta + 1, `--disable-gpu-vsync --disable-frame-rate-limit`, a primo Chrome chiuso), e tutto, con data e dispositivo, va in `perf-ultima.json` (versionato: la legge la Taratura alla build). Prima del deploy: build, `perf.mjs 1440 900 2 1 <porta> salva`, build |
| `gap01.mjs <out> <w> <h> [porta]` | mobile, cap. 01 primo blocco: spazio minimo sopra il titolo perché a metà banda nessuna riga copra la sferetta (da qui il valore in `chapters.css`) |
| `tarDim.mjs <w> <h> [porta] [dim,dim,…]` | mobile, Taratura con tutte le voci aperte: per ogni dim provato, righe di testo con più del 2% dei pixel sopra una parte della scena su cui il loro colore scende sotto 4,5:1 (schermata della sola scena, righe sotto barra e indicatore escluse) |
| `wave03.mjs <out> <w> <h> [porta] [gpu] [reduce]` | onda nel capitolo 03 (prima aspetta che finisca l'onda del salto iniziale, con r = 30 cm e q = +2 µC): passaggi 30 → 15 → 7,5 cm a tempo fisso, picco della forza, ms del ritracciamento; sui plateau onda finita, F₁ = F₂ = Coulomb, etichette ×4 / ×16; nota «luce rallentata» accesa solo durante l'onda, senza regione live, mai sopra cariche, frecce o etichette; con `reduce` spostamento immediato, niente onda né nota |
| `lookdev.mjs <out> <w> <h> <dpr> [porta]` | `/lookdev.html` (server di sviluppo, GPU vera): schermate di "valori proposti" e "tutto acceso" su desktop e telefono, ms per frame senza vsync, budget; onda (q₂ si sposta di 5 cm): schermate durante il passaggio e ms del ritracciamento; forze dal campo con il ritardo (q₂ da sola e cap. 03 30 → 15 cm); riduci movimento (spostamento immediato, niente onda) |
| `prof.mjs <w> <h> <dpr> <cpu×> <porta> <id sezione>` | profilo CPU di 3 s (con `cap-04`: cariche libere) |

## Se qualcosa si blocca

Ogni script apre un Chrome con il profilo `chrome-cdp-<porta>` e lo chiude
alla fine. Se uno script si interrompe, quel Chrome può restare aperto: lo
script successivo sulla stessa porta si collega a lui e resta fermo. Inoltre,
con swiftshader (WebGL sulla CPU), un Chrome rimasto aperto consuma molta
CPU. Chiudili tutti con:

```sh
pkill -f "coulomb-verify/chrome-cdp-"
```

Uno script che dura più di 3–4 minuti è quasi sicuramente bloccato.

## Agganci di sviluppo usati dagli script

Esistono solo con `npm run dev` (`import.meta.env.DEV`), non nella build:
`__sceneBlocks`, `__sceneTargetAt` (director), `__sceneGeometry`,
`__sceneGeometryFor`, `__sceneShown`, `__sceneDust`, `__sceneGather`, `__sceneWave` (scena), `__cursorDebug`
(cursore), `__handDebug`, `__handInject` (capitolo 05).
