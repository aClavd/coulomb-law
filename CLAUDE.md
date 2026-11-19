# Coulomb LAW

Sito educativo in italiano sulla forza di Coulomb tra due cariche puntiformi. Concept: **"un osservatorio"** — una sola scena WebGL fissa con le due cariche protagoniste, che evolve con lo scroll; il testo scorre sopra in una colonna stretta; un pannello letture (q₁, q₂, r, F) è sempre visibile. Finale con hand tracking via webcam.

**Il design è definito in `DESIGN.md`** (palette, font, griglia, animazioni con durate ed easing, comportamento della scena per capitolo). Riferimenti visivi in `references/` (si prendono principi, non asset).

## Stack
- Vite + TypeScript, vanilla (niente framework UI)
- GSAP + ScrollTrigger (animazioni legate allo scroll), Lenis (smooth scroll)
- Three.js per la scena fissa (particelle con shader propri); Canvas 2D come riserva senza WebGL
- Font self-hosted: Newsreader (serif editoriale) + IBM Plex Mono (etichette e numeri)
- @mediapipe/tasks-vision (HandLandmarker), tutto lato client
- Vitest per i test

## Comandi
- `npm run dev` — server di sviluppo
- `npm test` — test unitari (Vitest)
- `npm run typecheck` — controllo tipi
- `npm run build` / `npm run preview` — build di produzione
- `npm run copy-mediapipe` — copia i wasm di MediaPipe da node_modules in `public/mediapipe/wasm/` (parte da solo prima di `dev` e `build`; la cartella è in .gitignore). Il modello `hand_landmarker.task` è nel repository in `public/mediapipe/`, con LICENSE e README (URL, SHA-256)

## Struttura
```
src/
  physics/   modulo puro: NESSUNA dipendenza da DOM, canvas, Three.js o GSAP
  scene/     scena fissa: state.ts (stato + keyframe, puro e testato), scene.ts (Three.js),
             fieldFlow.ts (particelle lungo le linee), director.ts (scroll → stato), fallback2d.ts
  chapters/  titolo e capitoli 01–05 (markup + reveal); data-scene='{…}' = keyframe della scena
  intro/     intro con frasi, barra e pulsante Entra
  ui/        pannello letture, indicatore di capitolo
  lab/       capitolo 04 laboratorio: model.ts (vincoli e moto libero, puro e testato), lab.ts (controlli, trascinamento)
  sim2d/     vecchia simulazione 2D (non montata; il laboratorio l'ha sostituita)
  hand/      capitolo 05: gesture.ts + oneEuro.ts (apertura normalizzata, calibrazione, filtro; puri e testati),
             tracker.ts (webcam + HandLandmarker, caricati solo al pulsante), chapter05.ts (markup, HUD, slider)
  motion/    setup Lenis/ScrollTrigger, lockScroll, gestione prefers-reduced-motion
  theme.ts   colori condivisi (unica fonte di verità, duplicati come variabili CSS in style.css)
```

## Fisica (deve essere corretta)
- k = 8.9875e9 N·m²/C²; tutti i calcoli in unità SI (C, m, N). L'interfaccia mostra µC e cm, ma converte ai bordi.
- Modulo della forza uguale sulle due cariche, versi opposti (terza legge di Newton).
- Distanza minima (`R_MIN`) per evitare la singolarità a r → 0.
- Separare scala fisica e scala visiva: la lunghezza delle frecce usa scala logaritmica/clamp, ma i numeri mostrati sono sempre quelli reali.
- Numeri mostrati in notazione scientifica leggibile (es. `8,99 × 10⁻¹ N`), formato italiano.
- Le cariche sono **sferette conduttrici nel vuoto** di raggio fisso 1,75 cm (< r_min/2, r_min = 4 cm): carica solo in superficie, |q| letto dalla densità dei punti, induzione σ ∝ 1 + a·cos θ con a = −3(q′/q)(R/r)² (`src/physics/induction.ts`). Le forze restano quelle di Coulomb tra cariche puntiformi.
- Ogni modifica a `src/physics/` va coperta da test Vitest.

