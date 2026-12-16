import { ScrollTrigger } from '../motion/motion';
import {
  PLATEAU,
  PLATEAU_MIN_SPACE,
  collapseScroll,
  dustOffset,
  plateauKeyframes,
  plateauSpaces,
  stateAt,
  type BlockSpan,
  type Keyframe,
  type SceneState,
  type StatePatch,
} from './state';
import type { SceneHandle } from './scene';

const MOBILE = 760;

/** Spostamento verticale dato da un transform (es. y di GSAP), 0 se non c'è. */
function shiftY(el: Element): number {
  const t = getComputedStyle(el).transform;
  return t && t !== 'none' ? new DOMMatrixReadOnly(t).m42 : 0;
}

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
  /** Posizione di scroll a metà del plateau del blocco `el` (testo a metà della banda di lettura), o null. */
  plateauCenter(el: Element): number | null;
  /** Applica subito lo stato della posizione di scroll attuale, senza transizione (anteprima). */
  snap(): void;
}

export function initDirector(scene: SceneHandle, base: SceneState): Director {
  const els = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
  let keys: Keyframe[] = [];
  let paused = false;
  let blocks: BlockSpan[] = [];

  const parse = (json: string | undefined): StatePatch => {
    if (!json) return {};
    try {
      return JSON.parse(json) as StatePatch;
    } catch {
      console.warn('data-scene non valido:', json);
      return {};
    }
  };

  /** Nome leggibile di un blocco per i messaggi: titolo, oppure capitolo + posizione. */
  const nameOf = (el: HTMLElement): string => {
    const title = el.querySelector('h2, h3')?.textContent?.trim();
    if (title) return `«${title}»`;
    const chapter = el.closest<HTMLElement>('[data-chapter-name]')?.dataset.chapterName ?? '?';
    const siblings = [...(el.parentElement?.querySelectorAll(':scope > [data-scene]') ?? [])];
    return `${chapter} · ${el.className || 'blocco'} ${siblings.indexOf(el) + 1}/${siblings.length}`;
  };

  /**
   * Solo in sviluppo: avvisa se tra due testi non c'è spazio per la
   * transizione (testo aggiunto, blocco troppo basso…). In quel caso la scena
   * cambierebbe mentre uno dei due testi si sta ancora leggendo.
   */
  const warned = new Set<string>();
  const warnTightSpaces = (blocks: BlockSpan[], vh: number) => {
    for (const { prev, next, space } of plateauSpaces(blocks, vh)) {
      if (space >= PLATEAU_MIN_SPACE) continue;
      // Una volta per coppia di blocchi e dimensione della finestra (refresh ripetuti).
      const key = `${prev}-${next}-${window.innerWidth}x${vh}`;
      if (warned.has(key)) continue;
      warned.add(key);
      console.warn(
        `[scena] plateau stretti: ${Math.round(space)} px tra ${nameOf(els[prev]!)} e ${nameOf(els[next]!)} ` +
          `(minimo ${PLATEAU_MIN_SPACE} px, finestra ${window.innerWidth}×${vh}). La scena cambierà mentre si legge.`,
      );
    }
  };

  /** Centri delle bande di lettura: il parallax della polvere è legato al ritmo dei blocchi. */
  let centers: number[] = [];
  /** Tratti di scroll in cui la polvere sta ferma ([data-scene-hold]: il laboratorio mentre è fermo). */
  let holds: [number, number][] = [];
  const update = () => {
    // Polvere: ferma nei tratti `holds` (niente parallax nelle simulazioni), senza salti all'uscita.
    scene.setDustOffset(dustOffset(collapseScroll(window.scrollY, holds), centers));
    if (paused) return; // laboratorio: guidano i controlli
    scene.setTarget(stateAt(base, keys, window.scrollY));
  };

  const measure = () => {
    const vh = window.innerHeight;
    const mobile = window.innerWidth < MOBILE;
    /** Posizione nel documento senza lo spostamento delle animazioni di comparsa (translateY). */
    const docTop = (e: Element) => e.getBoundingClientRect().top + window.scrollY - shiftY(e);
    const docBottom = (e: Element) => e.getBoundingClientRect().bottom + window.scrollY - shiftY(e);
    blocks = els.map((el) => {
      // Primo e ultimo elemento VISIBILE: un figlio nascosto (display: none,
      // per esempio l'etichetta di capitolo su mobile) ha un riquadro vuoto in 0.
      const shown = [...el.children].filter((c) => {
        const r = c.getBoundingClientRect();
        return r.width > 0 || r.height > 0;
      });
      const first = shown[0] ?? el;
      const last = shown.at(-1) ?? el;
      const patch = { ...parse(el.dataset.scene), ...(mobile ? parse(el.dataset.sceneMobile) : {}) };
      let bottom = docBottom(last);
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
      return { top: docTop(first), bottom, patch };
    });
    keys = plateauKeyframes(blocks, vh);
    holds = [...document.querySelectorAll<HTMLElement>('[data-scene-hold]')].map((el) => {
      const r = el.getBoundingClientRect();
      return [r.top + window.scrollY, r.bottom + window.scrollY - vh] as [number, number];
    });
    centers = blocks
      .map((b) => collapseScroll((b.top - PLATEAU.enter * vh + b.bottom - PLATEAU.leave * vh) / 2, holds))
      .sort((a, b) => a - b);
    if (import.meta.env.DEV) warnTightSpaces(blocks, vh);
    update();
  };

  if (import.meta.env.DEV) {
    // Solo in sviluppo, per le verifiche automatiche: i blocchi come li misura
    // il director e lo stato bersaglio a una posizione di scroll qualsiasi.
    Object.assign(window, {
      __sceneBlocks: () => blocks.map((b, i) => ({ name: nameOf(els[i]!), top: b.top, bottom: b.bottom, lab: !!els[i]!.closest('.lab') })),
      __sceneTargetAt: (y: number) => stateAt(base, keys, y),
    });
  }

  ScrollTrigger.addEventListener('refresh', measure);
  window.addEventListener('scroll', update, { passive: true });
  measure();

  return {
    pause(on) {
      paused = on;
      if (!on) update();
    },
    plateauCenter(el) {
      const b = blocks[els.indexOf(el as HTMLElement)];
      if (!b) return null;
      const vh = window.innerHeight;
      return Math.max(0, (b.top - PLATEAU.enter * vh + b.bottom - PLATEAU.leave * vh) / 2);
    },
    snap() {
      if (!paused) scene.setTarget(stateAt(base, keys, window.scrollY), true);
    },
  };
}
