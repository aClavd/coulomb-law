import { K, contact, fromMicroCoulomb } from '../physics';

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
  /** Metà del banco sull'asse (m): fin qui si trascinano le cariche. Nel moto libero non ci sono pareti. */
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
} as const;

/** Banco: tratto dell'asse (m) in cui si possono trascinare i centri delle cariche. */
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

/** 'contact': le sferette si sono appena toccate e si sono divise la carica. */
export type FreeEvent = 'contact' | null;

/**
 * Forze sulle due cariche (componente x, N) quando la 1 è in x1 e la 2 in x2
 * al tempo t (s di tempo mostrato). Nel laboratorio vengono dal campo con il
 * ritardo (wave.ts); con riduci movimento, o senza onda, da Coulomb istantaneo.
 */
export type ForceFn = (x1: number, x2: number, t: number) => readonly [number, number];

/** Coulomb istantaneo tra le cariche di `s` (µC), nelle posizioni date. */
export const coulombForceFn = (s: Pick<LabState, 'q1' | 'q2'>): ForceFn => {
  const kq = K * fromMicroCoulomb(s.q1) * fromMicroCoulomb(s.q2);
  return (x1, x2) => {
    const d = x1 - x2;
    const f = (kq * Math.sign(d)) / (d * d);
    return [f, -f];
  };
};

/** Tempo mostrato di un sottopasso (s): LAB.maxSubstep di tempo simulato. */
const SHOWN_SUBSTEP = LAB.maxSubstep * LAB.slowdown;

/**
 * Contatto (r = r_min): le sferette, conduttrici e uguali, si dividono la
 * carica a metà e l'urto è anelastico (physics/contact.ts). Una carica guidata
 * (`hold`: trascinata o spostata dallo slider) fa da parete: l'altra si ferma.
 * È un cambio di valore: niente onda, cambio immediato.
 */
export function touch(s: LabState, hold: 0 | 1 | 2 = 0): LabState {
  const c = contact(s.q1, s.q2, LAB.mass, s.v1, LAB.mass, s.v2);
  const q = Math.round(c.q1 * 1e9) / 1e9;
  const v = hold ? 0 : c.v;
  const mid = hold === 1 ? s.x1 + LAB.rMin / 2 : hold === 2 ? s.x2 - LAB.rMin / 2 : (s.x1 + s.x2) / 2;
  return {
    ...s,
    q1: q,
    q2: q,
    x1: mid - LAB.rMin / 2,
    x2: mid + LAB.rMin / 2,
    v1: hold === 1 ? s.v1 : v,
    v2: hold === 2 ? s.v2 : v,
  };
}

/**
 * Moto libero per `dtShown` secondi di tempo mostrato a partire da `t0`.
 * Il moto vero è rallentato di LAB.slowdown: in tempo mostrato
 * a = F / (m · slowdown²), e le velocità sono quelle che si vedono.
 * `hold` tiene ferma una carica (quella guidata da trascinamento o slider):
 * la sua posizione resta quella di `s` per tutto il passo.
 * Velocity Verlet con le forze di `forces`, che possono dipendere dal tempo
 * (campo con il ritardo). Niente pareti: due cariche che si respingono volano
 * via. A r = r_min le sferette si toccano (touch) e il passo finisce lì: dal
 * frame dopo agiscono le forze delle cariche nuove.
 */
