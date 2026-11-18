import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';
import './ui/ui.css';
import './chapters/chapters.css';
import './intro/intro.css';
import { initSmoothScroll, MEDIA, mm, ScrollTrigger } from './motion/motion';
import { mountScene } from './scene/scene';
import { initDirector } from './scene/director';
import { measureFreeArea, measureTextArea } from './scene/freeArea';
import { INITIAL_STATE } from './scene/state';
import { readingsMarkup, initReadings } from './ui/readings';
import { arrowLabelsMarkup, initArrowLabels } from './ui/arrowLabels';
import { chapterIndicatorMarkup, initChapterIndicator } from './ui/chapterIndicator';
import { titleGiantMarkup, titleMarkup, revealTitle } from './chapters/title';
import { CHARGE_RADIUS, WORLD, composition, fitCamera, screenBox, type Rect } from './scene/framing';
import { chapter01Markup } from './chapters/chapter01';
import { chapter02Markup } from './chapters/chapter02';
import { chapter03Markup, initChapter03 } from './chapters/chapter03';
import { initLawGraph } from './chapters/lawGraph';
import { upcomingMarkup } from './chapters/upcoming';
import { labMarkup, initLab } from './lab/lab';
import { initChapterMotion } from './chapters/common';
import { initIntro } from './intro/intro';

const app = document.querySelector<HTMLElement>('#app')!;

// Livelli (DESIGN.md §3): scena fissa → parole giganti → testo → interfaccia fissa.
document.body.insertAdjacentHTML(
  'afterbegin',
  `<canvas class="scene" aria-hidden="true"></canvas>${arrowLabelsMarkup}${chapterIndicatorMarkup}${readingsMarkup}`,
);
app.innerHTML = `${titleGiantMarkup}${titleMarkup}${chapter01Markup}${chapter02Markup}${chapter03Markup}${labMarkup}${upcomingMarkup}`;

const scene = mountScene(document.querySelector<HTMLCanvasElement>('canvas.scene')!);
mm.add(MEDIA.motion, () => {
  scene.setReduced(false);
});
mm.add(MEDIA.reduce, () => {
  scene.setReduced(true);
});

initSmoothScroll();
initArrowLabels(document.body, scene);
scene.onChange(initReadings(document.querySelector<HTMLElement>('.readings')!));
initChapterIndicator(document.querySelector<HTMLElement>('.chapter-indicator')!);
scene.onChange(initLawGraph(app.querySelector<HTMLElement>('.law-graph')!));
initChapterMotion(app);
initChapter03(app);
const director = initDirector(scene, INITIAL_STATE);
// La scena si inquadra nello spazio libero tra testo e pannello: va rimisurato
// a ogni refresh (resize, font caricati).
/**
 * "COULOMB" sul titolo: tra il bordo alto dello spazio libero e la sferetta,
 * calcolata con la stessa inquadratura della scena (stato del titolo,
 * INITIAL_STATE). Se non c'è spazio (< 48 px) la parola non compare: non deve
 * mai passare sopra la sferetta. La camera che segue il cursore cambia la
 * prospettiva ma non sposta la carica dal centro dell'inquadratura; 24 px di
 * margine coprono la differenza.
 */
const TITLE_WORD_GAP = 24;
const placeTitleWord = (free: Rect) => {
  const root = document.documentElement.style;
  const s = INITIAL_STATE;
  const view = { yaw: s.camYaw, pitch: s.camPitch, fov: 35, width: window.innerWidth, height: window.innerHeight };
  const fit = fitCamera(composition(s), view, free, s.pairMax);
  const r = CHARGE_RADIUS;
  const x = s.x1 * WORLD;
  const sphere = screenBox([[x - r, 0, 0], [x + r, 0, 0], [x, r, 0], [x, -r, 0], [x, 0, r], [x, 0, -r]], fit, view);
  const top = free.top;
  const height = (sphere?.top ?? top) - TITLE_WORD_GAP - top;
  const width = free.right - free.left;
  // ~0,78 em per lettera maiuscola (7 lettere), altezza della riga 1 em.
  const font = Math.min(width / (7 * 0.78), height);
  const show = window.innerWidth >= 900 && height >= 48 && font >= 40;
  root.setProperty('--tg-display', show ? 'flex' : 'none');
  root.setProperty('--tg-top', `${top}px`);
  root.setProperty('--tg-height', `${Math.max(0, height)}px`);
  root.setProperty('--tg-font', `${Math.max(0, font)}px`);
};

const updateFreeArea = () => {
  const free = measureFreeArea();
  scene.setFrame(free);
  // Le parole giganti stanno nello stesso spazio libero (chapters.css).
  document.documentElement.style.setProperty('--free-left', `${free.left}px`);
  document.documentElement.style.setProperty('--free-width', `${Math.max(0, free.right - free.left)}px`);
  placeTitleWord(free);
  scene.setTextArea(measureTextArea());
};
updateFreeArea();
ScrollTrigger.addEventListener('refresh', updateFreeArea);
// La larghezza utile cambia anche senza resize della finestra: per esempio
// quando, finita l'intro, compare la barra di scorrimento e il pannello si sposta.
new ResizeObserver(updateFreeArea).observe(document.documentElement);
initLab(app, scene, director, updateFreeArea);


initIntro({
  main: app,
  setGather: scene.setGather,
  onEnter: () => {
    document.documentElement.classList.add('is-entered');
    revealTitle(app.querySelector<HTMLElement>('.title-screen')!);
  },
});

// I font e il layout definitivo possono spostare le sezioni: ricalcola i trigger.
window.addEventListener('load', () => ScrollTrigger.refresh());
document.fonts?.ready.then(() => ScrollTrigger.refresh());
