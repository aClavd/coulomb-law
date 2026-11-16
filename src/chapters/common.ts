import { gsap, mm, MEDIA, PARALLAX_MAX, ScrollTrigger, STAGGER } from '../motion/motion';

/** Etichetta di capitolo: "01 ──── LA CARICA". */
export const chapterLabel = (n: string, name: string) => `
  <p class="chapter-label" data-label><span class="cl-num">${n}</span><span class="rule" data-rule></span><span class="cl-name">${name}</span></p>`;

/** Parola gigante solo contornata, dietro la scena (decorativa). */
export const giantWord = (text: string, math = false, parallax = true) =>
  `<div class="giant" aria-hidden="true"><p class="giant-word${math ? ' is-math' : ''}"${parallax ? ' data-giant' : ''} style="--chars: ${[...text.replace(/\s/g, '')].length}">${text}</p></div>`;

/**
 * Reveal dei capitoli (A9, A10) e parallax delle parole giganti (A11).
 * Solo nel ramo `motion`: con movimento ridotto il contenuto è già visibile e fermo.
 */
export function initChapterMotion(root: HTMLElement): void {
  mm.add(MEDIA.motion, () => {
    root.querySelectorAll<HTMLElement>('[data-label]').forEach((label) => {
      const rule = label.querySelector('[data-rule]');
      const texts = label.querySelectorAll('span:not([data-rule])');
      gsap.set(rule, { scaleX: 0, transformOrigin: '0 50%' });
      gsap.set(texts, { opacity: 0 });
      ScrollTrigger.create({
        trigger: label,
        start: 'top 85%',
        once: true,
        onEnter: () => {
          gsap.to(rule, { scaleX: 1, duration: 0.6, ease: 'power2.out' });
          gsap.to(texts, { opacity: 1, duration: 0.4, ease: 'power2.out', delay: 0.45, stagger: STAGGER });
        },
      });
    });

    root.querySelectorAll<HTMLElement>('[data-block]').forEach((block) => {
      const items = [...block.children].filter((c) => !c.hasAttribute('data-label'));
      gsap.set(items, { opacity: 0, y: 20 });
      ScrollTrigger.create({
        trigger: block,
        start: 'top 80%',
        once: true,
        onEnter: () => gsap.to(items, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: STAGGER }),
      });
    });

    // Parole giganti: scorrono con la pagina ma sfasate da +60 a −60 px,
    // quindi sembrano più lente del testo; la scena dietro resta ferma.
    root.querySelectorAll<HTMLElement>('[data-giant]').forEach((word) => {
      gsap.fromTo(
        word,
        { y: PARALLAX_MAX },
        {
          y: -PARALLAX_MAX,
          ease: 'none',
          scrollTrigger: { trigger: word, start: 'top bottom', end: 'bottom top', scrub: true },
        },
      );
    });
  });
}
