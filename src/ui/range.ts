import { formatFixed } from '../physics';
import { LANG, M, fmt } from '../i18n';

/**
 * Slider di q₁, q₂ e r (laboratorio e capitolo 05). A schermo l'etichetta è
 * corta (q₁, r); ai lettori di schermo arrivano il nome completo e il valore
 * con l'unità scritta per esteso (aria-valuetext), non il numero grezzo.
 */
export type RangeKey = 'q1' | 'q2' | 'r';

const SPOKEN: Record<RangeKey, { name: string; unit: string; short: string }> = {
  q1: { name: M.range.q1, unit: M.range.unitMicro, short: 'µC' },
  q2: { name: M.range.q2, unit: M.range.unitMicro, short: 'µC' },
  r: { name: M.range.r, unit: M.range.unitCm, short: 'cm' },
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
  const decimals = key !== 'r' && Math.abs(value * 10 - Math.round(value * 10)) > 1e-6 ? 2 : 1;
  const text = formatFixed(LANG, value, decimals, key !== 'r');
  output.textContent = `${text} ${short}`;
  // Letto: «più 2,0 microcoulomb», «meno 2,0 microcoulomb», «16,0 centimetri».
  const abs = text.replace(/^[−+]/, '');
  const spoken = text.startsWith('+') ? M.range.valuePos : text.startsWith('−') ? M.range.valueNeg : M.range.value;
  input.setAttribute('aria-valuetext', fmt(spoken, { value: abs, unit }));
  if (key !== 'r') output.className = value > 0 ? 'pos' : value < 0 ? 'neg' : '';
}
