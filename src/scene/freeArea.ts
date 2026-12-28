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
/** Laboratorio da solo (`?anteprima=laboratorio`): la scena sta sopra la fascia di letture e comandi. */
const labOnly = () => document.documentElement.classList.contains('is-lab-only');

/** Bordo destro del testo (px): titolo e colonne dei capitoli, o il pannello del laboratorio attivo. */
function textRightEdge(vw: number): number {
  let textRight = 0;
  for (const el of document.querySelectorAll('.title-copy, .chapter-col')) {
    textRight = Math.max(textRight, el.getBoundingClientRect().right);
  }
  const lab = document.querySelector('.lab.is-active .lab-panel')?.getBoundingClientRect();
  if (lab && lab.right < vw * 0.5) textRight = lab.right;
  return textRight;
}

/**
 * Zona del testo (px CSS): dietro di essa le particelle si attenuano.
 * Desktop: la colonna a sinistra, per tutta l'altezza. Mobile: la metà bassa,
 * dove il testo sta quando si legge.
 */
export function measureTextArea(): Rect {
  const far = 1e5;
  // Laboratorio da solo: nessun testo dietro cui attenuare le particelle.
  if (labOnly()) return { left: -far, right: -far, top: -far, bottom: -far };
  if (window.innerWidth < MOBILE) return { left: -far, right: far, top: window.innerHeight * MOBILE_TEXT_TOP, bottom: far };
  return { left: -far, right: textRightEdge(document.documentElement.clientWidth), top: -far, bottom: far };
}

export function measureFreeArea(): Rect {
  const m = FREE_MARGIN;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const indicator = document.querySelector('.chapter-indicator')?.getBoundingClientRect();
  const top = (indicator?.bottom ?? 0) + m;
  if (labOnly()) {
    // Tutta la larghezza, sopra la fascia in basso (letture, slider, pulsanti).
    const dock = document.querySelector('.lab-panel')?.getBoundingClientRect();
    return { left: m, right: vw - m, top: m, bottom: (dock?.top ?? vh) - m };
  }
  if (window.innerWidth < MOBILE) return { left: m, right: vw - m, top, bottom: vh * MOBILE_TEXT_TOP - m };

  // Bordo destro del testo (nel laboratorio, con la colonna più stretta, lo spazio libero è più largo).
  const textRight = textRightEdge(vw);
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
