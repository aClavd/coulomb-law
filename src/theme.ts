/**
 * Unica fonte di verità per i colori: scena, 2D, 3D e hand tracking leggono da qui.
 * I valori sono duplicati come custom properties CSS in style.css (:root).
 * Solo due colori veri: caldo = carica positiva, freddo = carica negativa (vedi DESIGN.md).
 */
export const COLORS = {
  positive: '#ff6b4a', // caldo: carica positiva
  negative: '#4a9eff', // freddo: carica negativa
  neutral: '#8a93a6', // carica nulla
  bg: '#050913',
  bgRaised: '#0a0f1c',
  line: '#1c2333',
  text: '#e9edf5',
  muted: '#8a93a6',
  particle: '#c8d0e0',
} as const;

export const chargeColor = (q: number): string =>
  q > 0 ? COLORS.positive : q < 0 ? COLORS.negative : COLORS.neutral;
