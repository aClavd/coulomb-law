import { pairMaxForSingle } from '../scene/framing';
import { chapterLabel, howLink } from './common';
import { E_CHARGE, MICRO, formatSci } from '../physics';
import { LANG, M, fmt } from '../i18n';

/**
 * Inquadratura della carica sola: frameRef 0 e la sferetta al 24% della
 * larghezza su desktop, al 32% su mobile (dove lo spazio libero è tutta la
 * larghezza). Il raggio è fisso, quindi la camera non zooma tra i blocchi.
 */
const scene = (q1: number, patch: Record<string, number> = {}) =>
  `data-scene='${JSON.stringify({ q1, frameRef: 0, pairMax: pairMaxForSingle(0.24), ...patch })}' ` +
  `data-scene-mobile='${JSON.stringify({ dim: 0.35, pairMax: pairMaxForSingle(0.32) })}'`;

/**
 * Capitolo 01 · La carica. Una sola carica al centro della scena.
 * Ogni blocco è un keyframe della scena (data-scene, valori in µC e gradi).
 * reach: fin dove si è propagato il campo (0 = attorno alla carica, 1 = tutto).
 */
export const chapter01Markup = `
  <section class="chapter" id="cap-01" data-chapter="01" data-chapter-name="${M.ch01.name}" aria-labelledby="c01-title">
    <div class="chapter-col">
      <div class="block" data-block ${scene(1, { reach: 1, camYaw: 0, camPitch: 12 })}>
        ${chapterLabel('01', M.ch01.name)}
        <h2 id="c01-title" data-title-words>${M.ch01.title}</h2>
        <p class="lead">${fmt(M.ch01.lead, { elementary: formatSci(LANG, MICRO / E_CHARGE) })}</p>
        <p>${M.ch01.p1}</p>
      </div>

      <div class="block" data-block ${scene(4, { camYaw: 16 })}>
        <h3>${M.ch01.h3More}</h3>
        <p>${M.ch01.pMore}</p>
        <p class="aside mono">${M.ch01.asideMore}</p>
      </div>

      <div class="block" data-block ${scene(-2, { camYaw: 30, camPitch: 16 })}>
        <h3>${M.ch01.h3Sign}</h3>
        <p>${M.ch01.pSign1}</p>
        <p>${M.ch01.pSign2}</p>
        ${howLink('tar-sferette', M.ch01.howWhat)}
      </div>
    </div>
  </section>
`;
