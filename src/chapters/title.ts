import { gsap, mm, MEDIA, STAGGER } from '../motion/motion';

/**
 * "COULOMB" contornata dietro la scena, sopra la sferetta (posizionata da main.ts).
 * Fuori dalla sezione del titolo perché quella crea un livello sopra il canvas.
 */
export const titleGiantMarkup = `<div class="title-giant" aria-hidden="true"><p class="title-giant-word">Coulomb</p></div>`;

/** Prima schermata dopo l'intro: titolo in basso a sinistra, scena a destra. */
export const titleMarkup = `
  <section class="title-screen" data-chapter="00" data-chapter-name="Osservatorio" aria-labelledby="site-title">
    <div class="title-copy">
      <p class="title-kicker mono" data-title-line>Un osservatorio per la legge di Coulomb</p>
      <h1 id="site-title" tabindex="-1" data-title-line>Coulomb <em>LAW</em></h1>
      <p class="title-sub" data-title-line>La forza tra due cariche elettriche, osservata e misurata. Le letture del pannello sono sempre quelle vere.</p>
      <p class="scroll-cue mono" data-title-line>Scorri</p>
    </div>
  </section>
`;

/** A8: righe del titolo in stagger quando si entra (dall'intro o subito). */
export function revealTitle(root: HTMLElement): void {
  const lines = root.querySelectorAll<HTMLElement>('[data-title-line]');
  mm.add(MEDIA.motion, () => {
    gsap.fromTo(lines, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: STAGGER, delay: 0.35 });
  });
}
