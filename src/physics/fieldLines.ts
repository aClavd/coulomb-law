import { R_MIN, toMicroCoulomb } from './constants';
import type { Charge } from './coulomb';
import { fieldAt } from './field';
import { type Vec3, vec, add, sub, scale, length, distance, rotateAboutAxis, ZERO } from './vec';

export interface Bounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/**
 * Campo nel piano z = 0 calcolato da chi traccia (per esempio con il ritardo,
 * retarded.ts): scrive Ex, Ey (qualunque scala, conta la direzione) in out[0], out[1].
 */
export type PlaneField = (x: number, y: number, out: Float64Array) => void;

export interface FieldLineOptions {
  /** Regione (m) in cui tracciare: fuori da qui la linea si interrompe. */
  readonly bounds: Bounds;
  /** Passo d'integrazione lungo la linea (m); con `maxStep` è il passo minimo. */
  readonly step: number;
  /**
   * Passo adattivo: lontano dalle cariche il campo cambia lentamente, quindi
   * il passo cresce con la distanza dalla carica più vicina
   * (ADAPTIVE_FACTOR · d), tra `step` e `maxStep`. Senza questa opzione il
   * passo è fisso. Vicino a una carica il passo resta piccolo, così la linea
   * non salta mai oltre il raggio di arrivo.
   */
  readonly maxStep?: number;
  readonly maxSteps: number;
  /** Distanza dalla carica a cui parte la linea (m). */
  readonly startRadius: number;
  /** Se la linea arriva così vicino a un'altra carica, termina lì (m). */
  readonly stopRadius: number;
  /** Densità delle linee: numero di linee per µC (approssima "linee ∝ |q|"). */
  readonly linesPerMicroC: number;
  readonly minLines: number;
  readonly maxLines: number;
  /**
   * Semi fissi: ogni carica riceve esattamente questo numero di linee, agli
   * angoli (k + ½)/n · 2π (simmetrici rispetto all'asse x), qualunque sia |q|.
   * Serve all'animazione: le linee non cambiano posto quando cambia q, e la
   * densità "∝ |q|" la decide chi disegna (accendendo un sottoinsieme).
   */
  readonly fixedSeeds?: number;
  /**
   * Campo da seguire al posto di quello di Coulomb delle cariche date (che
   * restano i punti di partenza e di arrivo delle linee). Senza: Coulomb.
   */
  readonly field?: PlaneField;
  /** Traccia solo i semi per cui restituisce true (gli altri non producono linee). */
  readonly seedFilter?: (charge: number, index: number) => boolean;
}

export interface FieldLine {
  /** Punti ordinati nel verso del campo E (dal + verso il −). */
  readonly points: readonly Vec3[];
  /** Indice della carica da cui la linea esce (null se viene "dall'infinito"). */
  readonly from: number | null;
  /** Indice della carica in cui la linea entra (null se va "all'infinito"). */
  readonly to: number | null;
  /** Carica da cui è partito il tracciamento e indice del seme attorno a essa. */
  readonly seed?: { readonly charge: number; readonly index: number };
}

/** Quante linee disegnare per una carica: proporzionale a |q|, con limiti. */
export function lineCount(q: number, o: Pick<FieldLineOptions, 'linesPerMicroC' | 'minLines' | 'maxLines'>): number {
  if (q === 0) return 0;
  const n = Math.round(Math.abs(toMicroCoulomb(q)) * o.linesPerMicroC);
  return Math.min(o.maxLines, Math.max(o.minLines, n));
}

/**
 * Versione "veloce" del campo nel piano, senza allocare oggetti: il tracciamento
 * chiama questa funzione decine di migliaia di volte per frame. Calcola la
 * stessa cosa di fieldAt() (testato contro di essa) ma scrive in `out`.
 * La costante k è omessa: serve solo la direzione del campo.
 */
interface Packed {
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly q: Float64Array;
}
const pack = (charges: readonly Charge[]): Packed => ({
  x: Float64Array.from(charges, (c) => c.pos.x),
  y: Float64Array.from(charges, (c) => c.pos.y),
  q: Float64Array.from(charges, (c) => c.q),
});
const out = new Float64Array(2);

