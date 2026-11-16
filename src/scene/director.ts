import { ScrollTrigger } from '../motion/motion';
import { stateAt, type Keyframe, type SceneState, type StatePatch } from './state';
import type { SceneHandle } from './scene';

const MOBILE = 760;

/**
 * Collega lo scroll alla scena. Ogni elemento con `data-scene='{"q1":4,...}'`
 * è un keyframe: lo stato cambia mentre il suo bordo superiore va dal 95% al
 * 45% dell'altezza della finestra, poi resta fermo fino al keyframe dopo.
 * `data-scene-mobile` aggiunge modifiche valide solo sotto i 760 px.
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
    keys = els
      .map((el) => {
        const top = el.getBoundingClientRect().top + window.scrollY;
        const patch = { ...parse(el.dataset.scene), ...(mobile ? parse(el.dataset.sceneMobile) : {}) };
        return { start: top - vh * 0.95, end: top - vh * 0.45, patch };
      })
      .sort((a, b) => a.start - b.start);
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
