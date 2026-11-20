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

/** Smooth scroll con Lenis, sincronizzato con ScrollTrigger. Solo se il movimento è consentito. */
let lenis: Lenis | null = null;
let locked = false;

export function initSmoothScroll(): void {
  mm.add(MEDIA.motion, () => {
    lenis = new Lenis({ autoRaf: false });
    if (locked) lenis.stop();
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis?.raf(time * 1000);
    gsap.ticker.add(tick);
    // Dopo un frame più lungo di 100 ms GSAP conta solo 33 ms: le sequenze
    // (per esempio i titoli parola per parola) non si comprimono dopo un blocco
    // del thread; con frame normali nulla cambia per Lenis.
    gsap.ticker.lagSmoothing(100, 33);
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

/** Reveal "a cascata" quando gli elementi entrano nel viewport. */
export function staggerReveal(targets: Element[] | NodeListOf<Element>, opts: { y?: number; start?: string } = {}): void {
  const items = [...targets];
  if (!items.length) return;
  mm.add(MEDIA.motion, () => {
    gsap.set(items, { opacity: 0, y: opts.y ?? 24 });
    ScrollTrigger.batch(items, {
      start: opts.start ?? 'top 85%',
      once: true,
      onEnter: (batch) =>
        gsap.to(batch, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: STAGGER, overwrite: true }),
    });
  });
}

/** Barra di avanzamento in alto: scaleX legato allo scroll della pagina. */
export function initProgressBar(bar: HTMLElement): void {
  gsap.set(bar, { scaleX: 0, transformOrigin: '0 50%' });
  gsap.to(bar, {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: { trigger: document.documentElement, start: 'top top', end: 'bottom bottom', scrub: true },
  });
}

export { gsap, ScrollTrigger };
