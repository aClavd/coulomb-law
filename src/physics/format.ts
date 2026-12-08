import { messagesFor, type Lang } from '../i18n/messages';

const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻',
};

export const toSuperscript = (n: number): string =>
  String(n).split('').map((ch) => SUPERSCRIPT[ch] ?? ch).join('');

/** Spazio che non va a capo (U+00A0). */
export const NBSP = ' ';

/**
 * Separatore decimale e delle migliaia per lingua: italiano 8,99 e 19.404,
 * inglese 8.99 e 19,404. Ogni formato prende la lingua come primo argomento
 * (obbligatorio: il typecheck trova ogni chiamata).
 */
const DECIMAL: Record<Lang, string> = { it: ',', en: '.' };
const GROUP: Record<Lang, string> = { it: '.', en: ',' };
const nd = (lang: Lang) => messagesFor(lang).common.nd;
const dec = (lang: Lang, s: string) => s.replace('.', DECIMAL[lang]);

/**
 * Notazione scientifica leggibile.
 *   formatSci('it', 0.8988, 'N')   → "8,99 × 10⁻¹ N"    formatSci('en', 0.8988, 'N') → "8.99 × 10⁻¹ N"
 *   formatSci('it', 2.5, 'N')      → "2,50 N"        (esponente 0 omesso)
 *   formatSci('it', 0, 'N')        → "0 N"
 * `digits` = cifre significative. Tra cifra, ×, 10 e unità gli spazi non vanno
 * a capo (NBSP): un numero non si spezza mai su due righe, in tutto il sito.
 */
export function formatSci(lang: Lang, value: number, unit = '', digits = 3): string {
  const suffix = unit ? `${NBSP}${unit}` : '';
  if (Number.isNaN(value)) return nd(lang);
  if (!Number.isFinite(value)) return `${value < 0 ? '−' : ''}∞${suffix}`;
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
  const m = dec(lang, mantissa.toFixed(digits - 1));
  const power = exp === 0 ? '' : `${NBSP}×${NBSP}10${toSuperscript(exp)}`;
  return `${sign}${m}${power}${suffix}`;
}

/** Numero a virgola fissa, con segno esplicito opzionale. */
export function formatFixed(lang: Lang, value: number, decimals = 1, explicitSign = false): string {
  const t = Math.abs(value).toFixed(decimals);
  const s = dec(lang, t);
  if (value < 0 && Number(t) !== 0) return `−${s}`;
  if (explicitSign && value > 0) return `+${s}`;
  return s;
}

/** Intero con il separatore delle migliaia (19.404 / 19,404; toLocaleString('it-IT') non lo mette sotto 10.000). */
export function formatInt(lang: Lang, n: number): string {
  if (!Number.isFinite(n)) return nd(lang);
  const s = String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, GROUP[lang]);
  return n < 0 && Math.round(n) !== 0 ? `−${s}` : s;
}

/**
 * Valore approssimato a una cifra significativa, per i testi ("circa 2%",
 * "0,3%"). Con `floor` arrotonda per difetto, per le frasi "oltre il …"
 * (33,5 → "30": è vero che è oltre il 30).
 *   formatApprox('it', 2.14) → "2" · formatApprox('it', 0.268) → "0,3" · formatApprox('it', 33.5, true) → "30"
 */
export function formatApprox(lang: Lang, value: number, floor = false): string {
  if (value === 0) return '0';
  if (Number.isNaN(value)) return nd(lang);
  if (!Number.isFinite(value)) return `${value < 0 ? '−' : ''}∞`;
  const exp = Math.floor(Math.log10(Math.abs(value)));
  const unit = 10 ** exp;
  const v = (floor ? Math.floor : Math.round)(value / unit) * unit;
  // L'arrotondamento può salire di un ordine (0,0951 → 0,1): i decimali dal valore arrotondato.
  const decimals = Math.max(0, -Math.floor(Math.log10(Math.abs(v)) + 1e-9));
  return dec(lang, v.toFixed(decimals));
}
