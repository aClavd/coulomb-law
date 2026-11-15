import { chapterLabel } from './common';

/** Segnaposto dei capitoli successivi (Fasi B–D). */
export const upcomingMarkup = `
  <section class="chapter chapter--upcoming" data-chapter="02" data-chapter-name="Due segni" aria-labelledby="c02-title">
    <div class="chapter-col">
      <div class="block" data-block data-scene='{"q1":2,"camYaw":34,"camPitch":10,"dim":0.4}'>
        ${chapterLabel('02', 'Due segni')}
        <h2 id="c02-title">Arriva la seconda carica</h2>
        <p class="mono upcoming-note">In costruzione · Fase B</p>
      </div>
    </div>
  </section>
`;
