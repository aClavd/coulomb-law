import { K } from './constants';
import { type Vec3, vec } from './vec';

/**
 * Campo di cariche che si SPOSTANO, con il ritardo dovuto alla velocità
 * finita della luce (figura del Purcell, cap. 5).
 *
 * Ogni carica si muove solo lungo l'asse x e tiene la storia dei suoi
 * spostamenti. Il campo in P al tempo t dipende da dove era la carica al
 * tempo ritardato t_r, quello per cui la luce partita da lì arriva in P
 * adesso: t − t_r = |P − x(t_r)| / c.
 *
 * Si usa il campo di Liénard–Wiechert, la soluzione esatta delle equazioni
 * di Maxwell per una carica puntiforme in moto (k = 1/(4πε₀), β = v/c,
 * n = versore da x(t_r) a P, R = distanza, κ = 1 − n·β):
 *
 *   E = k·q·[ (n − β)(1 − β²) / (κ³R²)  +  n × ((n − β) × β̇) / (c·κ³·R) ]
 *
 * - Dove la carica, al tempo ritardato, era ferma (prima che lo spostamento
 *   arrivi in P, o dopo che è passato del tutto) β = β̇ = 0 e resta
 *   esattamente E = k·q·n/R²: il campo di Coulomb della posizione vecchia
 *   (fuori dal fronte) o di quella nuova (dentro).
 * - Nel guscio in mezzo il secondo termine, che nasce dall'accelerazione, fa
 *   piegare le linee e le tiene continue: è la radiazione.
 * - Il flusso attraverso una superficie chiusa resta q/ε₀ (test). La
 *   versione "Coulomb dalla posizione ritardata", senza i termini in β e β̇,
 *   lo conserva solo per v ≪ c, e qui la luce è rallentata fino a v/c ≈ 0,5.
 */

export const C_LIGHT = 299_792_458;

/** Spostamento lungo x da `from` a `to` (m) tra t0 e t1 (s), con profilo smoothstep. */
export interface Move {
  readonly t0: number;
  readonly t1: number;
  readonly from: number;
  readonly to: number;
}

/**
 * Storia di una carica: posizione iniziale e spostamenti in ordine di tempo,
 * senza sovrapposizioni, ognuno che parte dove finisce il precedente.
 */
export interface Trajectory {
  readonly x0: number;
  readonly moves: readonly Move[];
}

/** Un campione della storia di una carica: tempo (s), posizione (m), velocità (m/s). */
export interface Sample {
  readonly t: number;
  readonly x: number;
  readonly v: number;
}

/**
 * Storia campionata (laboratorio: trascinamento, slider, moto libero): un
 * campione per frame, con la velocità vera. Tra due campioni la posizione è
 * interpolata con un polinomio cubico di Hermite (posizioni e velocità agli
 * estremi): velocità continua e accelerazione finita, quindi il termine di
 * radiazione resta finito e il flusso si conserva (con una velocità a gradini
 * l'accelerazione sarebbe un impulso e la radiazione sparirebbe). Prima del
 * primo campione la carica era ferma lì; dopo l'ultimo prosegue con la sua velocità.
 */
export interface SampledTrajectory {
  readonly samples: readonly Sample[];
}

/** Storia di una carica: spostamenti a tempo fisso oppure campioni. */
export type History = Trajectory | SampledTrajectory;

const isSampled = (h: History): h is SampledTrajectory => 'samples' in h;

export interface Kinematics {
  x: number;
  v: number;
  a: number;
}

/**
 * Posizione, velocità e accelerazione al tempo t. Profilo smoothstep
 * x = from + Δ(3s² − 2s³): parte e arriva da ferma, velocità massima 1,5·Δ/T a metà.
 */
