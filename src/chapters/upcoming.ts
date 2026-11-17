import { chapterLabel } from './common';

/** Segnaposto dei capitoli successivi (Fasi D–E). */
export const upcomingMarkup = `
  <section class="chapter chapter--upcoming" data-chapter="05" data-chapter-name="Le tue mani" aria-labelledby="c05-title">
    <div class="chapter-col">
      <div class="block" data-block data-scene='{"frameRef":0.2,"pairMax":0.45,"x1":-0.1,"x2":0.1,"camYaw":0,"camPitch":12,"dim":0.4}'>
        ${chapterLabel('05', 'Le tue mani')}
        <h2 id="c05-title">Le tue mani</h2>
        <p class="mono upcoming-note">In costruzione · Fase D</p>
      </div>
    </div>
  </section>
`;
