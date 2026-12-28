import '@fontsource-variable/inter/opsz.css';
import '@fontsource-variable/inter/opsz-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
// Glifi che i file di fontsource non hanno (pedici, apici, ∝, ≈…): scripts/fonts/make-subsets.py.
import './fonts/extra.css';
import './style.css';
import './ui/ui.css';
import './chapters/chapters.css';
import './intro/intro.css';
import { initSmoothScroll, jumpTo, MEDIA, mm, ScrollTrigger } from './motion/motion';
import { mountScene } from './scene/scene';
import { initDirector } from './scene/director';
import { measureFreeArea, measureTextArea } from './scene/freeArea';
import { INITIAL_STATE } from './scene/state';
import { readingsMarkup, initReadings } from './ui/readings';
import { arrowLabelsMarkup, initArrowLabels } from './ui/arrowLabels';
import { slowLightMarkup, initSlowLight } from './ui/slowLight';
import { chapterIndicatorMarkup, initChapterIndicator } from './ui/chapterIndicator';
import { titleMarkup, revealTitle } from './chapters/title';
import { chapter01Markup } from './chapters/chapter01';
import { chapter02Markup } from './chapters/chapter02';
import { chapter03Markup, initChapter03 } from './chapters/chapter03';
import { initLawGraph } from './chapters/lawGraph';
import { chapter05Markup, initChapter05, type HandChapter } from './hand/chapter05';
import { labMarkup, initLab } from './lab/lab';
import { initCursor, type CursorHandle } from './ui/cursor';
import { initChapterMotion } from './chapters/common';
import { initIntro } from './intro/intro';
import { epilogueMarkup, initEpilogue } from './chapters/epilogue';
import { taraturaMarkup, initTaratura } from './chapters/taratura';
import { applyLang, hasReturnPoint, initLangSwitch, restoreReturnPoint } from './i18n';
import { LAB_ONLY, PREVIEW } from './preview';
import { mountLabOnly } from './lab/labOnly';

const app = document.querySelector<HTMLElement>('#app')!;
// Lingua della pagina (i18n/index.ts): <html lang>, titolo e descrizione, prima del markup.
applyLang();

/** Il sito intero (anche con `?anteprima=1`, preview.ts). */
function mountSite(): void {
  // Livelli (DESIGN.md §3): scena fissa → parole giganti → testo → interfaccia fissa.
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<canvas class="scene" aria-hidden="true"></canvas>${arrowLabelsMarkup}${chapterIndicatorMarkup}${slowLightMarkup}${readingsMarkup}`,
  );
  app.innerHTML = `${titleMarkup}${chapter01Markup}${chapter02Markup}${chapter03Markup}${labMarkup}${chapter05Markup}${epilogueMarkup}${taraturaMarkup}`;
  if (PREVIEW) {
    // Anteprima (iframe del portfolio, preview.ts): i link esterni (GitHub non si lascia incorporare) in una scheda nuova.
    document.documentElement.classList.add('is-preview');
    for (const a of app.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')) {
      a.target = '_blank';
      a.rel = 'noopener';
    }
    // Il testo resta nascosto finché la pagina non è sul primo blocco del capitolo 02 (più sotto).
    app.style.visibility = 'hidden';
  }

  const scene = mountScene(document.querySelector<HTMLCanvasElement>('canvas.scene')!);
  mm.add(MEDIA.motion, () => {
    scene.setReduced(false);
  });
  mm.add(MEDIA.reduce, () => {
    scene.setReduced(true);
  });

  initSmoothScroll();
  initArrowLabels(document.body, scene);
  initSlowLight(document.querySelector<HTMLElement>('.slow-light')!, scene);
  scene.onChange(initReadings(document.querySelector<HTMLElement>('.readings')!));
  initChapterIndicator(document.querySelector<HTMLElement>('.chapter-indicator')!);
  scene.onChange(initLawGraph(app.querySelector<HTMLElement>('.law-graph')!));
  initChapterMotion(app);
  initChapter03(app);
  initEpilogue(app);
  initTaratura();
  const director = initDirector(scene, INITIAL_STATE);
  // La scena si inquadra nello spazio libero tra testo e pannello: va rimisurato
  // a ogni refresh (resize, font caricati).
  /** Il cursore nasce dopo il laboratorio, ma lo spazio libero si misura già prima. */
  let cursor: CursorHandle | null = null;
  let hand: HandChapter | null = null;
  const updateFreeArea = () => {
    // Il capitolo 05 toglie in basso lo spazio del video dell'HUD, quando è acceso.
    const base = measureFreeArea();
    const free = hand ? hand.adjustFreeArea(base) : base;
    scene.setFrame(free);
    cursor?.setFreeArea(free);
    scene.setTextArea(measureTextArea());
  };
  updateFreeArea();
  ScrollTrigger.addEventListener('refresh', updateFreeArea);
  // La larghezza utile cambia anche senza resize della finestra: per esempio
  // quando, finita l'intro, compare la barra di scorrimento e il pannello si sposta.
  new ResizeObserver(updateFreeArea).observe(document.documentElement);
  const lab = initLab(app, scene, director, updateFreeArea);
  hand = initChapter05(app, scene, director, updateFreeArea);
  cursor = initCursor(scene, lab);
  updateFreeArea();


  const enter = () => {
    document.documentElement.classList.add('is-entered');
    revealTitle(app.querySelector<HTMLElement>('.title-screen')!);
  };
  if (PREVIEW) {
    // Niente intro: particelle già raccolte nella carica.
    scene.setGather(1);
    enter();
  } else {
    initIntro({ main: app, setGather: scene.setGather, onEnter: enter });
  }

  // I font e il layout definitivo possono spostare le sezioni: ricalcola i trigger.
  window.addEventListener('load', () => ScrollTrigger.refresh());
  document.fonts?.ready.then(() => ScrollTrigger.refresh());

  // Selettore di lingua: cambiare lingua ricarica la pagina; dopo, si torna allo stesso punto,
  // a layout definitivo (pagina caricata e font pronti).
  initLangSwitch();
  const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise((r) => window.addEventListener('load', r, { once: true }));
  Promise.all([loaded, document.fonts?.ready]).then(() => {
    ScrollTrigger.refresh();
    restoreReturnPoint(jumpTo, () => ScrollTrigger.refresh());
    if (PREVIEW) {
      // Anteprima: si parte dal primo blocco del capitolo 02 (le due cariche), con la scena già lì.
      // Dopo un cambio di lingua invece si torna dove si era (restoreReturnPoint).
      const first = app.querySelector('#cap-02 [data-scene]');
      const y = first ? director.plateauCenter(first) : null;
      if (!hasReturnPoint && y !== null) jumpTo(y);
      director.snap();
      app.style.visibility = '';
    }
  });
}

// `?anteprima=laboratorio`: solo il capitolo 04, gli altri non si montano (lab/labOnly.ts).
if (LAB_ONLY) mountLabOnly(app);
else mountSite();
