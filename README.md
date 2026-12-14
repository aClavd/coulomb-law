# Coulomb LAW

*[English below](#english)*

Un osservatorio sulla forza tra due cariche elettriche: una scena 3D che segue la lettura, un laboratorio da provare e un finale in cui la distanza si controlla con le dita, via webcam e tutto nel browser.

**Sito:** https://coulomb-law-nu.vercel.app

![Due cariche, una positiva e una negativa, con le linee del campo elettrico e il titolo Coulomb LAW](public/og.jpg)

## Farlo girare

Serve Node 22.

```sh
npm ci
npm run dev     # server di sviluppo
npm test        # test (Vitest)
```

## Stack

Vite e TypeScript senza framework, Three.js per la scena, GSAP con ScrollTrigger e Lenis per lo scroll, MediaPipe Tasks Vision per la mano: tutto lato client.

## La fisica

La fisica è in `src/physics/`: legge di Coulomb in unità SI, induzione sulle sferette conduttrici, contatto e campo ritardato. Il modulo è puro, senza DOM né grafica, ed è coperto dai test. Cosa è semplificato e come è costruito lo strumento lo spiega la sezione «Taratura dello strumento», in fondo al sito.

## Crediti

- [three.js](https://threejs.org) (MIT), [GSAP](https://gsap.com) (licenza standard «no charge»), [Lenis](https://github.com/darkroomengineering/lenis) (MIT).
- [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe) e il modello Hand Landmarker (Apache 2.0). Il modello è in `public/mediapipe/`, con la sua licenza e la provenienza.
- Caratteri: [Inter](https://rsms.me/inter/), [IBM Plex Mono](https://github.com/IBM/plex), Noto Sans Mono e Noto Sans Math (SIL Open Font License 1.1). Arrivano da [Fontsource](https://fontsource.org), più alcuni glifi in `src/fonts/`, dove ci sono anche le licenze.

Progettato da aclavd.

## Licenza

Il codice è sotto licenza [MIT](LICENSE). Modello, caratteri e librerie hanno le loro licenze, elencate sopra.

---

## English

An observatory for the force between two electric charges: a 3D scene that follows your reading, a lab to try, and a finale where your fingers set the distance, via webcam and all in the browser.

**Site:** https://coulomb-law-nu.vercel.app (the page is in Italian and English: **IT · EN** at the top).

### Running it

You need Node 22.

```sh
npm ci
npm run dev     # development server
npm test        # tests (Vitest)
```

### Stack

Vite and TypeScript with no framework, Three.js for the scene, GSAP with ScrollTrigger and Lenis for scrolling, MediaPipe Tasks Vision for the hand: everything runs client-side.

### The physics

The physics lives in `src/physics/`: Coulomb's law in SI units, induction on the conducting spheres, contact, and the retarded field. The module is pure, with no DOM or graphics, and is covered by tests. What is simplified and how the instrument is built is explained in the "Instrument calibration" section at the end of the site.

### Credits

- [three.js](https://threejs.org) (MIT), [GSAP](https://gsap.com) (standard "no charge" license), [Lenis](https://github.com/darkroomengineering/lenis) (MIT).
- [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe) and the Hand Landmarker model (Apache 2.0). The model is in `public/mediapipe/`, with its licence and source.
- Typefaces: [Inter](https://rsms.me/inter/), [IBM Plex Mono](https://github.com/IBM/plex), Noto Sans Mono and Noto Sans Math (SIL Open Font License 1.1). They come from [Fontsource](https://fontsource.org), plus a few glyphs in `src/fonts/`, where the licences are too.

Designed by aclavd.

### Licence

The code is under the [MIT](LICENSE) licence. The model, typefaces and libraries keep their own licences, listed above.
