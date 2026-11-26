import { pairMaxForSingle } from '../scene/framing';
import { chapterLabel, howLink } from './common';
import { E_CHARGE, MICRO, formatSci } from '../physics';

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
  <section class="chapter" id="cap-01" data-chapter="01" data-chapter-name="La carica" aria-labelledby="c01-title">
    <div class="chapter-col">
      <div class="block" data-block ${scene(1, { reach: 1, camYaw: 0, camPitch: 12 })}>
        ${chapterLabel('01', 'La carica')}
        <h2 id="c01-title" data-title-words>Una carica riempie lo spazio</h2>
        <p class="lead">Quella che vedi è una sferetta di metallo carica, sospesa nel vuoto: +1 µC, cioè circa ${formatSci(MICRO / E_CHARGE)} cariche elementari. Con piccole sfere cariche appese a una bilancia di torsione, nel 1785, Charles-Augustin de Coulomb pubblicò la prima misura precisa di questa forza.</p>
        <p>La sferetta è un conduttore: la carica sta tutta sulla superficie, e ogni punto acceso ne mostra un po'. Attorno, in ogni punto dello spazio, c'è un campo elettrico <i>E</i>. Le particelle che scorrono lungo le linee sono una visualizzazione del campo: nel campo, in realtà, non si muove niente.</p>
      </div>

      <div class="block" data-block ${scene(4, { camYaw: 16 })}>
        <h3>Più carica, più linee</h3>
        <p>La sferetta resta la stessa, ma da +1 µC a +4 µC la superficie si riempie: i punti accesi diventano quattro volte tanti. E anche le linee che escono diventano circa quattro volte tante: a parità di distanza il campo è quattro volte più intenso.</p>
        <p class="aside mono">E = k · q / r²  —  q × 4 → E × 4</p>
      </div>

      <div class="block" data-block ${scene(-2, { camYaw: 30, camPitch: 16 })}>
        <h3>Il segno decide il verso</h3>
        <p>Il campo esce dalle cariche <strong class="pos">positive</strong> ed entra in quelle <strong class="neg">negative</strong>. Scorrendo la carica passa per lo zero (la sferetta resta lì, scarica) e torna negativa: il flusso disegnato si inverte e ora va verso il centro.</p>
        <p>Da sola, però, una carica non sente nessuna forza: nel pannello q₂, r e F sono vuoti. Serve una seconda carica.</p>
        ${howLink('tar-sferette', 'le sferette')}
      </div>
    </div>
  </section>
`;
