import { MEDIA, mm, ScrollTrigger } from '../motion/motion';
import { mountScene } from '../scene/scene';
import { initDirector } from '../scene/director';
import { measureFreeArea, measureTextArea } from '../scene/freeArea';
import { INITIAL_STATE } from '../scene/state';
import { readingsMarkup, initReadings } from '../ui/readings';
import { arrowLabelsMarkup, initArrowLabels } from '../ui/arrowLabels';
import { initCursor, type CursorHandle } from '../ui/cursor';
import { labOnlyMarkup, initLab } from './lab';
import './labOnly.css';

/**
 * Solo il laboratorio (`?anteprima=laboratorio`, preview.ts), per l'iframe del portfolio.
 * Si monta solo il capitolo 04 (niente intro, altri capitoli, indicatore, nota della luce
 * rallentata, selettore di lingua, webcam): la scena sopra, in basso una fascia con le letture
 * in una riga, i tre slider in fila e i pulsanti (labOnly.css). La pagina non scorre, quindi
 * rotella e trackpad passano alla pagina esterna; trascinare le cariche e girare la vista
 * funziona come nel sito.
 */
export function mountLabOnly(app: HTMLElement): void {
  document.documentElement.classList.add('is-lab-only', 'is-entered');
  document.body.insertAdjacentHTML('afterbegin', `<canvas class="scene" aria-hidden="true"></canvas>${arrowLabelsMarkup}`);
  app.innerHTML = labOnlyMarkup;
  // Le letture fanno parte della fascia in basso, sopra gli slider.
  app.querySelector('.lab-controls')!.insertAdjacentHTML('beforebegin', readingsMarkup);

  const canvas = document.querySelector<HTMLCanvasElement>('canvas.scene')!;
  const scene = mountScene(canvas);
  mm.add(MEDIA.motion, () => {
    scene.setReduced(false);
  });
  mm.add(MEDIA.reduce, () => {
    scene.setReduced(true);
  });
  initArrowLabels(document.body, scene);
  scene.onChange(initReadings(app.querySelector<HTMLElement>('.readings')!));
  const director = initDirector(scene, INITIAL_STATE);

  // La scena si inquadra nello spazio sopra la fascia (freeArea.ts), che cambia con la finestra e i font.
  let cursor: CursorHandle | null = null;
  const updateFreeArea = () => {
    const free = measureFreeArea();
    scene.setFrame(free);
    cursor?.setFreeArea(free);
    scene.setTextArea(measureTextArea());
  };
  updateFreeArea();
  ScrollTrigger.addEventListener('refresh', updateFreeArea);
  new ResizeObserver(updateFreeArea).observe(document.documentElement);
  new ResizeObserver(updateFreeArea).observe(app.querySelector('.lab-panel')!);

  // Niente intro: particelle già nella carica, laboratorio attivo da subito con la scena già nel suo stato.
  scene.setGather(1);
  const lab = initLab(app, scene, director, updateFreeArea, { always: true });
  cursor = initCursor(scene, lab);
  updateFreeArea();

  // Il disegno si ferma quando l'iframe non si vede (fuori dalla pagina esterna o scheda nascosta).
  // Senza radice l'osservatore misura contro la finestra della pagina più esterna.
  let inView = true;
  const syncPaused = () => scene.setPaused(!inView || document.hidden);
  new IntersectionObserver((entries) => {
    inView = entries.at(-1)?.isIntersecting ?? true;
    syncPaused();
  }).observe(canvas);
  document.addEventListener('visibilitychange', syncPaused);

  // Pronto (pagina caricata, font, fascia misurata, un fotogramma disegnato): un messaggio alla pagina
  // che lo contiene, senza dati.
  const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise((r) => window.addEventListener('load', r, { once: true }));
  // In un iframe fuori dalla vista il browser può fermare requestAnimationFrame: allora parte a tempo.
  let ready = false;
  const sendReady = () => {
    if (ready) return;
    ready = true;
    if (window.parent !== window) window.parent.postMessage('lab-pronto', '*');
  };
  Promise.all([loaded, document.fonts?.ready]).then(() => {
    ScrollTrigger.refresh();
    updateFreeArea();
    requestAnimationFrame(() => requestAnimationFrame(sendReady));
    setTimeout(sendReady, 500);
  });

  if (import.meta.env.DEV) {
    // Solo per le verifiche automatiche: disegno fermo e messaggio di pronto già mandato.
    Object.assign(window, { __labOnly: () => ({ paused: !inView || document.hidden, ready }) });
  }
}
