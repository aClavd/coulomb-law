import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger);

/**
 * Condizioni per gsap.matchMedia(): ogni sezione registra le sue animazioni
 * solo nel ramo `motion`. Se l'utente attiva "riduci movimento" (anche a
 * pagina aperta) GSAP annulla tutto automaticamente e il contenuto resta
 * visibile e statico, perché gli stati iniziali nascosti li imposta solo JS.
 */
export const MEDIA = {
  motion: '(prefers-reduced-motion: no-preference)',
  reduce: '(prefers-reduced-motion: reduce)',
} as const;

export type MotionConditions = { motion: boolean; reduce: boolean };

export const mm = gsap.matchMedia();

/** Parametri condivisi delle parti narrative (vedi CLAUDE.md). */
export const STAGGER = 0.08; // s tra un elemento e il successivo (60–100 ms)

/**
 * TEMPORANEO, per confrontare a mano i due scroll: con ?scroll=nativo nell'indirizzo niente Lenis, resta
 * lo scroll del browser (come con riduci movimento, ma con tutte le animazioni). Non compare nella pagina.
 * Da togliere quando l'utente ha deciso (CLAUDE.md, «Prossimi passi»).
 */
const NATIVE_SCROLL = new URLSearchParams(window.location.search).get('scroll') === 'nativo';

/** Smooth scroll con Lenis, sincronizzato con ScrollTrigger. Solo se il movimento è consentito. */
let lenis: Lenis | null = null;
let locked = false;

export function initSmoothScroll(): void {
  mm.add(MEDIA.motion, () => {
    // Dopo un frame più lungo di 100 ms GSAP conta solo 33 ms: le sequenze
    // (per esempio i titoli parola per parola) non si comprimono dopo un blocco
    // del thread; con frame normali nulla cambia per Lenis.
    gsap.ticker.lagSmoothing(100, 33);
    if (NATIVE_SCROLL) return;
    lenis = new Lenis({ autoRaf: false });
    if (locked) lenis.stop();
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis?.raf(time * 1000);
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      lenis?.destroy();
      lenis = null;
    };
  });
}

/** Blocca/sblocca lo scroll della pagina (intro aperta), con o senza Lenis. */
export function lockScroll(lock: boolean): void {
  locked = lock;
  document.documentElement.classList.toggle('is-locked', lock);
  if (lock) lenis?.stop();
  else lenis?.start();
}

/** In cima alla pagina, subito (con o senza Lenis). */
export function scrollToTop(): void {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo({ top: 0, behavior: 'instant' });
}

/** A una posizione di scroll, subito (ritorno allo stesso punto dopo il cambio di lingua). */
export function jumpTo(y: number): void {
  if (lenis) {
    lenis.resize();
    lenis.scrollTo(y, { immediate: true, force: true });
  } else window.scrollTo({ top: y, behavior: 'instant' });
}

/**
 * Salto immediato a un elemento (rimandi «→ come funziona»): come "Torna
 * all'inizio", niente corsa animata attraverso i capitoli. 80 px di respiro
 * sopra (indicatore di capitolo).
 */
export function scrollToElement(el: HTMLElement, offset = -80): void {
  if (lenis) {
    // La pagina può essersi appena allungata (una voce <details> aperta): Lenis rimisura prima del salto.
    lenis.resize();
    lenis.scrollTo(el, { immediate: true, force: true, offset });
  }
  else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset, behavior: 'instant' });
}

export { gsap, ScrollTrigger };
