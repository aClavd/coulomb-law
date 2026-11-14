import { K, R_MIN } from './constants';
import { type Vec3, vec, sub, scale, neg, length } from './vec';

/** Carica puntiforme: q in coulomb, posizione in metri. */
export interface Charge {
  readonly q: number;
  readonly pos: Vec3;
}

export interface CoulombResult {
  /** Forza sulla carica A (N). */
  readonly onA: Vec3;
  /** Forza sulla carica B (N): sempre esattamente −onA (terza legge di Newton). */
  readonly onB: Vec3;
  /** Modulo della forza (N), uguale sulle due cariche. */
  readonly magnitude: number;
  /** Distanza reale tra le cariche (m). */
  readonly r: number;
  /** Distanza usata nel calcolo: max(r, rMin). */
  readonly rEffective: number;
  /** true se le cariche si respingono, false se si attraggono o se una è nulla. */
  readonly repulsive: boolean;
}

/**
 * Componente "con segno" della forza: k·q1·q2 / r².
 * Positiva = repulsione, negativa = attrazione.
 */
export function coulombScalar(q1: number, q2: number, r: number, rMin = R_MIN): number {
  const rEff = Math.max(Math.abs(r), rMin);
  return (K * q1 * q2) / (rEff * rEff);
}

/**
 * Forze di Coulomb tra due cariche puntiformi.
 *
 * F_A = k·qA·qB / r² · r̂, con r̂ versore che va da B verso A.
 * Se qA·qB > 0 la forza su A punta lontano da B (repulsione), altrimenti verso B.
 */
export function coulombForces(a: Charge, b: Charge, rMin = R_MIN): CoulombResult {
  const d = sub(a.pos, b.pos);
  const r = length(d);
  const rEffective = Math.max(r, rMin);
  // Se le posizioni coincidono la direzione non è definita: scegliamo l'asse x
  // in modo deterministico (il modulo resta comunque finito grazie a rMin).
  const unit = r > 0 ? scale(d, 1 / r) : vec(1, 0, 0);
  const signed = coulombScalar(a.q, b.q, r, rMin);
  const onA = scale(unit, signed);
  return {
    onA,
    onB: neg(onA),
    magnitude: Math.abs(signed),
    r,
    rEffective,
    repulsive: signed > 0,
  };
}
