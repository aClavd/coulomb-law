import { ScrollTrigger } from '../motion/motion';
import { plateauKeyframes, stateAt, type BlockSpan, type Keyframe, type SceneState, type StatePatch } from './state';
import type { SceneHandle } from './scene';

const MOBILE = 760;

/**
 * Collega lo scroll alla scena. Ogni elemento con `data-scene='{"q1":4,...}'`
 * è un blocco con il suo stato. Regola dei plateau (plateauKeyframes): finché
 * il testo del blocco è tra il 30% e il 70% della finestra lo stato resta
 * fermo sul suo valore; si cambia solo nello spazio tra due blocchi, così la
 * scena non anticipa mai il testo che si sta leggendo.
 * I bordi misurati sono quelli del contenuto (primo e ultimo figlio), non del
 * riquadro con i suoi margini vuoti. `data-scene-mobile` aggiunge modifiche
 * valide solo sotto i 760 px.
 * Sezioni sticky (il testo resta fermo mentre si scorre): con
 * `data-scene-span=".antenato"` e `data-scene-pinned=".contenuto"` il plateau
 * dura finché il contenuto fermo non esce dalla banda di lettura, cioè fino
 * alla posizione in cui si troverà quando la sezione smette di essere ferma.
 */
export interface Director {
  /** Sospende il controllo dello scroll (il laboratorio guida la scena). */
  pause(on: boolean): void;
}

export function initDirector(scene: SceneHandle, base: SceneState): Director {
  const els = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
  let keys: Keyframe[] = [];
  let paused = false;

  const parse = (json: string | undefined): StatePatch => {
    if (!json) return {};
    try {
      return JSON.parse(json) as StatePatch;
    } catch {
      console.warn('data-scene non valido:', json);
      return {};
    }
  };

  const update = () => {
    if (!paused) scene.setTarget(stateAt(base, keys, window.scrollY));
  };

  const measure = () => {
    const vh = window.innerHeight;
    const mobile = window.innerWidth < MOBILE;
    const blocks: BlockSpan[] = els.map((el) => {
      const first = el.firstElementChild ?? el;
      const last = el.lastElementChild ?? el;
      const patch = { ...parse(el.dataset.scene), ...(mobile ? parse(el.dataset.sceneMobile) : {}) };
      let bottom = last.getBoundingClientRect().bottom + window.scrollY;
      const span = el.dataset.sceneSpan ? el.closest<HTMLElement>(el.dataset.sceneSpan) : null;
      const pinned = span && el.dataset.scenePinned ? span.querySelector<HTMLElement>(el.dataset.scenePinned) : null;
      const sticky = pinned?.parentElement;
      if (span && pinned && sticky) {
        // Dove sarà il fondo del contenuto quando lo sticky arriva in fondo alla sezione:
        // la distanza contenuto–sticky non dipende dallo scroll.
        const s = sticky.getBoundingClientRect();
        bottom = span.getBoundingClientRect().bottom + window.scrollY - s.height + (pinned.getBoundingClientRect().bottom - s.top);
      } else if (span) {
        bottom = span.getBoundingClientRect().bottom + window.scrollY;
      }
      return { top: first.getBoundingClientRect().top + window.scrollY, bottom, patch };
    });
    keys = plateauKeyframes(blocks, vh);
    update();
  };

  ScrollTrigger.addEventListener('refresh', measure);
  window.addEventListener('scroll', update, { passive: true });
  measure();

  return {
    pause(on) {
      paused = on;
      if (!on) update();
    },
  };
}
