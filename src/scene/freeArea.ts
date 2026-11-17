import type { Rect } from './framing';

const MOBILE = 760;
/** Margine tra la scena e ciò che le sta attorno (px). */
export const FREE_MARGIN = 12;
/** Su mobile il testo parte da qui in giù (frazione dell'altezza): il grafico del cap. 03 è il più alto (44svh). */
const MOBILE_TEXT_TOP = 0.44;

/**
 * Spazio libero in cui inquadrare la scena (px CSS), misurato dalla pagina:
 * - desktop: dal bordo destro della colonna di testo al bordo sinistro del
 *   pannello letture, sotto l'indicatore di capitolo;
 * - mobile: tutta la larghezza, tra la fascia dell'indicatore e l'inizio del testo;
 * - tablet stretto (se tra testo e pannello resta meno del 30%): a destra del
 *   testo, sopra il pannello.
 */
export function measureFreeArea(): Rect {
  const m = FREE_MARGIN;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const indicator = document.querySelector('.chapter-indicator')?.getBoundingClientRect();
  const top = (indicator?.bottom ?? 0) + m;
  if (window.innerWidth < MOBILE) return { left: m, right: vw - m, top, bottom: vh * MOBILE_TEXT_TOP - m };

  // Bordo destro del testo: titolo e colonne dei capitoli (il laboratorio ha
  // una colonna più stretta, ma l'area resta la stessa per tutta la pagina:
  // un frame che cambia tra le sezioni farebbe saltare la camera).
  let textRight = 0;
  for (const el of document.querySelectorAll('.title-copy, .chapter-col')) {
    textRight = Math.max(textRight, el.getBoundingClientRect().right);
  }
  // Nel laboratorio (colonna più stretta) lo spazio libero è più largo.
  const lab = document.querySelector('.lab.is-active .lab-panel')?.getBoundingClientRect();
  if (lab && lab.right < vw * 0.5) textRight = lab.right;
  const panel = document.querySelector('.readings')?.getBoundingClientRect();
  const left = textRight + m;
  let right = (panel?.left ?? vw) - m;
  let bottom = vh - m;
  if (right - left < 0.3 * vw && panel) {
    right = vw - m;
    bottom = panel.top - m;
  }
  return { left, right, top, bottom };
}
