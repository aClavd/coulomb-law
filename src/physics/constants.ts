/** Costante di Coulomb k = 1 / (4πε₀), in N·m²/C². */
export const K = 8.9875e9;

/** Carica elementare (C), esatta dal 2019 (CODATA 2018). */
export const E_CHARGE = 1.602176634e-19;

/**
 * Distanza minima (m) usata nei calcoli per evitare la singolarità r → 0.
 * Le cariche puntiformi sono un'idealizzazione: sotto 1 cm smettiamo di
 * far crescere la forza, così i numeri restano finiti.
 */
export const R_MIN = 0.01;

/** Conversioni tra unità SI e unità mostrate nell'interfaccia. */
export const MICRO = 1e-6;
export const CENTI = 1e-2;

export const fromMicroCoulomb = (uC: number): number => uC * MICRO;
export const toMicroCoulomb = (C: number): number => C / MICRO;
export const fromCm = (cm: number): number => cm * CENTI;
export const toCm = (m: number): number => m / CENTI;
