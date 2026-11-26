/**
 * Quanti punti disegna la scena (budget di CLAUDE.md: ≤ 20.000 su desktop,
 * ≤ 8.000 su mobile, frecce comprese). Modulo puro, usato da scene.ts e dal test.
 * Le scie non aggiungono punti: ogni particella diventa un trattino nello shader.
 */
export const BUDGET = { desktop: 20000, mobile: 8000 } as const;

/** Punti sulla superficie di ogni sferetta. Mobile 1.000 (era 1.100) per stare nel budget contando le frecce. */
export const SHELL_POINTS = { desktop: 3000, mobile: 1000 } as const;
/** Particelle per linea di campo e copie massime di una linea attorno all'asse. */
export const FLOW = {
  desktop: { perLine: 34, copies: 8 },
  mobile: { perLine: 18, copies: 6 },
} as const;
/** Punti della polvere di fondo. */
export const DUST_POINTS = { desktop: 320, mobile: 160 } as const;

/**
 * Frecce delle forze: non sono punti ma uno strato a parte sopra la scena
 * (arrowLayer.ts, un quadrilatero per freccia). Resta di punti solo il segno
 * fantasma (cap. 03).
 */
export const ARROW = { ghost: 14 } as const;
/** Punti dei segni fantasma, per le due cariche. */
export const ARROW_POINTS = 2 * ARROW.ghost;

/** Totale dei punti con `flowCount` particelle di campo. */
export const totalPoints = (profile: 'desktop' | 'mobile', flowCount: number): number =>
  2 * SHELL_POINTS[profile] + flowCount + DUST_POINTS[profile] + ARROW_POINTS;
