/**
 * Scala visiva per le frecce: separa la grandezza fisica dalla lunghezza
 * disegnata. La forza varia di molti ordini di grandezza (1/r²), quindi
 * usiamo una mappa logaritmica limitata a [minLen, maxLen].
 * I numeri mostrati all'utente restano quelli reali: questa funzione
 * serve solo al disegno.
 */
export interface LogScaleOptions {
  /** Valore fisico che corrisponde a minLen (sotto viene limitato). */
  readonly vMin: number;
  /** Valore fisico che corrisponde a maxLen (sopra viene limitato). */
  readonly vMax: number;
  readonly minLen: number;
  readonly maxLen: number;
}

export function logScale(value: number, o: LogScaleOptions): number {
  const v = Math.abs(value);
  if (v === 0) return 0;
  const t = (Math.log10(v) - Math.log10(o.vMin)) / (Math.log10(o.vMax) - Math.log10(o.vMin));
  const clamped = Math.min(1, Math.max(0, t));
  return o.minLen + clamped * (o.maxLen - o.minLen);
}

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
