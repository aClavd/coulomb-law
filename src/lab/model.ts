import { fromMicroCoulomb, stepVerlet, vec, type Body } from '../physics';

/**
 * Modello del laboratorio (capitolo 04). Modulo puro: niente DOM né Three.js.
 * Le due cariche stanno sull'asse x (le linee 3D sono corrette solo così) e
 * restano ordinate: x1 < x2 (sull'asse non possono scavalcarsi).
 */
export interface LabState {
  /** Cariche in µC. */
  q1: number;
  q2: number;
  /** Posizioni sull'asse x, in metri. */
  x1: number;
  x2: number;
  /** Velocità in m/s (solo in moto libero). */
  v1: number;
  v2: number;
}

export const LAB = {
  /** Limite delle cariche (µC). */
  qMax: 5,
  /** Metà della regione utile sull'asse (m): le cariche rimbalzano qui. */
  xMax: 0.25,
  /** Distanza minima tra i centri (m): sotto, le sfere disegnate si toccano. */
  rMin: 0.04,
  rMaxSlider: 0.5,
  /** Massa di ogni carica in moto libero (kg). */
  mass: 0.01,
  /** Il moto reale è troppo veloce: lo mostriamo rallentato. */
  slowdown: 50,
  /** Passo d'integrazione massimo (s di tempo simulato). */
  maxSubstep: 5e-5,
  /** Coefficiente di restituzione sulle pareti. */
  restitution: 0.85,
} as const;

/** Pareti: tratto dell'asse (m) in cui possono stare i centri delle cariche. */
export interface Walls {
  min: number;
  max: number;
}
export const DEFAULT_WALLS: Walls = { min: -LAB.xMax, max: LAB.xMax };

export const LAB_DEFAULT: LabState = { q1: 2, q2: -2, x1: -0.08, x2: 0.08, v1: 0, v2: 0 };

export const distanceOf = (s: Pick<LabState, 'x1' | 'x2'>): number => s.x2 - s.x1;

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export const clampCharge = (uC: number): number => clamp(Math.round(uC * 10) / 10, -LAB.qMax, LAB.qMax);

/**
 * Sposta la carica `which` in `x` (m) rispettando le pareti e la distanza
 * minima dall'altra carica, che resta ferma. Se la carica è già oltre una
 * parete (pareti appena ristrette) può tornare indietro ma non allontanarsi.
 */
export function moveCharge(s: LabState, which: 1 | 2, x: number, walls: Walls = DEFAULT_WALLS): LabState {
  if (which === 1) return { ...s, x1: clamp(x, Math.min(walls.min, s.x1), s.x2 - LAB.rMin), v1: 0 };
  return { ...s, x2: clamp(x, s.x1 + LAB.rMin, Math.max(walls.max, s.x2)), v2: 0 };
}

/** Imposta la distanza r (m) lasciando fermo il punto medio, entro le pareti. */
export function setDistance(s: LabState, r: number): LabState {
  const half = clamp(r, LAB.rMin, Math.min(LAB.rMaxSlider, 2 * LAB.xMax)) / 2;
  const mid = clamp((s.x1 + s.x2) / 2, -LAB.xMax + half, LAB.xMax - half);
  return { ...s, x1: mid - half, x2: mid + half, v1: 0, v2: 0 };
}

export type FreeEvent = 'contact' | null;

/**
 * Moto libero per `dtReal` secondi di tempo mostrato (rallentato di
 * LAB.slowdown). `hold` tiene ferma una carica (quella trascinata).
 * Se due cariche di segno opposto arrivano a contatto il moto si ferma:
 * il modello a cariche puntiformi lì smette di valere.
 */
export function stepFree(
  s: LabState,
  dtReal: number,
  hold: 0 | 1 | 2 = 0,
  walls: Walls = DEFAULT_WALLS,
): { state: LabState; event: FreeEvent } {
  const simDt = Math.min(dtReal, 1 / 30) / LAB.slowdown;
  const n = Math.max(1, Math.ceil(simDt / LAB.maxSubstep));
  const h = simDt / n;
  let bodies: Body[] = [
    { q: fromMicroCoulomb(s.q1), pos: vec(s.x1, 0), m: LAB.mass, vel: vec(s.v1, 0) },
    { q: fromMicroCoulomb(s.q2), pos: vec(s.x2, 0), m: LAB.mass, vel: vec(s.v2, 0) },
  ];
  for (let k = 0; k < n; k++) {
    bodies = stepVerlet(bodies, h).map((b, i) => {
      if (hold === i + 1) return { ...bodies[i]!, vel: vec(0, 0) };
      let x = b.pos.x;
      let v = b.vel.x;
      if (x < walls.min) {
        x = walls.min;
        v = Math.abs(v) * LAB.restitution;
      }
      if (x > walls.max) {
        x = walls.max;
        v = -Math.abs(v) * LAB.restitution;
      }
      return { ...b, pos: vec(x, 0), vel: vec(v, 0) };
    });
    const [a, b] = bodies as [Body, Body];
    if (b.pos.x - a.pos.x <= LAB.rMin) {
      if (a.q * b.q < 0) {
        const mid = (a.pos.x + b.pos.x) / 2;
        return { state: { ...s, x1: mid - LAB.rMin / 2, x2: mid + LAB.rMin / 2, v1: 0, v2: 0 }, event: 'contact' };
      }
      // Stesso segno: a questa distanza si respingono fortissimo; urto elastico per sicurezza.
      const mid = (a.pos.x + b.pos.x) / 2;
      bodies = [
        { ...a, pos: vec(mid - LAB.rMin / 2, 0), vel: vec(Math.min(a.vel.x, b.vel.x), 0) },
        { ...b, pos: vec(mid + LAB.rMin / 2, 0), vel: vec(Math.max(a.vel.x, b.vel.x), 0) },
      ];
    }
  }
  const [a, b] = bodies as [Body, Body];
  return { state: { ...s, x1: a.pos.x, x2: b.pos.x, v1: a.vel.x, v2: b.vel.x }, event: null };
}
