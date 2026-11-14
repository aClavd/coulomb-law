# Coulomb LAW

Sito educativo in italiano, pagina unica in stile scrollytelling, sulla forza di Coulomb tra due cariche puntiformi. Simulazioni interattive in 2D, 3D e con hand tracking via webcam.

## Stack
- Vite + TypeScript, vanilla (niente framework UI)
- GSAP + ScrollTrigger (animazioni legate allo scroll), Lenis (smooth scroll)
- Canvas 2D per la simulazione 2D
- Three.js (+ OrbitControls) per la simulazione 3D
- @mediapipe/tasks-vision (HandLandmarker), tutto lato client
- Vitest per i test

## Comandi
- `npm run dev` — server di sviluppo
- `npm test` — test unitari (Vitest)
- `npm run typecheck` — controllo tipi
- `npm run build` / `npm run preview` — build di produzione

## Struttura
```
src/
  physics/   modulo puro: NESSUNA dipendenza da DOM, canvas, Three.js o GSAP
  sections/  sezioni narrative (hero, concetti, formula, chiusura)
  sim2d/     simulazione Canvas 2D
  sim3d/     simulazione Three.js
  hand/      webcam + HandLandmarker + mappatura gesti
  motion/    setup Lenis/ScrollTrigger, gestione prefers-reduced-motion
  theme.ts   colori condivisi (unica fonte di verità)
```

## Fisica (deve essere corretta)
- k = 8.9875e9 N·m²/C²; tutti i calcoli in unità SI (C, m, N). L'interfaccia mostra µC e cm, ma converte ai bordi.
- Modulo della forza uguale sulle due cariche, versi opposti (terza legge di Newton).
- Distanza minima (`R_MIN`) per evitare la singolarità a r → 0.
- Separare scala fisica e scala visiva: la lunghezza delle frecce usa scala logaritmica/clamp, ma i numeri mostrati sono sempre quelli reali.
- Numeri mostrati in notazione scientifica leggibile (es. `8,99 × 10⁻¹ N`), formato italiano.
- Ogni modifica a `src/physics/` va coperta da test Vitest.

## Regole di animazione
- Parallax e stagger SOLO nelle parti narrative, MAI dentro le simulazioni.
- Parallax controllato: max 40–60 px di spostamento (clamp), 2–3 livelli a velocità diverse.
- Stagger: 60–100 ms tra elementi.
- Animare solo `transform` e `opacity`.
- `prefers-reduced-motion`: niente parallax né smooth scroll, reveal istantanei.
- 60 fps: `requestAnimationFrame`, niente lavoro pesante nel thread principale durante lo scroll. Le simulazioni si mettono in pausa fuori dal viewport.
- L'hand tracking gira SOLO quando la sua sezione è visibile; la webcam si attiva SOLO con un pulsante esplicito, mai in automatico, e si spegne (track.stop()) quando si esce dalla sezione.
- Fallback mouse/slider se la webcam è negata o non disponibile; su mobile hand tracking disattivato con messaggio.

## Design
- Tema scuro, pulito, scientifico ma moderno. Tipografia leggibile, responsive fino a 360 px.
- Colori da `src/theme.ts`: positivo caldo (rosso/arancio), negativo freddo (blu), neutro grigio — coerenti in 2D, 3D e hand tracking.
- Testi dell'interfaccia in italiano.

## Modo di lavorare
Fasi: 1) setup + fisica + test, 2) simulazione 2D, 3) scroll con parallax/stagger, 4) 3D, 5) hand tracking, 6) rifinitura e accessibilità.
Alla fine di ogni fase: fermarsi, spiegare come verificare (comando, cosa guardare), aspettare l'ok. Un commit git per fase.
