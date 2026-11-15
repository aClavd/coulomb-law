import { chapterLabel, giantWord } from './common';

/**
 * Capitolo 01 · La carica. Una sola carica al centro della scena.
 * Ogni blocco è un keyframe della scena (data-scene, valori in µC e gradi).
 */
export const chapter01Markup = `
  <section class="chapter" id="cap-01" data-chapter="01" data-chapter-name="La carica" aria-labelledby="c01-title">
    ${giantWord('Coulomb')}
    <div class="chapter-col">
      <div class="block" data-block data-scene='{"q1":1,"camYaw":0,"camPitch":12}' data-scene-mobile='{"dim":0.35}'>
        ${chapterLabel('01', 'La carica')}
        <h2 id="c01-title">Una carica riempie lo spazio</h2>
        <p class="lead">Una carica elettrica ferma cambia lo spazio attorno a sé: in ogni punto c'è un campo elettrico <i>E</i>.</p>
        <p>Le particelle che vedi scorrono lungo le linee del campo, nel suo verso. Qui la carica vale +1 µC, un milionesimo di coulomb.</p>
      </div>

      <div class="block" data-block data-scene='{"q1":4,"camYaw":14}' data-scene-mobile='{"dim":0.35}'>
        <h3>Più carica, più linee</h3>
        <p>Il numero di linee che escono da una carica è proporzionale al suo valore. Da +1 µC a +4 µC le linee diventano circa quattro volte tante: a parità di distanza il campo è quattro volte più intenso.</p>
        <p class="aside mono">E = k · q / r²  —  q × 4 → E × 4</p>
      </div>

      <div class="block" data-block data-scene='{"q1":-2,"camYaw":26,"camPitch":18}' data-scene-mobile='{"dim":0.35}'>
        <h3>Il segno decide il verso</h3>
        <p>Per convenzione il campo esce dalle cariche <strong class="pos">positive</strong> ed entra in quelle <strong class="neg">negative</strong>. Scorrendo la carica passa per lo zero, le linee spariscono e ricompaiono rivolte verso l'interno: il flusso si è invertito.</p>
      </div>

      <div class="block" data-block data-scene='{"q1":2,"camYaw":34,"camPitch":10}' data-scene-mobile='{"dim":0.35}'>
        <h3>Da sola, nessuna forza</h3>
        <p>Il campo c'è, ma una carica non può spingere sé stessa. Guarda il pannello: q₂, r e F sono vuoti. Per misurare una forza serve una seconda carica.</p>
      </div>
    </div>
  </section>
`;