export function stepFree(s: LabState, dtShown: number, forces: ForceFn, t0 = 0, hold: 0 | 1 | 2 = 0): { state: LabState; event: FreeEvent } {
  const total = Math.min(dtShown, 1 / 30);
  const n = Math.max(1, Math.ceil(total / SHOWN_SUBSTEP));
  const h = total / n;
  const inv = 1 / (LAB.mass * LAB.slowdown * LAB.slowdown);
  let { x1, x2, v1, v2 } = s;
  if (hold === 1) v1 = 0;
  if (hold === 2) v2 = 0;
  let [f1, f2] = forces(x1, x2, t0);
  for (let k = 0; k < n; k++) {
    const t = t0 + (k + 1) * h;
    if (hold !== 1) x1 += v1 * h + 0.5 * f1 * inv * h * h;
    if (hold !== 2) x2 += v2 * h + 0.5 * f2 * inv * h * h;
    if (x2 - x1 <= LAB.rMin) return { state: touch({ ...s, x1, x2, v1, v2 }, hold), event: 'contact' };
    const [g1, g2] = forces(x1, x2, t);
    if (hold !== 1) v1 += 0.5 * (f1 + g1) * inv * h;
    if (hold !== 2) v2 += 0.5 * (f2 + g2) * inv * h;
    f1 = g1;
    f2 = g2;
  }
  return { state: { ...s, x1, x2, v1: hold === 1 ? s.v1 : v1, v2: hold === 2 ? s.v2 : v2 }, event: null };
}

/**
 * Trascinamento con l'onda: la carica insegue il puntatore (`goal`, m) con
 * velocità al massimo `vMax` e accelerazione al massimo `aMax`, così la
 * velocità resta continua (con un salto, l'accelerazione sarebbe un impulso e
 * l'onda sparirebbe). Frena in tempo per fermarsi sul punto.
 */
export function chase(x: number, v: number, goal: number, dt: number, vMax: number, aMax: number): { x: number; v: number } {
  const d = goal - x;
  const brake = Math.sqrt(2 * aMax * Math.abs(d));
  const want = clamp(d * CHASE_GAIN, -Math.min(vMax, brake), Math.min(vMax, brake));
  const nv = v + clamp(want - v, -aMax * dt, aMax * dt);
  const nx = x + nv * dt;
  // Arrivata (quasi ferma sul punto): si posa lì.
  if (Math.abs(goal - nx) < 1e-5 && Math.abs(nv) < aMax * dt) return { x: goal, v: 0 };
  return { x: nx, v: nv };
}
/** Rapidità dell'inseguimento (1/s): a 1 cm dal puntatore la carica va a 6 cm/s. */
const CHASE_GAIN = 6;

/**
 * Spostamento pianificato (slider r, Ripristina): cubica di Hermite da
 * (x0, v0) a (to, 0) in T secondi, quindi parte con la velocità che la carica
 * ha già (niente salti) e arriva ferma. Senza velocità iniziale è lo
 * smoothstep del capitolo 03.
 */
export interface PlannedMove {
  t0: number;
  T: number;
  x0: number;
  v0: number;
  to: number;
}

export function moveAt(m: PlannedMove, t: number): { x: number; v: number } {
  const u = clamp((t - m.t0) / m.T, 0, 1);
  if (u >= 1) return { x: m.to, v: 0 };
  const u2 = u * u;
  const u3 = u2 * u;
  const m0 = m.v0 * m.T;
  const x = (2 * u3 - 3 * u2 + 1) * m.x0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * m.to;
  const v = ((6 * u2 - 6 * u) * m.x0 + (3 * u2 - 4 * u + 1) * m0 + (-6 * u2 + 6 * u) * m.to) / m.T;
  return { x, v };
}

/**
 * Pianifica uno spostamento di almeno `minT` secondi, allungato finché la
 * velocità resta sotto `vMax` (0,8·c′: l'onda si vede solo se la carica è
 * più lenta della luce rallentata).
 */
export function planMove(x0: number, v0: number, to: number, t0: number, minT: number, vMax: number): PlannedMove {
  const m: PlannedMove = { t0, T: minT, x0, v0, to };
  // Una carica che va già più veloce (moto libero oltre 0,8·c′) non può scendere sotto la sua velocità.
  const cap = Math.max(vMax, Math.abs(v0)) * (1 + 1e-9);
  for (let i = 0; i < 60; i++) {
    let peak = 0;
    for (let k = 0; k <= 40; k++) peak = Math.max(peak, Math.abs(moveAt(m, t0 + (k / 40) * m.T).v));
    if (peak <= cap) break;
    m.T *= 1.1;
  }
  return m;
}
