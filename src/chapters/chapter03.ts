import { coulombScalar, formatSci, fromMicroCoulomb, K } from '../physics';
import { LOOK } from '../scene/look';
import { gsap, mm, MEDIA } from '../motion/motion';
import { chapterLabel, howLink } from './common';
import { lawGraphMarkup } from './lawGraph';

/**
 * Capitolo 03 · La legge. Coppia +2 / +2 µC: prima a 30 cm, poi r si dimezza
 * due volte (15 e 7,5 cm) mentre il grafico F(r) resta fermo (sticky) e un
 * punto segue la distanza mostrata dalla scena.
 *
 * Frecce in scala lineare (arrowLinear = 1): la parte fuori dalla carica è
 * proporzionale a F (×1, ×4, ×16) e un segno fantasma resta alla lunghezza
 * di 30 cm. Stesso segno, così le frecce puntano verso l'esterno e hanno
 * spazio per crescere. frameRef 0,355 m: il riferimento dell'inquadratura
 * contiene già le frecce a 7,5 cm, quindi la camera non zooma nel capitolo
 * e la crescita delle frecce si vede davvero.
 *
 * I tre marcatori dentro .law-scrub sono punti: il plateau di un punto a
 * quota T va da T − 70svh a T − 30svh di scroll (vedi plateauKeyframes).
 * Con W = inizio della sezione: 30 cm fermo da W a W+40 (il grafico si è
 * appena fermato), 30 → 15 tra W+40 e W+75, 15 fermo fino a W+115,
 * 15 → 7,5 tra W+115 e W+150, poi 7,5 fermo fino all'uscita (span).
 */
const at = (cm: number) => ({ x1: -cm / 200, x2: cm / 200 });
/**
 * Onda nei passaggi del grafico (30 → 15 → 7,5 cm): le cariche si spostano a
 * tempo fisso nel vuoto tra i testi e il campo cambia alla velocità c′.
 * Il primo blocco ha waveC = 0: lì cambiano anche le cariche (da +2/−2), niente onda.
 */
const WAVE_C = LOOK.wave.ch03.c;
const F30 = Math.abs(coulombScalar(fromMicroCoulomb(2), fromMicroCoulomb(2), 0.3));
const kSci = formatSci(K, '', 3).trim();

export const chapter03Markup = `
  <section class="chapter" id="cap-03" data-chapter="03" data-chapter-name="La legge" aria-labelledby="c03-title">
    <div class="chapter-col">
      <div class="block" data-block data-scene='${JSON.stringify({ q1: 2, q2: 2, ...at(30), forces: 1, arrowLinear: 1, frameRef: 0.355, camYaw: 0, camPitch: 12, waveC: 0 })}' data-scene-mobile='{"dim":0.35}'>
        ${chapterLabel('03', 'La legge')}
        <h2 id="c03-title" data-title-words>Una riga per la forza</h2>
        <div class="formula" role="math" aria-label="F uguale k per il valore assoluto di q1 per q2, diviso r al quadrato">
          <span data-term>F</span><span class="f-op">=</span><span class="f-frac"><span class="f-num"><span data-term>k</span><span class="f-dot">·</span><span data-term>|q<sub>1</sub> q<sub>2</sub>|</span></span><span class="f-den" data-term>r²</span></span>
        </div>
        <dl class="terms mono">
          <div><dt>k</dt><dd>${kSci} N·m²/C², la costante di Coulomb</dd></div>
          <div><dt>|q₁ q₂|</dt><dd>il prodotto delle cariche, in C²: raddoppi una carica, raddoppia F</dd></div>
          <div><dt>r²</dt><dd>il quadrato della distanza, in m²</dd></div>
        </dl>
        <p>Due cariche da +2 µC a 30 cm: la forza vale ${formatSci(F30, 'N')}. Qui le frecce sono in scala lineare: la parte fuori dalla carica è proporzionale alla forza, e il trattino chiaro ne segna la lunghezza a 30 cm. Ora avviciniamo le cariche.</p>
      </div>

      <div class="law-scrub">
        <div class="law-marker" style="top: 70svh" data-scene='${JSON.stringify({ ...at(30), waveC: WAVE_C })}' data-scene-mobile='{"dim":0.35}'></div>
        <div class="law-marker" style="top: 145svh" data-scene='${JSON.stringify({ ...at(15), waveC: WAVE_C })}' data-scene-mobile='{"dim":0.35}'></div>
        <div class="law-marker" style="top: 220svh" data-scene-span=".law-scrub" data-scene-pinned=".law-sticky-inner" data-scene='${JSON.stringify({ ...at(7.5), camYaw: 10, waveC: WAVE_C })}' data-scene-mobile='{"dim":0.35}'></div>
        <div class="law-sticky">
          <div class="law-sticky-inner" data-block>
            <h3>Metà distanza, quattro volte la forza</h3>
            <p>Da 30 a 15 cm la forza non raddoppia: diventa <strong>quattro</strong> volte più grande, perché r compare al quadrato. Dimezza ancora, a 7,5 cm, e si moltiplica di nuovo per quattro: sedici volte in tutto. Le frecce, rispetto al trattino chiaro, fanno lo stesso.</p>
            ${lawGraphMarkup}
            ${howLink('tar-onda', "l'onda")}
          </div>
        </div>
      </div>
    </div>
  </section>
`;

/** I termini della formula si accendono uno alla volta mentre si scorre (solo narrativa). */
export function initChapter03(root: HTMLElement): void {
  const terms = root.querySelectorAll<HTMLElement>('#cap-03 [data-term]');
  const formula = root.querySelector<HTMLElement>('#cap-03 .formula');
  if (!formula || !terms.length) return;
  mm.add(MEDIA.motion, () => {
    gsap.fromTo(
      terms,
      { opacity: 0.18 },
      {
        opacity: 1,
        ease: 'none',
        stagger: 0.5,
        scrollTrigger: { trigger: formula, start: 'top 80%', end: 'top 35%', scrub: true },
      },
    );
  });
}
