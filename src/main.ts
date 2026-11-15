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
import { INITIAL_STATE } from './scene/state';
import { readingsMarkup, initReadings } from './ui/readings';
import { chapterIndicatorMarkup, initChapterIndicator } from './ui/chapterIndicator';
import { titleMarkup, revealTitle } from './chapters/title';
import { chapter01Markup } from './chapters/chapter01';
import { upcomingMarkup } from './chapters/upcoming';
import { initChapterMotion } from './chapters/common';
import { initIntro } from './intro/intro';

const app = document.querySelector<HTMLElement>('#app')!;

// Livelli (DESIGN.md §3): scena fissa → parole giganti → testo → interfaccia fissa.
document.body.insertAdjacentHTML(
  'afterbegin',
  `<canvas class="scene" aria-hidden="true"></canvas>${chapterIndicatorMarkup}${readingsMarkup}`,
);
app.innerHTML = `${titleMarkup}${chapter01Markup}${upcomingMarkup}`;

const scene = mountScene(document.querySelector<HTMLCanvasElement>('canvas.scene')!);
mm.add(MEDIA.motion, () => {
  scene.setReduced(false);
});
mm.add(MEDIA.reduce, () => {
  scene.setReduced(true);
});

initSmoothScroll();
scene.onChange(initReadings(document.querySelector<HTMLElement>('.readings')!));
initChapterIndicator(document.querySelector<HTMLElement>('.chapter-indicator')!);
initChapterMotion(app);
initDirector(scene, INITIAL_STATE);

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
