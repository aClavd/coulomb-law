const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻',
};

export const toSuperscript = (n: number): string =>
  String(n).split('').map((ch) => SUPERSCRIPT[ch] ?? ch).join('');

/**
 * Notazione scientifica leggibile in formato italiano.
 *   formatSci(0.8988, 'N')   → "8,99 × 10⁻¹ N"
 *   formatSci(2.5, 'N')      → "2,50 N"        (esponente 0 omesso)
 *   formatSci(0, 'N')        → "0 N"
 * `digits` = cifre significative.
 */
export function formatSci(value: number, unit = '', digits = 3): string {
  const suffix = unit ? ` ${unit}` : '';
  if (!Number.isFinite(value)) return `—${suffix}`;
  if (value === 0) return `0${suffix}`;

  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  let exp = Math.floor(Math.log10(abs));
  let mantissa = abs / 10 ** exp;
  // L'arrotondamento può portare la mantissa a 10 (es. 9,996 → 10,0).
  if (Number(mantissa.toFixed(digits - 1)) >= 10) {
    mantissa /= 10;
    exp += 1;
  }
  const m = mantissa.toFixed(digits - 1).replace('.', ',');
  const power = exp === 0 ? '' : ` × 10${toSuperscript(exp)}`;
  return `${sign}${m}${power}${suffix}`;
}

/** Numero a virgola fissa in formato italiano, con segno esplicito opzionale. */
export function formatFixed(value: number, decimals = 1, explicitSign = false): string {
  const s = Math.abs(value).toFixed(decimals).replace('.', ',');
  if (value < 0 && Number(s.replace(',', '.')) !== 0) return `−${s}`;
  if (explicitSign && value > 0) return `+${s}`;
  return s;
}
