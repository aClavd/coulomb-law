import { chapterLabel, howLink } from './common';

/**
 * Capitolo 02 · Due segni. Entra la seconda carica a 20 cm (x = ±10 cm):
 * prima + +, poi + −. Compaiono le due forze, uguali e opposte.
 * frameRef/pairMax: la camera si allontana dalla carica sola del capitolo 01
 * all'inquadratura della coppia, nel vuoto prima di questo blocco.
 */
const pair = { x1: -0.1, x2: 0.1 };

export const chapter02Markup = `
  <section class="chapter" id="cap-02" data-chapter="02" data-chapter-name="Due segni" aria-labelledby="c02-title">
    <div class="chapter-col">
      <div class="block" data-block data-scene='${JSON.stringify({ q1: 2, q2: 2, q2Visible: 1, ...pair, forces: 1, reach: 1, camYaw: 6, camPitch: 14, frameRef: 0.2, pairMax: 0.45 })}' data-scene-mobile='{"dim":0.35}'>
        ${chapterLabel('02', 'Due segni')}
        <h2 id="c02-title" data-title-words>Arriva la seconda carica</h2>
        <p class="lead">Due cariche positive da +2 µC, a 20 cm l'una dall'altra. Le loro linee si piegano e si evitano: a metà strada c'è un punto in cui il campo è nullo.</p>
        <p>Ora c'è qualcosa da misurare. Ogni carica sente una forza che la spinge lontano dall'altra: le due frecce hanno la <strong>stessa lunghezza</strong> e versi opposti. È la terza legge di Newton, F₁ = −F₂, e nel pannello trovi il loro modulo comune.</p>
      </div>

      <div class="block" data-block data-scene='{"q2":-2,"camYaw":-8,"camPitch":18}' data-scene-mobile='{"dim":0.35}'>
        <h3>Segni opposti si attirano</h3>
        <p>Scorrendo, q₂ attraversa lo zero e diventa <strong class="neg">negativa</strong>. Le linee non si evitano più: escono dalla carica positiva ed entrano in quella negativa, collegandole.</p>
        <p>Le forze cambiano verso e ora tirano le cariche l'una verso l'altra. Il modulo invece non cambia: dipende da |q₁ · q₂|, non dai segni.</p>
        <p class="aside mono">q₁q₂ &gt; 0 → repulsione  ·  q₁q₂ &lt; 0 → attrazione</p>
        ${howLink('tar-campo', 'campo e linee')}
      </div>
    </div>
  </section>
`;
