import { scrollToTop } from '../motion/motion';
import { chapterLabel, howLink } from './common';
import { C_LIGHT, K, formatSci } from '../physics';
import { LOOK } from '../scene/look';
import { LANG, M, fmt } from '../i18n';

/** Quante volte è rallentata la luce nel capitolo 03 (c / c′, da look.ts). */
const slowdown = formatSci(LANG, C_LIGHT / LOOK.wave.ch03.c, '', 1);

/**
 * Epilogo (DESIGN.md §4, ultima riga della tabella). La scena torna alla
 * coppia + − a 10 cm, nella vista 3D; nel vuoto prima del secondo blocco la
 * camera si allontana (frameRef più largo) e la scena si attenua (dim 0,5).
 * Il pannello resta in tempo reale: mostra i valori veri della coppia in scena.
 */
const pair = { q1: 2, q2: -2, x1: -0.05, x2: 0.05, q2Visible: 1, forces: 1, reach: 1, arrowLinear: 0, section: 0 };

const E = M.epilogue;
const summary: [string, string][] = [
  [E.sumLaw, E.sumLawValue],
  [E.sumConstant, fmt(E.sumConstantValue, { k: formatSci(LANG, K, 'N·m²/C²') })],
  [E.sumDirection, E.sumDirectionValue],
  [E.sumThird, E.sumThirdValue],
  [E.sumDistance, E.sumDistanceValue],
  [E.sumCharge, E.sumChargeValue],
  [E.sumConductor, E.sumConductorValue],
];

export const epilogueMarkup = `
  <section class="chapter epilogue" id="epilogo" data-chapter="" data-chapter-name="${E.name}" aria-labelledby="ep-title">
    <div class="chapter-col">
      <div class="block" data-block data-scene='${JSON.stringify({ ...pair, camYaw: 24, camPitch: 16, dim: 0.15, frameRef: 0.2, pairMax: 0.45 })}' data-scene-mobile='{"dim":0.35}'>
        ${chapterLabel('', E.name)}
        <h2 id="ep-title" data-title-words>${E.title}</h2>
        <p class="lead">${E.lead}</p>
        <dl class="summary">
          ${summary.map(([k, v]) => `<div><dt class="mono">${k}</dt><dd>${v}</dd></div>`).join('')}
        </dl>
      </div>

      <div class="block" data-block data-scene='{"camYaw":38,"camPitch":22,"dim":0.5,"frameRef":0.3,"pairMax":0.36}' data-scene-mobile='{"dim":0.55}'>
        <h3>${E.h3}</h3>
        <p>${fmt(E.p1, { k: formatSci(LANG, K, 'N·m²/C²', 5) })}</p>
        <p>${fmt(E.p2, { factor: slowdown })}</p>
        <p>${E.p3}</p>
        <p>${E.p4}</p>
        ${howLink('tar-fonti', '', E.how, E.howName)}
      </div>
    </div>
  </section>
`;

/** "Torna all'inizio" (in fondo alla pagina, dopo la Taratura): salto immediato in cima (niente lunga corsa attraverso i capitoli), focus sul titolo. */
export function initEpilogue(root: HTMLElement): void {
  root.querySelector<HTMLButtonElement>('[data-epilogue="top"]')?.addEventListener('click', () => {
    scrollToTop();
    root.querySelector<HTMLElement>('#site-title')?.focus({ preventScroll: true });
  });
}
