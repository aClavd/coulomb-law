/**
 * Sferette conduttrici nel vuoto: la carica sta solo sulla superficie e, in
 * presenza di un'altra carica, si ridistribuisce (induzione).
 *
 * Modello al primo ordine: sfera conduttrice di raggio R con carica q, in un
 * campo esterno quasi uniforme E = k·q′/r² prodotto dall'altra carica a
 * distanza r ≫ R. La densità superficiale è
 *
 *   σ(θ) = σ₀ · (1 + a·cos θ),   σ₀ = q / (4πR²),   a = −3 · (q′/q) · (R/r)²
 *
 * con θ misurato dalla direzione dell'altra carica (θ = 0: il punto della
 * superficie rivolto verso di essa). Ricavata da σ_indotta = 3ε₀·E·cos θ e
 * 4πε₀·k = 1. Segni opposti (q′/q < 0) → a > 0: la carica si accumula verso
 * l'altra; segni uguali → a < 0: si sposta sul lato opposto.
 *
 * La carica totale resta q (cos θ ha media nulla sulla sfera). Le forze tra
 * le sfere restano quelle di Coulomb tra cariche puntiformi: le correzioni
 * sono di ordine (R/r)², piccole per le distanze usate.
 */

/** Raggio delle sferette (m): uguale per tutte, < r_min/2 = 2 cm. */
export const SPHERE_RADIUS = 0.0175;

/**
 * Limite di |a|. Oltre |a| = 1 la densità diventerebbe negativa su un lato
 * (zona di segno opposto): accade solo con cariche molto diverse e vicine,
 * dove il modello al primo ordine non basta più. Il valore resta < 1, quindi
 * la densità è positiva ovunque.
 */
export const INDUCTION_MAX = 0.9;

/**
 * Coefficiente a di σ(θ) ∝ 1 + a·cos θ per la sfera con carica `q` (C),
 * con l'altra carica `qOther` (C) a distanza `r` (m). 0 se q = 0 (nessuna
 * densità di riferimento) o se l'altra carica non c'è.
 */
export function inductionCoefficient(q: number, qOther: number, r: number, radius = SPHERE_RADIUS): number {
  if (q === 0 || qOther === 0 || !(r > 0)) return 0;
  const a = -3 * (qOther / q) * (radius / r) ** 2;
  return Math.max(-INDUCTION_MAX, Math.min(INDUCTION_MAX, a));
}

/** Densità superficiale relativa σ(θ)/σ₀ = 1 + a·cos θ. */
export const surfaceDensity = (a: number, cosTheta: number): number => 1 + a * cosTheta;

/**
 * Stima al primo ordine della forza in più dovuta all'induzione, come
 * frazione della forza di Coulomb tra cariche puntiformi (|ΔF| / |F|).
 *
 * La carica q′ induce sulla sferetta di raggio R un dipolo p = R³·q′/r²
 * (4πε₀·k = 1), e la carica q′ attira quel dipolo con 2k·q′·p/r³ =
 * 2k·q′²·R³/r⁵. Sommando i due dipoli e dividendo per k·|q₁q₂|/r²:
 *
 *   ΔF/F ≈ 2·(R/r)³·(|q₂/q₁| + |q₁/q₂|)
 *
 * Sempre attrattiva: riduce la repulsione e aumenta l'attrazione. Con
 * |q₁| = |q₂| vale 4·(R/r)³. Vicino a r_min il primo ordine non basta più
 * (termini più alti e dipolo–dipolo): lì è solo una stima. Richiede q₁, q₂ ≠ 0.
 */
export function inducedForceFraction(q1: number, q2: number, r: number, radius = SPHERE_RADIUS): number {
  if (q1 === 0 || q2 === 0 || !(r > 0)) return Number.NaN;
  const ratio = Math.abs(q2 / q1);
  return 2 * (radius / r) ** 3 * (ratio + 1 / ratio);
}
