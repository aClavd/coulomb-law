import { chapterLabel, giantWord } from './common';

/**
 * Capitolo 01 · La carica. Una sola carica al centro della scena.
 * Ogni blocco è un keyframe della scena (data-scene, valori in µC e gradi).
 * reach: fin dove si è propagato il campo (0 = attorno alla carica, 1 = tutto).
 */
export const chapter01Markup = `
  <section class="chapter" id="cap-01" data-chapter="01" data-chapter-name="La carica" aria-labelledby="c01-title">
    ${giantWord('Coulomb')}
    <div class="chapter-col">
      <div class="block" data-block data-scene='{"q1":1,"reach":1,"camYaw":0,"camPitch":12}' data-scene-mobile='{"dim":0.35}'>
        ${chapterLabel('01', 'La carica')}
        <h2 id="c01-title">Una carica riempie lo spazio</h2>
        <p class="lead">Una carica elettrica ferma cambia lo spazio attorno a sé: in ogni punto c'è un campo elettrico <i>E</i>.</p>
        <p>Guarda il campo allargarsi fino a occupare tutta la scena. Le particelle scorrono lungo le sue linee, nel suo verso. Qui la carica vale +1 µC.</p>
      </div>

      <div class="block" data-block data-scene='{"q1":4,"camYaw":16}' data-scene-mobile='{"dim":0.35}'>
        <h3>Più carica, più linee</h3>
        <p>Le linee che escono da una carica sono proporzionali al suo valore. Da +1 µC a +4 µC diventano circa quattro volte tante: a parità di distanza il campo è quattro volte più intenso.</p>
        <p class="aside mono">E = k · q / r²  —  q × 4 → E × 4</p>
      </div>

      <div class="block" data-block data-scene='{"q1":-2,"camYaw":30,"camPitch":16}' data-scene-mobile='{"dim":0.35}'>
        <h3>Il segno decide il verso</h3>
        <p>Il campo esce dalle cariche <strong class="pos">positive</strong> ed entra in quelle <strong class="neg">negative</strong>. Scorrendo la carica passa per lo zero e il flusso si inverte: ora le particelle cadono verso il centro.</p>
        <p>Da sola, però, una carica non sente nessuna forza: nel pannello q₂, r e F sono vuoti. Serve una seconda carica.</p>
      </div>
    </div>
  </section>
`;