export function kinematicsAt(tr: History, t: number, out: Kinematics = { x: 0, v: 0, a: 0 }): Kinematics {
  if (isSampled(tr)) return sampledAt(tr.samples, t, out);
  out.x = tr.x0;
  out.v = 0;
  out.a = 0;
  for (let i = tr.moves.length - 1; i >= 0; i--) {
    const m = tr.moves[i]!;
    if (t < m.t0) continue;
    const T = m.t1 - m.t0;
    if (t >= m.t1 || !(T > 0)) {
      out.x = m.to;
      return out;
    }
    const s = (t - m.t0) / T;
    const d = m.to - m.from;
    out.x = m.from + d * s * s * (3 - 2 * s);
    out.v = (d * 6 * s * (1 - s)) / T;
    out.a = (d * (6 - 12 * s)) / (T * T);
    return out;
  }
  return out;
}

/** Hermite cubico tra i campioni (ricerca binaria dell'intervallo). */
function sampledAt(s: readonly Sample[], t: number, out: Kinematics): Kinematics {
  const n = s.length;
  out.a = 0;
  if (n === 0) {
    out.x = out.v = 0;
    return out;
  }
  const first = s[0]!;
  if (t <= first.t) {
    out.x = first.x;
    out.v = 0;
    return out;
  }
  const last = s[n - 1]!;
  if (t >= last.t) {
    out.x = last.x + last.v * (t - last.t);
    out.v = last.v;
    return out;
  }
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid]!.t <= t) lo = mid;
    else hi = mid;
  }
  const p = s[lo]!;
  const q = s[hi]!;
  const h = q.t - p.t;
  if (!(h > 0)) {
    out.x = q.x;
    out.v = q.v;
    return out;
  }
  const u = (t - p.t) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  const m0 = p.v * h;
  const m1 = q.v * h;
  // Basi di Hermite e loro derivate (in u); poi d/dt = (1/h) d/du.
  out.x = (2 * u3 - 3 * u2 + 1) * p.x + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * q.x + (u3 - u2) * m1;
  out.v = ((6 * u2 - 6 * u) * p.x + (3 * u2 - 4 * u + 1) * m0 + (-6 * u2 + 6 * u) * q.x + (3 * u2 - 2 * u) * m1) / h;
  out.a = ((12 * u - 6) * p.x + (6 * u - 4) * m0 + (-12 * u + 6) * q.x + (6 * u - 2) * m1) / (h * h);
  return out;
}

/** Velocità massima raggiunta negli spostamenti o nei campioni (m/s). */
export function maxSpeed(tr: History): number {
  if (isSampled(tr)) return tr.samples.reduce((m, p) => Math.max(m, Math.abs(p.v)), 0);
  let v = 0;
  for (const m of tr.moves) {
    const T = m.t1 - m.t0;
    if (T > 0) v = Math.max(v, (1.5 * Math.abs(m.to - m.from)) / T);
  }
  return v;
}

/** Durata minima di uno spostamento di `dist` m perché la carica resti sotto β = `betaMax`. */
export const minMoveDuration = (dist: number, c: number, betaMax = 0.9): number => (1.5 * Math.abs(dist)) / (betaMax * c);

const kin: Kinematics = { x: 0, v: 0, a: 0 };

/**
 * Tempo ritardato: la soluzione di t − t_r = |P − x(t_r)| / c (unica se |v| < c).
 * Newton sulla funzione g(t_r) = t − t_r − |P − x(t_r)|/c, che è decrescente;
 * dove la carica era ferma converge al primo passo. Lascia in `kin` lo stato
 * della carica al tempo ritardato.
 */
// codice:inizio tempo-ritardato (mostrato nella Taratura, voce «Il codice»: al massimo 20 righe)
export function retardedTime(tr: History, px: number, py: number, pz: number, t: number, c: number): number {
  kinematicsAt(tr, t, kin);
  let r = Math.sqrt((px - kin.x) ** 2 + py * py + pz * pz);
  let tr0 = t - r / c;
  for (let i = 0; i < 30; i++) {
    kinematicsAt(tr, tr0, kin);
    const dx = px - kin.x;
    r = Math.sqrt(dx * dx + py * py + pz * pz);
    const g = t - tr0 - r / c;
    // dg/dt_r = −1 + (n·v)/c, con n = (P − x)/r: sempre < 0 se |v| < c.
    const dg = -1 + (r > 0 ? (dx / r) * kin.v : 0) / c;
    const step = g / dg;
    tr0 -= step;
    if (Math.abs(step) < 1e-12 * (1 + Math.abs(t))) break;
  }
  kinematicsAt(tr, tr0, kin);
  return tr0;
}
// codice:fine tempo-ritardato

