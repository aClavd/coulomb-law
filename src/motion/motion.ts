import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type Lenis from 'lenis';
import { EMBEDDED } from '../preview';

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
  /**
   * Smooth scroll: solo con mouse o trackpad (come il cursore «carica di prova»).
   * Sui dispositivi touch Lenis lascia lo scroll nativo e girerebbe a vuoto:
   * lì non si scarica nemmeno.
   */
  smooth: '(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)',
} as const;

export type MotionConditions = { motion: boolean; reduce: boolean };

export const mm = gsap.matchMedia();

/** Parametri condivisi delle parti narrative (vedi CLAUDE.md). */
export const STAGGER = 0.08; // s tra un elemento e il successivo (60–100 ms)

/**
 * Smooth scroll con Lenis, sincronizzato con ScrollTrigger. Solo con mouse o
 * trackpad e movimento consentito (MEDIA.smooth): Lenis (con il suo CSS) è un
 * import() dinamico, quindi i telefoni non lo scaricano. Senza Lenis le funzioni
 * qui sotto usano lo scroll del browser, lo stesso percorso di "riduci movimento".
 */
let lenis: Lenis | null = null;
let locked = false;

export function initSmoothScroll(): void {
  // Dopo un frame più lungo di 100 ms GSAP conta solo 33 ms: le sequenze
  // (per esempio i titoli parola per parola) non si comprimono dopo un blocco
  // del thread; con frame normali nulla cambia per Lenis. Vale anche senza Lenis.
  mm.add(MEDIA.motion, () => {
    gsap.ticker.lagSmoothing(100, 33);
  });
  // Anteprime (iframe del portfolio): scroll del browser, che in cima e in fondo passa alla pagina esterna.
  if (EMBEDDED) return;
  mm.add(MEDIA.smooth, () => {
    let active = true;
    let tick: ((time: number) => void) | null = null;
    void Promise.all([import('lenis'), import('lenis/dist/lenis.css')]).then(([{ default: LenisClass }]) => {
      // La condizione può essere cambiata mentre il file arrivava (mouse staccato, riduci movimento).
      if (!active) return;
      const l = new LenisClass({ autoRaf: false });
      lenis = l;
      if (locked) l.stop();
      l.on('scroll', ScrollTrigger.update);
      tick = (time: number) => l.raf(time * 1000);
      gsap.ticker.add(tick);
    });
    return () => {
      active = false;
      if (tick) gsap.ticker.remove(tick);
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
