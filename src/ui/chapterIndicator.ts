import { gsap, ScrollTrigger } from '../motion/motion';

/** Indicatore fisso in alto a sinistra: "01 / 05 — LA CARICA". */
export const chapterIndicatorMarkup = `
  <p class="chapter-indicator" aria-hidden="true">
    <span class="ci-num" data-ci="num">00</span><span class="ci-total">/ 05</span>
    <span class="rule"></span>
    <span class="ci-name" data-ci="name">Osservatorio</span>
  </p>
`;

export function initChapterIndicator(root: HTMLElement): void {
  const num = root.querySelector<HTMLElement>('[data-ci="num"]')!;
  const name = root.querySelector<HTMLElement>('[data-ci="name"]')!;
  let current = '';

  const show = (n: string, label: string) => {
    // Numero e nome: epilogo e Taratura hanno lo stesso numero ("—").
    if (`${n} ${label}` === current) return;
    current = `${n} ${label}`;
    const swap = () => {
      num.textContent = n;
      name.textContent = label;
    };
    // A15: crossfade 300 ms. Con movimento ridotto il cambio è istantaneo (CSS).
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return swap();
    gsap.to([num, name], {
      opacity: 0, duration: 0.15, ease: 'power1.in', overwrite: true,
      onComplete: () => {
        swap();
        gsap.to([num, name], { opacity: 1, duration: 0.15, ease: 'power1.out' });
      },
    });
  };

  document.querySelectorAll<HTMLElement>('[data-chapter]').forEach((section) => {
    const n = section.dataset.chapter!;
    const label = section.dataset.chapterName ?? '';
    ScrollTrigger.create({
      trigger: section,
      start: 'top 55%',
      end: 'bottom 55%',
      onToggle: (self) => self.isActive && show(n, label),
    });
  });
}