export interface MovingCharge {
  /** Carica (C). */
  readonly q: number;
  readonly traj: History;
}

/**
 * Campo (Liénard–Wiechert) di tutte le cariche nel punto P al tempo t, senza
 * allocare: scrive in out[0..2] il campo totale e in out[3..5] la sola parte
 * di radiazione (quella dovuta all'accelerazione, che fa la piega).
 * Una carica esattamente nel punto P non contribuisce.
 */
export function retardedFieldInto(sources: readonly MovingCharge[], px: number, py: number, pz: number, t: number, c: number, out: Float64Array): Float64Array {
  out.fill(0);
  for (const s of sources) {
    if (s.q === 0) continue;
    retardedTime(s.traj, px, py, pz, t, c);
    const rx = px - kin.x;
    const R = Math.sqrt(rx * rx + py * py + pz * pz);
    if (R === 0) continue;
    const nx = rx / R;
    const ny = py / R;
    const nz = pz / R;
    const b = kin.v / c; // β (solo lungo x)
    const bd = kin.a / c; // β̇ (solo lungo x)
    const kappa = 1 - nx * b;
    const k3 = kappa * kappa * kappa;
    // Parte di velocità (Coulomb "compresso"; Coulomb esatto con β = 0).
    const fv = (K * s.q * (1 - b * b)) / (k3 * R * R);
    // Parte di radiazione: n × (u × β̇) = u (n·β̇) − β̇ (n·u), con u = n − β.
    const ux = nx - b;
    const nb = nx * bd; // n·β̇
    const nu = 1 - nx * b; // n·u
    const fr = (K * s.q) / (c * k3 * R);
    const rax = fr * (ux * nb - bd * nu);
    const ray = fr * (ny * nb);
    const raz = fr * (nz * nb);
    out[0]! += fv * ux + rax;
    out[1]! += fv * ny + ray;
    out[2]! += fv * nz + raz;
    out[3]! += rax;
    out[4]! += ray;
    out[5]! += raz;
  }
  return out;
}

const buf = new Float64Array(6);

/** Campo totale (N/C) nel punto P al tempo t. */
export function retardedField(sources: readonly MovingCharge[], p: Vec3, t: number, c: number): Vec3 {
  retardedFieldInto(sources, p.x, p.y, p.z, t, c, buf);
  return vec(buf[0]!, buf[1]!, buf[2]!);
}

/** Solo la parte di radiazione (N/C) nel punto P al tempo t. */
export function radiationField(sources: readonly MovingCharge[], p: Vec3, t: number, c: number): Vec3 {
  retardedFieldInto(sources, p.x, p.y, p.z, t, c, buf);
  return vec(buf[3]!, buf[4]!, buf[5]!);
}

/**
 * Fino a quando (s) dura l'onda di una storia: dopo t1 dell'ultimo
 * spostamento + `reach`/c tutti i punti entro `reach` m vedono la posizione
 * nuova e il campo torna statico.
 */
export function waveEnd(tr: History, reach: number, c: number): number {
  if (isSampled(tr)) {
    // L'ultimo istante in cui la carica si muoveva (o l'ultimo campione, se si muove ancora).
    const s = tr.samples;
    for (let i = s.length - 1; i >= 0; i--) if (s[i]!.v !== 0 || (i > 0 && s[i - 1]!.x !== s[i]!.x)) return s[i]!.t + reach / c;
    return -Infinity;
  }
  const last = tr.moves.at(-1);
  return last ? last.t1 + reach / c : -Infinity;
}
