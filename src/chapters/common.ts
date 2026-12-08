import { gsap, mm, MEDIA, ScrollTrigger, STAGGER } from '../motion/motion';
import { M, fmt } from '../i18n';

/** Etichetta di capitolo: "01 ──── LA CARICA". */
export const chapterLabel = (n: string, name: string) => `
  <p class="chapter-label" data-label>${n ? `<span class="cl-num">${n}</span><span class="rule" data-rule></span>` : ''}<span class="cl-name">${name}</span></p>`;

/**
 * Rimando «→ come funziona» alla fine di un capitolo: apre la voce della
 * Taratura dello strumento (taratura.ts) e ci porta (salto immediato, focus sul paragrafo: con tastiera e
 * lettore di schermo si continua a leggere da lì). Senza JavaScript è un
 * normale link all'ancora.
 */
export const howLink = (target: string, what: string, text = M.common.how, name = fmt(M.common.howName, { what })) =>
  `<p class="how"><a class="how-link mono" href="#${target}" data-how aria-label="${fmt(M.common.howAria, { name })}"><span aria-hidden="true">→ </span>${text}</a></p>`;

/** Titoli dei capitoli: comparsa parola per parola (DESIGN.md §6, regola 2; A20). */
const TITLE_WORD = { y: 10, blur: 6, duration: 0.7, stagger: 0.075 } as const;

/**
 * Divide il titolo in parole (<span class="title-word">), lasciando gli spazi
 * come testo: il titolo resta una frase sola per i lettori di schermo.
 * Si fa una volta, fuori da matchMedia, così il DOM è lo stesso con o senza
 * riduci movimento.
 */
function splitTitleWords(h: HTMLElement): HTMLElement[] {
  if (h.dataset.titleSplit) return [...h.querySelectorAll<HTMLElement>('.title-word')];
  const words = (h.textContent ?? '').trim().split(/\s+/);
  h.textContent = '';
  words.forEach((w, i) => {
    if (i) h.append(' ');
    const span = document.createElement('span');
    span.className = 'title-word';
    span.textContent = w;
    h.append(span);
  });
  h.dataset.titleSplit = '1';
  return [...h.querySelectorAll<HTMLElement>('.title-word')];
}

/**
 * Reveal dei capitoli (A9, A10, A20). Il parallax ora è della polvere di fondo
 * (scene.ts, dustOffset in state.ts).
 * Solo nel ramo `motion`: con movimento ridotto il contenuto è già visibile e fermo.
 */
export function initChapterMotion(root: HTMLElement): void {
  const titles = [...root.querySelectorAll<HTMLElement>('[data-title-words]')].map((h) => ({ h, words: splitTitleWords(h) }));
  mm.add(MEDIA.motion, () => {
    // A20: ogni parola da sfocata a nitida con una piccola salita, una dopo
    // l'altra; ease-out (veloce all'inizio, poi lento), niente rimbalzi né
    // ingrandimenti. Con riduci movimento questo ramo non gira: titoli subito visibili.
    for (const { h, words } of titles) {
      gsap.set(words, { opacity: 0, y: TITLE_WORD.y, filter: `blur(${TITLE_WORD.blur}px)` });
      ScrollTrigger.create({
        trigger: h,
        start: 'top 85%',
        once: true,
        onEnter: () =>
          gsap.to(words, {
            opacity: 1,
            y: 0,
            filter: 'blur(0px)',
            duration: TITLE_WORD.duration,
            ease: 'power3.out',
            stagger: TITLE_WORD.stagger,
            clearProps: 'filter',
          }),
      });
    }

    root.querySelectorAll<HTMLElement>('[data-label]').forEach((label) => {
      // Epilogo: etichetta senza numero né filetto, solo il nome.
      const rule = label.querySelector('[data-rule]');
      const texts = label.querySelectorAll('span:not([data-rule])');
      if (rule) gsap.set(rule, { scaleX: 0, transformOrigin: '0 50%' });
      gsap.set(texts, { opacity: 0 });
      ScrollTrigger.create({
        trigger: label,
        start: 'top 85%',
        once: true,
        onEnter: () => {
          if (rule) gsap.to(rule, { scaleX: 1, duration: 0.6, ease: 'power2.out' });
          gsap.to(texts, { opacity: 1, duration: 0.4, ease: 'power2.out', delay: rule ? 0.45 : 0, stagger: STAGGER });
        },
      });
    });

    root.querySelectorAll<HTMLElement>('[data-block]').forEach((block) => {
      // Il titolo ha la sua comparsa parola per parola (A20).
      const items = [...block.children].filter((c) => !c.hasAttribute('data-label') && !c.hasAttribute('data-title-words'));
      gsap.set(items, { opacity: 0, y: 20 });
      ScrollTrigger.create({
        trigger: block,
        start: 'top 80%',
        once: true,
        onEnter: () => gsap.to(items, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: STAGGER }),
      });
    });

  });
}
