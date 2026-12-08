import { chapterLabel, howLink } from './common';
import { M } from '../i18n';

/**
 * Capitolo 02 · Due segni. Entra la seconda carica a 20 cm (x = ±10 cm):
 * prima + +, poi + −. Compaiono le due forze, uguali e opposte.
 * frameRef/pairMax: la camera si allontana dalla carica sola del capitolo 01
 * all'inquadratura della coppia, nel vuoto prima di questo blocco.
 */
const pair = { x1: -0.1, x2: 0.1 };

export const chapter02Markup = `
  <section class="chapter" id="cap-02" data-chapter="02" data-chapter-name="${M.ch02.name}" aria-labelledby="c02-title">
    <div class="chapter-col">
      <div class="block" data-block data-scene='${JSON.stringify({ q1: 2, q2: 2, q2Visible: 1, ...pair, forces: 1, reach: 1, camYaw: 6, camPitch: 14, frameRef: 0.2, pairMax: 0.45 })}' data-scene-mobile='{"dim":0.35}'>
        ${chapterLabel('02', M.ch02.name)}
        <h2 id="c02-title" data-title-words>${M.ch02.title}</h2>
        <p class="lead">${M.ch02.lead}</p>
        <p>${M.ch02.p1}</p>
      </div>

      <div class="block" data-block data-scene='{"q2":-2,"camYaw":-8,"camPitch":18}' data-scene-mobile='{"dim":0.35}'>
        <h3>${M.ch02.h3}</h3>
        <p>${M.ch02.p2}</p>
        <p>${M.ch02.p3}</p>
        <p class="aside mono">${M.ch02.aside}</p>
        ${howLink('tar-campo', M.ch02.howWhat)}
      </div>
    </div>
  </section>
`;