const custom = new Float64Array(2);

/** Direzione unitaria del campo (× dir = ±1) in `out`; false dove E ≈ 0. */
function unitField(px: number, py: number, c: Packed, dir: number, field?: PlaneField): boolean {
  let ex = 0;
  let ey = 0;
  if (field) {
    field(px, py, custom);
    ex = custom[0]!;
    ey = custom[1]!;
  } else for (let i = 0; i < c.q.length; i++) {
    const dx = px - c.x[i]!;
    const dy = py - c.y[i]!;
    const r = Math.sqrt(dx * dx + dy * dy);
    if (r === 0) continue;
    const rEff = r > R_MIN ? r : R_MIN;
    const s = c.q[i]! / (rEff * rEff * r);
    ex += dx * s;
    ey += dy * s;
  }
  const m = Math.sqrt(ex * ex + ey * ey);
  if (!(m > 1e-30) || !Number.isFinite(m)) return false;
  out[0] = (ex / m) * dir;
  out[1] = (ey / m) * dir;
  return true;
}

/** Un passo Runge–Kutta 4 lungo il campo normalizzato. */
function rk4(p: Vec3, h: number, c: Packed, dir: number, field?: PlaneField): Vec3 | null {
  if (!unitField(p.x, p.y, c, dir, field)) return null;
  const k1x = out[0]!, k1y = out[1]!;
  if (!unitField(p.x + (k1x * h) / 2, p.y + (k1y * h) / 2, c, dir, field)) return null;
  const k2x = out[0]!, k2y = out[1]!;
  if (!unitField(p.x + (k2x * h) / 2, p.y + (k2y * h) / 2, c, dir, field)) return null;
  const k3x = out[0]!, k3y = out[1]!;
  if (!unitField(p.x + k3x * h, p.y + k3y * h, c, dir, field)) return null;
  const k4x = out[0]!, k4y = out[1]!;
  return vec(p.x + (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x), p.y + (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y));
}

/** Esposta solo per i test: direzione del campo calcolata con il percorso veloce. */
export function _fastFieldDirection(p: Vec3, charges: readonly Charge[]): Vec3 | null {
  return unitField(p.x, p.y, pack(charges), 1) ? vec(out[0]!, out[1]!) : null;
}

/** Riferimento lento (usato solo come confronto nei test). */
export function _referenceFieldDirection(p: Vec3, charges: readonly Charge[]): Vec3 | null {
  const e = fieldAt(p, charges, R_MIN);
  const m = length(e);
  return m > 0 ? scale(e, 1 / m) : null;
}

/** Passo adattivo: frazione della distanza dalla carica più vicina. */
export const ADAPTIVE_FACTOR = 0.15;

const inside = (p: Vec3, b: Bounds): boolean =>
  p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY;

/**
 * Traccia le linee del campo nel piano z = 0, partendo da punti distribuiti
 * uniformemente attorno a ogni carica. Dalle cariche positive si segue E,
 * dalle negative si segue −E (poi la linea viene invertita).
 *
 * Per non disegnare due volte la stessa linea, le cariche vengono elaborate
 * dalla più grande alla più piccola in |q|; una linea che parte da una carica
 * e finisce su una già elaborata viene scartata (esiste già).
 */
