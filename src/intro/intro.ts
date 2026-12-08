import { gsap, lockScroll, MEDIA, mm } from '../motion/motion';
import { M, langSwitchMarkup } from '../i18n';

const PHRASES = [M.intro.phrase1, M.intro.phrase2, M.intro.phrase3];

const SEEN_KEY = 'coulomb-intro-seen';

/** Durate dell'intro (DESIGN.md, A1–A7), in secondi. */
const T = { in: 0.7, hold: 2.0, out: 0.5, enter: 0.6, exit: 0.9, gather: 1.6 };

const introMarkup = `
  <div class="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
    <h2 id="intro-title" class="sr-only">${M.intro.dialogTitle}</h2>
    ${langSwitchMarkup('intro')}
    <button type="button" class="intro-skip" data-intro="skip">${M.intro.skip}</button>
    <div class="intro-center">
      <ol class="intro-phrases">
        ${PHRASES.map((p) => `<li class="intro-phrase">${p}</li>`).join('')}
      </ol>
      <div class="intro-bar" aria-hidden="true"><span class="intro-bar-fill"></span></div>
      <button type="button" class="btn-bracket intro-enter" data-intro="enter">
        <span class="br" aria-hidden="true"></span>${M.intro.enter}
      </button>
    </div>
  </div>
`;

function seen(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}
function markSeen(): void {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* storage non disponibile: l'intro ricomparirà, pazienza */
  }
}

interface IntroOptions {
  /** Contenuto della pagina da rendere inerte mentre l'intro è aperta. */
  main: HTMLElement;
  /** Raccolta delle particelle nella carica (0..1). */
  setGather: (v: number) => void;
  /** Chiamata quando si entra nella pagina (per il reveal del titolo). */
  onEnter: () => void;
}

const reduced = () => window.matchMedia(MEDIA.reduce).matches;

/** Fa convergere le particelle nella carica (A7), o subito con movimento ridotto. */
function gather(setGather: (v: number) => void): void {
  if (reduced()) return setGather(1);
  const g = { v: 0 };
  gsap.to(g, { v: 1, duration: T.gather, ease: 'expo.out', onUpdate: () => setGather(g.v) });
}

export function initIntro({ main, setGather, onEnter }: IntroOptions): void {
  if (seen()) {
    gather(setGather);
    onEnter();
    return;
  }

  document.body.insertAdjacentHTML('beforeend', introMarkup);
  const root = document.querySelector<HTMLElement>('.intro')!;
  const phrases = [...root.querySelectorAll<HTMLElement>('.intro-phrase')];
  const fill = root.querySelector<HTMLElement>('.intro-bar-fill')!;
  const enterBtn = root.querySelector<HTMLButtonElement>('[data-intro="enter"]')!;
  const skipBtn = root.querySelector<HTMLButtonElement>('[data-intro="skip"]')!;
  const langBtns = [...root.querySelectorAll<HTMLButtonElement>('button[data-lang]')];

  // La pagina sotto resta nascosta e inerte finché l'intro è aperta: si vede solo la scena.
  main.inert = true;
  main.style.visibility = 'hidden';
  lockScroll(true);
  setGather(0);
  let done = false;

  mm.add(MEDIA.motion, () => {
    root.classList.add('is-sequenced');
    gsap.set(phrases, { opacity: 0, y: 8 });
    gsap.set(fill, { scaleX: 0, transformOrigin: '0 50%' });
    gsap.set(enterBtn, { opacity: 0, visibility: 'hidden' });

    const tl = gsap.timeline({ delay: 0.4 });
    const per = T.in + T.hold + T.out;
    tl.to(fill, { scaleX: 1, duration: per * phrases.length, ease: 'none' }, 0);
    phrases.forEach((p, i) => {
      const at = i * per;
      tl.to(p, { opacity: 1, y: 0, duration: T.in, ease: 'power2.out' }, at);
      // L'ultima frase resta sullo schermo insieme al pulsante.
      if (i < phrases.length - 1) tl.to(p, { opacity: 0, y: -8, duration: T.out, ease: 'power2.in' }, at + T.in + T.hold);
    });
    tl.to(enterBtn, { autoAlpha: 1, duration: T.enter, ease: 'power3.out' }, `-=${T.out - 0.2}`);
    // Sposta il focus sul pulsante solo se l'utente non l'ha già messo altrove.
    tl.call(() => {
      if (!done && (document.activeElement === root || !root.contains(document.activeElement))) enterBtn.focus();
    });
    return () => tl.kill();
  });

  // Con movimento ridotto tutto è già visibile: il pulsante prende subito il focus.
  root.tabIndex = -1;
  if (reduced()) enterBtn.focus();
  else root.focus();

  const enter = () => {
    if (done) return;
    done = true;
    markSeen();
    document.removeEventListener('keydown', onKey);
    main.inert = false;
    main.style.visibility = '';
    lockScroll(false);
    gather(setGather);
    onEnter();
    const finish = () => {
      root.remove();
      main.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    };
    if (reduced()) finish();
    else gsap.to(root, { opacity: 0, duration: T.exit, ease: 'power2.inOut', onComplete: finish });
  };

  const onKey = (e: KeyboardEvent) => {
    // Dialogo modale: il Tab gira tra i pulsanti visibili dell'intro (la pagina sotto è inerte):
    // lingua, Salta intro, Entra.
    if (e.key === 'Tab') {
      const items = [...langBtns, skipBtn, enterBtn].filter((b) => getComputedStyle(b).visibility !== 'hidden');
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      e.preventDefault();
      items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus();
      return;
    }
    // Invio entra nella pagina, tranne sui pulsanti che fanno altro (Salta intro, lingua).
    if (e.key === 'Enter' && document.activeElement !== skipBtn && !langBtns.includes(document.activeElement as HTMLButtonElement)) {
      e.preventDefault();
      enter();
    }
  };
  enterBtn.addEventListener('click', enter);
  skipBtn.addEventListener('click', enter);
  document.addEventListener('keydown', onKey);
}
