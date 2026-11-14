/**
 * Unica fonte di verità per i colori: 2D, 3D e hand tracking leggono da qui.
 * I valori sono duplicati come custom properties CSS in style.css (:root).
 */
export const COLORS = {
  positive: '#ff6b4a', // caldo: carica positiva
  negative: '#4a9eff', // freddo: carica negativa
  neutral: '#8a93a6', // carica nulla
  bg: '#0a0c14',
  text: '#eef1f8',
  muted: '#98a1b5',
} as const;

export const chargeColor = (q: number): string =>
  q > 0 ? COLORS.positive : q < 0 ? COLORS.negative : COLORS.neutral;
