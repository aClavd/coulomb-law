import { scrollToTop } from '../motion/motion';
import { chapterLabel } from './common';
import { C_LIGHT, formatSci } from '../physics';
import { LOOK } from '../scene/look';

/** Quante volte è rallentata la luce nel capitolo 03 (c / c′, da look.ts). */
const slowdown = formatSci(C_LIGHT / LOOK.wave.ch03.c, '', 1);

/**
 * Epilogo (DESIGN.md §4, ultima riga della tabella). La scena torna alla
 * coppia + − a 10 cm, nella vista 3D; nel vuoto prima del secondo blocco la
 * camera si allontana (frameRef più largo) e la scena si attenua (dim 0,5).
 * Il pannello resta in tempo reale: mostra i valori veri della coppia in scena.
 */
const pair = { q1: 2, q2: -2, x1: -0.05, x2: 0.05, q2Visible: 1, forces: 1, reach: 1, arrowLinear: 0, section: 0 };

const summary: [string, string][] = [
  ['Legge', '<i>F</i> = <i>k</i> · |<i>q</i><sub>1</sub><i>q</i><sub>2</sub>| / <i>r</i><sup>2</sup>'],
  ['Costante', '<i>k</i> = 8,99 × 10⁹ N·m²/C²'],
  ['Verso', 'segni uguali si respingono, segni opposti si attirano'],
  ['Terza legge', 'F₁ = −F₂: stesso modulo, versi opposti'],
  ['Distanza', 'r dimezzata → F × 4'],
  ['Carica', 'q₁ raddoppiata → F × 2'],
  ['Conduttore', 'la carica sta sulla superficie; dentro la sferetta E = 0'],
];

export const epilogueMarkup = `
  <section class="chapter epilogue" id="epilogo" data-chapter="—" data-chapter-name="Epilogo" aria-labelledby="ep-title">
    <div class="chapter-col">
      <div class="block" data-block data-scene='${JSON.stringify({ ...pair, camYaw: 24, camPitch: 16, dim: 0.15, frameRef: 0.2, pairMax: 0.45 })}' data-scene-mobile='{"dim":0.35}'>
        ${chapterLabel('—', 'Epilogo')}
        <h2 id="ep-title" data-title-words>Quello che hai misurato</h2>
        <p class="lead">Due cariche si attirano o si respingono con una forza che dipende solo da quanto sono cariche e da quanto sono lontane.</p>
        <dl class="summary">
          ${summary.map(([k, v]) => `<div><dt class="mono">${k}</dt><dd>${v}</dd></div>`).join('')}
        </dl>
      </div>

      <div class="block" data-block data-scene='{"camYaw":38,"camPitch":22,"dim":0.5,"frameRef":0.3,"pairMax":0.36}' data-scene-mobile='{"dim":0.55}'>
        <h3>Il modello, onestamente</h3>
        <p>Due sferette conduttrici nel vuoto, trattate come cariche puntiformi per la forza. I numeri del pannello sono calcolati in unità SI con k = 8,9875 × 10⁹ N·m²/C²; la lunghezza delle frecce, invece, è in una scala scelta per stare sullo schermo.</p>
        <p>Quando nel capitolo 03 le cariche si spostano, il campo è quello di Liénard–Wiechert, calcolato dalla posizione che ogni carica aveva quando il segnale è partito, con la luce rallentata di circa ${slowdown} volte perché il fronte si veda. La piega che il fronte lascia nelle linee è radiazione: il campo che si stacca da una carica accelerata.</p>
        <p>Nel laboratorio le forze sono istantanee, calcolate con le posizioni del momento; nel capitolo 03 invece la forza aspetta il fronte del campo, con la luce rallentata.</p>
        <p>Il riconoscimento della mano gira nel tuo browser: nessuna immagine lascia il computer.</p>
        <p class="aside mono">Tipografia: Newsreader, IBM Plex Mono · Scena: Three.js · Movimento: GSAP, Lenis · Mano: MediaPipe Hand Landmarker (Apache 2.0)</p>
        <div class="epilogue-actions">
          <button type="button" class="btn-bracket" data-epilogue="top"><span class="br"></span>Torna all'inizio</button>
        </div>
      </div>
    </div>
  </section>
`;

/** "Torna all'inizio": salto immediato in cima (niente lunga corsa attraverso i capitoli), focus sul titolo. */
export function initEpilogue(root: HTMLElement): void {
  root.querySelector<HTMLButtonElement>('[data-epilogue="top"]')?.addEventListener('click', () => {
    scrollToTop();
    root.querySelector<HTMLElement>('#site-title')?.focus({ preventScroll: true });
  });
}
