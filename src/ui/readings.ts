import { formatFixed, formatSci, toCm } from '../physics';
import { forcesOf } from '../scene/framing';
import type { SceneState } from '../scene/state';
import { LANG, M, fmt, type Lang } from '../i18n';
import { messagesFor } from '../i18n/messages';

/** Valore assente: vuoto a schermo, «nessun valore» per i lettori di schermo. */
const EMPTY = `<span class="sr-only">${M.readings.empty}</span>`;

/**
 * Pannello letture fisso: q₁, q₂, r, F dello stato mostrato in quell'istante.
 * I valori sono quelli veri, calcolati con il modulo di fisica, e cambiano
 * subito (uno strumento non anima i numeri).
 */
export const readingsMarkup = `
  <aside class="readings" aria-label="${M.readings.aria}">
    <p class="readings-head"><span>${M.readings.head}</span><span data-r="mode">${M.readings.modeLive}</span></p>
    <dl>
      <div class="readings-row"><dt>q₁ <span>${M.readings.q1}</span></dt><dd data-r="q1">${EMPTY}</dd></div>
      <div class="readings-row"><dt>q₂ <span>${M.readings.q2}</span></dt><dd data-r="q2">${EMPTY}</dd></div>
      <div class="readings-row"><dt>r <span>${M.readings.r}</span></dt><dd data-r="r">${EMPTY}</dd></div>
      <div class="readings-row"><dt>F <span>${M.readings.F}</span></dt><dd data-r="F">${EMPTY}</dd></div>
    </dl>
    <p class="readings-note" data-r="note"></p>
  </aside>
`;

const signClass = (uC: number) => (Math.abs(uC) < 0.005 ? '' : uC > 0 ? 'pos' : 'neg');
const microC = (uC: number) => `${formatFixed(LANG, uC, 2, true)} µC`;

/**
 * Nota sotto le letture. Con l'onda (capitolo 03, laboratorio) le forze
 * vengono dal campo con il ritardo: finché il fronte è in viaggio F₁ e F₂ non
 * sono uguali e opposte (oltre lo 0,1%), e la nota lo dice.
 */
export function noteFor(lang: Lang, f1: number, f2: number, repulsive: boolean): string {
  const R = messagesFor(lang).readings;
  const F = Math.max(Math.abs(f1), Math.abs(f2));
  if (F === 0) return R.noteNone;
  if (Math.abs(f1 + f2) > 1e-3 * F)
    return fmt(R.noteTransit, { f1: formatSci(lang, Math.abs(f1), 'N'), f2: formatSci(lang, Math.abs(f2), 'N') });
  return repulsive ? R.noteRepulsion : R.noteAttraction;
}

export function initReadings(root: HTMLElement): (s: SceneState) => void {
  const el = (k: string) => root.querySelector<HTMLElement>(`[data-r="${k}"]`)!;
  const out = { q1: el('q1'), q2: el('q2'), r: el('r'), F: el('F'), note: el('note') };
  const set = (node: HTMLElement, text: string, cls: string | null = '') => {
    if (node.textContent !== text) node.textContent = text;
    if (cls !== null && node.className !== cls) node.className = cls;
  };

  const empty = (node: HTMLElement) => {
    if (node.innerHTML !== EMPTY) node.innerHTML = EMPTY;
    if (node.className) node.className = '';
  };

  return (s) => {
    set(out.q1, microC(s.q1), signClass(s.q1));
    if (s.q2Visible < 0.5) {
      for (const node of [out.q2, out.r, out.F]) empty(node);
      set(out.note, M.readings.noteSingle, null);
      return;
    }
    // Forze dell'istante: dal campo con il ritardo se la scena le ha scritte, altrimenti Coulomb.
    const [f1, f2] = forcesOf(s);
    const F = Math.max(Math.abs(f1), Math.abs(f2));
    const repulsive = s.q1 * s.q2 > 0;
    set(out.q2, microC(s.q2), signClass(s.q2));
    set(out.r, `${formatFixed(LANG, toCm(Math.abs(s.x2 - s.x1)), 1)} cm`);
    set(out.F, formatSci(LANG, F, 'N'));
    set(out.note, noteFor(LANG, f1, f2, repulsive), null);
  };
}
