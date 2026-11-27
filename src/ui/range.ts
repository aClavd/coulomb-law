import { formatFixed } from '../physics';

/**
 * Slider di q₁, q₂ e r (laboratorio e capitolo 05). A schermo l'etichetta è
 * corta (q₁, r); ai lettori di schermo arrivano il nome completo e il valore
 * con l'unità scritta per esteso (aria-valuetext), non il numero grezzo.
 */
export type RangeKey = 'q1' | 'q2' | 'r';

const SPOKEN: Record<RangeKey, { name: string; unit: string; short: string }> = {
  q1: { name: 'carica 1, in microcoulomb', unit: 'microcoulomb', short: 'µC' },
  q2: { name: 'carica 2, in microcoulomb', unit: 'microcoulomb', short: 'µC' },
  r: { name: 'distanza, in centimetri', unit: 'centimetri', short: 'cm' },
};

export const rangeMarkup = (attr: string, key: RangeKey, label: string, min: number, max: number, step: number) => `
  <label class="lab-range">
    <span class="lab-range-name">${label}<span class="sr-only"> · ${SPOKEN[key].name}</span></span>
    <input type="range" min="${min}" max="${max}" step="${step}" data-${attr}="${key}" />
    <output data-${attr}="${key}-out" aria-hidden="true"></output>
  </label>`;

/** Scrive il valore mostrato (µC o cm) accanto allo slider e quello parlato. */
export function showRange(input: HTMLInputElement, output: HTMLElement, key: RangeKey, value: number): void {
  const { unit, short } = SPOKEN[key];
  // Una carica divisa a metà al contatto può avere il centesimo (0,55 µC): allora due decimali.
  const text = formatFixed(value, key !== 'r' && Math.abs(value * 10 - Math.round(value * 10)) > 1e-6 ? 2 : 1, key !== 'r');
  output.textContent = `${text} ${short}`;
  input.setAttribute('aria-valuetext', `${text.replace('−', 'meno ').replace('+', 'più ')} ${unit}`);
  if (key !== 'r') output.className = value > 0 ? 'pos' : value < 0 ? 'neg' : '';
}