export function traceFieldLines(charges: readonly Charge[], o: FieldLineOptions): FieldLine[] {
  const order = charges
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.q !== 0)
    .sort((a, b) => Math.abs(b.c.q) - Math.abs(a.c.q));

  const done = new Set<number>();
  const lines: FieldLine[] = [];
  const packed = pack(charges);
  const stop2 = o.stopRadius * o.stopRadius;
  const adaptive = o.maxStep !== undefined && o.maxStep > o.step;

  for (const { c, i } of order) {
    const n = o.fixedSeeds ?? lineCount(c.q, o);
    const dir = Math.sign(c.q);

    // Allinea le linee all'asse verso la carica più vicina, così il disegno
    // è simmetrico. Per cariche dello stesso segno sfasiamo di mezzo passo
    // (sull'asse c'è il punto di campo nullo).
    let phase = o.fixedSeeds ? Math.PI / n : 0;
    let nearest: Charge | null = null;
    for (const [j, other] of charges.entries()) {
      if (j === i || other.q === 0) continue;
      if (!nearest || distance(other.pos, c.pos) < distance(nearest.pos, c.pos)) nearest = other;
    }
    if (nearest && !o.fixedSeeds) {
      phase = Math.atan2(nearest.pos.y - c.pos.y, nearest.pos.x - c.pos.x);
      if (Math.sign(nearest.q) === dir) phase += Math.PI / n;
    }

    for (let k = 0; k < n; k++) {
      if (o.seedFilter && !o.seedFilter(i, k)) continue;
      const a = phase + (k / n) * Math.PI * 2;
      let p = add(c.pos, vec(Math.cos(a) * o.startRadius, Math.sin(a) * o.startRadius));
      const pts: Vec3[] = [c.pos, p];
      let end: number | null = null;

      for (let s = 0; s < o.maxSteps; s++) {
        let h = o.step;
        if (adaptive) {
          let d2 = Infinity;
          for (let j = 0; j < charges.length; j++) {
            if (packed.q[j] === 0) continue;
            const dx = p.x - packed.x[j]!;
            const dy = p.y - packed.y[j]!;
            const dd = dx * dx + dy * dy;
            if (dd < d2) d2 = dd;
          }
          h = Math.min(o.maxStep!, Math.max(o.step, ADAPTIVE_FACTOR * Math.sqrt(d2)));
        }
        const next = rk4(p, h, packed, dir, o.field);
        if (!next) break;
        p = next;
        pts.push(p);
        if (!inside(p, o.bounds)) break;
        let hit = -1;
        for (let j = 0; j < charges.length; j++) {
          if (j === i || packed.q[j] === 0) continue;
          const dx = p.x - packed.x[j]!;
          const dy = p.y - packed.y[j]!;
          if (dx * dx + dy * dy < stop2) {
            hit = j;
            break;
          }
        }
        if (hit !== -1) {
          end = hit;
          pts.push(charges[hit]!.pos);
          break;
        }
      }

      if (end !== null && done.has(end)) continue; // già disegnata dall'altra carica

      const seed = { charge: i, index: k };
      if (dir > 0) lines.push({ points: pts, from: i, to: end, seed });
      else lines.push({ points: pts.reverse(), from: end, to: i, seed });
    }
    done.add(i);
  }
  return lines;
}

/**
 * Porta in 3D le linee tracciate nel piano z = 0, ruotandole attorno all'asse x.
 *
 * Vale solo se tutte le cariche stanno sull'asse x (una carica, o due cariche
 * allineate): in quel caso il campo ha simmetria assiale attorno all'asse, e
 * ruotare una linea di campo dà ancora una linea di campo (corretto in 3D).
 *
 * Il numero di copie di ogni linea è proporzionale a |sin| dell'angolo con cui
 * la linea lascia l'asse: così le linee non si ammassano vicino all'asse e la
 * loro densità nello spazio resta ~uniforme attorno alla carica.
 * Le linee nel piano coprono già entrambi i semipiani (y > 0 e y < 0), quindi
 * basta ruotare in [0, π).
 */
export function revolveFieldLines(lines: readonly FieldLine[], copies: number): FieldLine[] {
  const axis = vec(1, 0, 0);
  const out3d: FieldLine[] = [];
  for (const line of lines) {
    const [a, b] = line.points;
    if (!a || !b) continue;
    const d = sub(b, a);
    const len = length(d);
    const sinA = len > 0 ? Math.abs(d.y) / len : 0;
    const n = Math.max(1, Math.round(copies * sinA));
    for (let j = 0; j < n; j++) {
      const angle = (j / n) * Math.PI;
      const points = j === 0 ? line.points : line.points.map((p) => rotateAboutAxis(p, ZERO, axis, angle));
      out3d.push({ points, from: line.from, to: line.to, seed: line.seed });
    }
  }
  return out3d;
}
