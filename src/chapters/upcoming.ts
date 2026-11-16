import { chapterLabel } from './common';

/** Segnaposto dei capitoli successivi (Fasi C–D). */
export const upcomingMarkup = `
  <section class="chapter chapter--upcoming" data-chapter="04" data-chapter-name="Il laboratorio" aria-labelledby="c04-title">
    <div class="chapter-col">
      <div class="block" data-block data-scene='{"x1":-0.1,"x2":0.1,"camYaw":0,"camPitch":12,"camDist":10,"dim":0.4}'>
        ${chapterLabel('04', 'Il laboratorio')}
        <h2 id="c04-title">Ora prova tu</h2>
        <p class="mono upcoming-note">In costruzione · Fase C</p>
      </div>
    </div>
  </section>
`;
