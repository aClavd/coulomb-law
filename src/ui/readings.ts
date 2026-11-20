import { formatFixed, formatSci, toCm } from '../physics';
import { forcesOf } from '../scene/framing';
import type { SceneState } from '../scene/state';

/**
 * Pannello letture fisso: q₁, q₂, r, F dello stato mostrato in quell'istante.
 * I valori sono quelli veri, calcolati con il modulo di fisica, e cambiano
 * subito (uno strumento non anima i numeri).
 */
export const readingsMarkup = `
  <aside class="readings" aria-label="Letture dello strumento">
    <p class="readings-head"><span>Letture</span><span data-r="mode">tempo reale</span></p>
    <dl>
      <div class="readings-row"><dt>q₁ <span>carica 1</span></dt><dd data-r="q1">—</dd></div>
      <div class="readings-row"><dt>q₂ <span>carica 2</span></dt><dd data-r="q2">—</dd></div>
      <div class="readings-row"><dt>r <span>distanza</span></dt><dd data-r="r">—</dd></div>
      <div class="readings-row"><dt>F <span>forza</span></dt><dd data-r="F">—</dd></div>
    </dl>
    <p class="readings-note" data-r="note"></p>
  </aside>
`;

const signClass = (uC: number) => (Math.abs(uC) < 0.005 ? '' : uC > 0 ? 'pos' : 'neg');
const microC = (uC: number) => `${formatFixed(uC, 2, true)} µC`;

export function initReadings(root: HTMLElement): (s: SceneState) => void {
  const el = (k: string) => root.querySelector<HTMLElement>(`[data-r="${k}"]`)!;
  const out = { q1: el('q1'), q2: el('q2'), r: el('r'), F: el('F'), note: el('note') };
  const set = (node: HTMLElement, text: string, cls: string | null = '') => {
    if (node.textContent !== text) node.textContent = text;
    if (cls !== null && node.className !== cls) node.className = cls;
  };

  return (s) => {
    set(out.q1, microC(s.q1), signClass(s.q1));
    if (s.q2Visible < 0.5) {
      set(out.q2, '—');
      set(out.r, '—');
      set(out.F, '—');
      set(out.note, 'Una sola carica: nessuna forza da misurare.', null);
      return;
    }
    // Forze dell'istante: dal campo con il ritardo se la scena le ha scritte, altrimenti Coulomb.
    const [f1, f2] = forcesOf(s);
    const F = Math.max(Math.abs(f1), Math.abs(f2));
    const repulsive = s.q1 * s.q2 > 0;
    set(out.q2, microC(s.q2), signClass(s.q2));
    set(out.r, `${formatFixed(toCm(Math.abs(s.x2 - s.x1)), 1)} cm`);
    set(out.F, formatSci(F, 'N'));
    set(out.note, F === 0 ? 'Nessuna forza.' : repulsive ? 'Repulsione: F₁ = −F₂.' : 'Attrazione: F₁ = −F₂.', null);
  };
}