## Regole di animazione
- Parallax e stagger SOLO nelle parti narrative, MAI dentro le simulazioni (capitoli 04–05 interattivi, pannello letture).
- Parallax controllato: solo sulla **polvere di fondo**, spostamento verticale a una frazione dello scroll con clamp 40–60 px (oggi ±50 px, legato al ritmo dei blocchi: `dustOffset` in `scene/state.ts`). 3 livelli: scena ferma (cariche, campo e frecce non si muovono con lo scroll), polvere sfasata, testo. Niente parallax nel laboratorio e con riduci movimento. Niente parole giganti.
- Lo stato della scena segue lo scroll con smorzamento esponenziale nel render loop (niente GSAP nella scena).
- I valori del pannello letture non si animano: mostrano subito il valore vero.
- Stagger: 60–100 ms tra elementi.
- Animare solo `transform` e `opacity` (unica eccezione: `filter: blur` della comparsa parola per parola dei titoli, meno di un secondo, poi tolto).
- Regole del movimento (DESIGN.md §6): un movimento non inverte mai direzione; titoli dei capitoli parola per parola (da sfocata a nitida, salita 8–12 px, 60–90 ms tra le parole); nei passaggi ease-out e mai un momento del tutto fermo tra due movimenti grandi.
- `prefers-reduced-motion`: niente parallax né smooth scroll, reveal istantanei, intro statica, scena senza flusso/respiro che salta allo stato del capitolo.
- 60 fps: `requestAnimationFrame`, niente lavoro pesante nel thread principale durante lo scroll. Le linee di campo si ricalcolano solo quando cambiano cariche o posizioni. Budget: ≤ 20k particelle desktop, ≤ 8k mobile, DPR ≤ 1,5.
- L'hand tracking gira SOLO quando la sua sezione è visibile; la webcam si attiva SOLO con un pulsante esplicito, mai in automatico, e si spegne (track.stop()) quando si esce dalla sezione.
- Fallback mouse/slider se la webcam è negata o non disponibile; su mobile hand tracking disattivato con messaggio.
- Cursore "carica di prova" (`src/ui/cursor.ts`, misura in `src/scene/probe.ts`): solo con `(hover: hover) and (pointer: fine)`, su touch niente. Misura E con `fieldAt` sul piano delle cariche; "E ≈ 0" con il rapporto di cancellazione |E_tot|/Σ|E_i| < 0,03; dentro una sferetta "E = 0 · dentro il conduttore". Il punto centrale segue il mouse senza ritardo (solo l'anello insegue, mai con riduci movimento). Mai sopra testo o pannello: lì cursore di sistema. È lo stesso strumento della sonda luminosa.

## Design (dettagli in DESIGN.md)
- Fondo blu notte quasi nero; colori da `src/theme.ts`: SOLO caldo = positivo, freddo = negativo; tutto il resto in grigi-blu.
- Due livelli tipografici: serif editoriale (titoli, testo, formule) e monospace (etichette, numeri, HUD).
- VIETATO: gradienti decorativi, glassmorphism, card in griglia, icone decorative, emoji, ombre.
- Responsive fino a 360 px, nessuno scroll orizzontale. Testi dell'interfaccia in italiano.

## Modo di lavorare
Fasi completate (vecchia struttura): 1) setup + fisica + test, 2) simulazione 2D, 3) scrollytelling — poi l'identità visiva è stata rifatta.
Fasi nuove (A, B, C e D completate): A) intro + capitolo 01 + scena fissa, B) capitoli 02–03, C) capitolo 04 laboratorio (assorbe 2D e 3D), D) capitolo 05 hand tracking HUD, E) epilogo, accessibilità, prestazioni, deploy.
Alla fine di ogni fase: fermarsi, spiegare come verificare (comando, cosa guardare), aspettare l'ok. Un commit git per fase.
