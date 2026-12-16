/**
 * Lingua della pagina (italiano di partenza, inglese) e selettore «IT · EN».
 *
 * La lingua si decide una volta, prima di costruire la pagina: ?lang=en (o
 * ?lang=it) la impone per quella visita, altrimenti vale la scelta ricordata
 * (localStorage), altrimenti l'italiano. Tutto il markup e i messaggi leggono
 * `M`, i testi della lingua scelta.
 *
 * Cambiare lingua ricarica la pagina e torna allo stesso punto: prima del
 * ricaricamento si salvano (sessionStorage) la sezione al 55% dello schermo
 * (dove la legge l'indicatore di capitolo), quanto ci si era dentro, le voci
 * <details> aperte e da dove si è cambiata lingua; dopo, l'intro non si
 * ripete (se si era già entrati: intro.ts lo ricorda per la sessione), le voci si riaprono, si salta alla stessa
 * frazione della stessa sezione e il focus torna sul selettore. Ricaricare è
 * più robusto che riscrivere la pagina aperta: markup, valori calcolati,
 * trigger dello scroll, laboratorio e capitolo 05 nascono una volta sola,
 * nello stesso modo della prima visita, e nessun testo può restare indietro.
 * Si perdono solo lo stato del laboratorio e la webcam accesa (che comunque
 * si spegne uscendo dal capitolo).
 */
import { messagesFor, isLang, type Lang } from './messages';

export { fmt, type Lang } from './messages';

const STORE_KEY = 'coulomb-lang';
const RETURN_KEY = 'coulomb-lang-return';

function detectLang(): Lang {
  if (typeof window === 'undefined') return 'it';
  const q = new URLSearchParams(window.location.search).get('lang');
  if (isLang(q)) return q;
  try {
    const s = window.localStorage.getItem(STORE_KEY);
    if (isLang(s)) return s;
  } catch {
    /* storage non disponibile (privacy del browser): italiano */
  }
  return 'it';
}

/** Lingua della pagina, decisa prima di costruire il markup. */
export const LANG: Lang = detectLang();
/** Testi della lingua della pagina (italiano dove l'inglese manca). */
export const M = messagesFor(LANG);

/** <html lang>, <title> e meta description nella lingua della pagina. */
export function applyLang(): void {
  document.documentElement.lang = LANG;
  document.title = M.meta.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', M.meta.description);
}

/**
 * Selettore «IT · EN»: due pulsanti con aria-pressed, ciascuno letto nella sua
 * lingua («IT Italiano», «EN English»). `where` dice da dove si cambia lingua,
 * per rimettere il focus lì dopo il ricaricamento.
 */
export const langSwitchMarkup = (where: 'intro' | 'bar') => {
  const btn = (l: Lang, code: string, name: string) =>
    `<button type="button" class="lang-btn" data-lang="${l}" data-lang-where="${where}" lang="${l}" aria-pressed="${l === LANG}">${code}<span class="sr-only"> ${name}</span></button>`;
  return `<div class="lang-switch mono lang-${where}" role="group" aria-label="${M.lang.group}">${btn('it', 'IT', M.lang.nameIt)}<span class="lang-sep" aria-hidden="true">·</span>${btn('en', 'EN', M.lang.nameEn)}</div>`;
};

interface ReturnPoint {
  /** id della sezione al 55% dello schermo, e frazione della sua altezza in quel punto. */
  id: string | null;
  frac: number;
  /** id delle voci <details> aperte. */
  open: string[];
  where: 'intro' | 'bar';
}

/** Sezioni dei capitoli (le stesse dell'indicatore). */
const sections = () => [...document.querySelectorAll<HTMLElement>('[data-chapter]')];
const READ_AT = 0.55;

function returnPoint(where: 'intro' | 'bar'): ReturnPoint {
  const y = window.innerHeight * READ_AT;
  const s = sections().find((el) => {
    const r = el.getBoundingClientRect();
    return r.top <= y && r.bottom > y;
  });
  const r = s?.getBoundingClientRect();
  return {
    id: s?.id || null,
    frac: s && r && r.height > 0 ? (y - r.top) / r.height : 0,
    open: [...document.querySelectorAll<HTMLDetailsElement>('details[id]')].filter((d) => d.open).map((d) => d.id),
    where,
  };
}

/** Sceglie la lingua: la ricorda, aggiorna ?lang= se c'era, ricarica tornando allo stesso punto. */
function switchTo(lang: Lang, where: 'intro' | 'bar'): void {
  if (lang === LANG) return;
  try {
    window.localStorage.setItem(STORE_KEY, lang);
  } catch {
    /* non si ricorda: vale per questa visita grazie a ?lang= */
  }
  const url = new URL(window.location.href);
  // Senza storage la scelta passa nell'indirizzo; con ?lang= già presente lo si aggiorna.
  let stored = false;
  try {
    stored = window.localStorage.getItem(STORE_KEY) === lang;
  } catch {
    stored = false;
  }
  if (url.searchParams.has('lang') || !stored) {
    url.searchParams.set('lang', lang);
    history.replaceState(history.state, '', url);
  }
  try {
    sessionStorage.setItem(RETURN_KEY, JSON.stringify(returnPoint(where)));
    history.scrollRestoration = 'manual';
  } catch {
    /* si ricarica dove il browser rimette lo scroll */
  }
  window.location.reload();
}

/** Clic sui pulsanti di lingua (intro e fascia in alto). */
export function initLangSwitch(): void {
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest<HTMLButtonElement>('button[data-lang]');
    if (!b) return;
    const l = b.dataset.lang;
    if (isLang(l)) switchTo(l, b.dataset.langWhere === 'intro' ? 'intro' : 'bar');
  });
}

/** Punto salvato prima di cambiare lingua (letto una volta sola). */
function takeReturnPoint(): ReturnPoint | null {
  try {
    const raw = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    return raw ? (JSON.parse(raw) as ReturnPoint) : null;
  } catch {
    return null;
  }
}
const pending = typeof window === 'undefined' ? null : takeReturnPoint();
/** C'è un punto a cui tornare dopo un cambio di lingua (l'anteprima allora non salta al capitolo 02). */
export const hasReturnPoint = !!pending;
// Il punto lo rimette restoreReturnPoint: il browser non deve rimettere la sua posizione dopo.
if (pending) history.scrollRestoration = 'manual';

/**
 * Dopo il ricaricamento: riapre le voci, salta alla stessa frazione della
 * stessa sezione e rimette il focus sul selettore. `jump(y)` è il salto
 * immediato del sito (con o senza Lenis), `refresh` rimisura i trigger.
 */
export function restoreReturnPoint(jump: (y: number) => void, refresh: () => void): void {
  const p = pending;
  if (!p) return;
  history.scrollRestoration = 'auto';
  if (p.where === 'bar') {
    for (const id of p.open) {
      const d = document.getElementById(id);
      if (d instanceof HTMLDetailsElement) d.open = true;
    }
    refresh();
    const s = p.id ? document.getElementById(p.id) : null;
    if (s) {
      const r = s.getBoundingClientRect();
      jump(Math.max(0, r.top + window.scrollY + p.frac * r.height - window.innerHeight * READ_AT));
    }
  }
  document.querySelector<HTMLButtonElement>(`.lang-${p.where} button[data-lang="${LANG}"]`)?.focus({ preventScroll: true });
}
