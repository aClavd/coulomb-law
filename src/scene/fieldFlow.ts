import {
  fieldAt,
  length,
  revolveFieldLines,
  traceFieldLines,
  vec,
  type Charge,
  type FieldLine,
  type FieldLineOptions,
  type Vec3,
} from '../physics';

/** Unità di scena per metro: 1 unità = 10 cm. */
export const WORLD = 10;

const TRACE: FieldLineOptions = {
  bounds: { minX: -0.65, maxX: 0.65, minY: -0.65, maxY: 0.65 },
  step: 0.004,
  maxSteps: 420,
  startRadius: 0.02,
  stopRadius: 0.016,
  linesPerMicroC: 3.5,
  minLines: 6,
  maxLines: 22,
};

export interface FlowConfig {
  /** Particelle che scorrono su ogni linea. */
  perLine: number;
  /** Linee 3D massime (dopo la rotazione attorno all'asse). */
  maxLines: number;
  /** Copie massime di una linea attorno all'asse. */
  copies: number;
}

/** Campioni per linea, a passo costante lungo l'arco. */
const K = 96;

/**
 * Particelle che scorrono lungo le linee di campo, nel verso di E.
 * Le linee si ricalcolano (rebuild) solo quando cambiano cariche o posizioni;
 * ogni frame advance() fa avanzare le particelle e scrive posizioni e alpha.
 * La velocità di ogni tratto cresce con log|E| (scala visiva, non fisica).
 */
export class FieldFlow {
  readonly positions: Float32Array;
  readonly alphas: Float32Array;
  /** Particelle attive (drawRange). */
  count = 0;

  private readonly pts: Float32Array;
  private readonly speed: Float32Array;
  private readonly bright: Float32Array;
  private readonly len: Float32Array;
  private readonly openStart: Uint8Array;
  private readonly openEnd: Uint8Array;
  private readonly u: Float32Array;
  private lines = 0;

  constructor(private readonly cfg: FlowConfig) {
    const n = cfg.maxLines * cfg.perLine;
    this.positions = new Float32Array(n * 3);
    this.alphas = new Float32Array(n);
    this.pts = new Float32Array(cfg.maxLines * K * 3);
    this.speed = new Float32Array(cfg.maxLines * K);
    this.bright = new Float32Array(cfg.maxLines * K);
    this.len = new Float32Array(cfg.maxLines);
    this.openStart = new Uint8Array(cfg.maxLines);
    this.openEnd = new Uint8Array(cfg.maxLines);
    // Posizione iniziale lungo la linea: distribuita in modo uniforme con un po' di rumore.
    this.u = Float32Array.from({ length: n }, (_, i) => ((i % cfg.perLine) + Math.random() * 0.8) / cfg.perLine);
  }

  /** Ricalcola le linee per le cariche date (in SI, tutte sull'asse x). */
  rebuild(charges: readonly Charge[]): void {
    const active = charges.filter((c) => c.q !== 0);
    let j = 0;
    if (active.length) {
      for (const line of traceFieldLines(active, TRACE)) {
        const sampled = resample(line);
        if (!sampled) continue;
        // |E| calcolato una volta sola sulla linea nel piano: le copie ruotate,
        // per simmetria assiale, hanno lo stesso modulo nei punti corrispondenti.
        const speeds = new Float32Array(K);
        const brights = new Float32Array(K);
        sampled.points.forEach((p, i) => {
          const e = Math.log10(Math.max(1, length(fieldAt(p, active))));
          speeds[i] = 0.25 + 0.22 * Math.min(4.5, Math.max(0, e - 4));
          brights[i] = 0.22 + 0.78 * Math.min(1, Math.max(0, (e - 4) / 3.5));
        });
        for (const copy of revolveFieldLines([sampled], this.cfg.copies)) {
          if (j >= this.cfg.maxLines) break;
          copy.points.forEach((p, i) => {
            const o = (j * K + i) * 3;
            this.pts[o] = p.x * WORLD;
            this.pts[o + 1] = p.y * WORLD;
            this.pts[o + 2] = p.z * WORLD;
          });
          this.speed.set(speeds, j * K);
          this.bright.set(brights, j * K);
          this.len[j] = sampled.length * WORLD;
          this.openStart[j] = line.from === null ? 1 : 0;
          this.openEnd[j] = line.to === null ? 1 : 0;
          j++;
        }
      }
    }
    this.lines = j;
    this.count = j * this.cfg.perLine;
    this.advance(0);
  }

  /** Fa avanzare le particelle di dt secondi e aggiorna posizioni/alpha. */
  advance(dt: number): void {
    const { perLine } = this.cfg;
    for (let j = 0; j < this.lines; j++) {
      const L = this.len[j]!;
      for (let k = 0; k < perLine; k++) {
        const p = j * perLine + k;
        let u = this.u[p]!;
        const f = u * (K - 1);
        const i0 = Math.min(K - 2, Math.floor(f));
        if (dt > 0 && L > 0) {
          u += (dt * this.speed[j * K + i0]!) / L;
          if (u >= 1) u -= 1;
          this.u[p] = u;
        }
        const g = u * (K - 1);
        const i = Math.min(K - 2, Math.floor(g));
        const t = g - i;
        const a = (j * K + i) * 3;
        const b = a + 3;
        const o = p * 3;
        this.positions[o] = this.pts[a]! + (this.pts[b]! - this.pts[a]!) * t;
        this.positions[o + 1] = this.pts[a + 1]! + (this.pts[b + 1]! - this.pts[a + 1]!) * t;
        this.positions[o + 2] = this.pts[a + 2]! + (this.pts[b + 2]! - this.pts[a + 2]!) * t;
        // Dissolvenza alle estremità: lunga verso l'infinito, breve sulle cariche.
        const fadeIn = this.openStart[j] ? ramp(u / 0.25) : ramp(u / 0.03);
        const fadeOut = this.openEnd[j] ? ramp((1 - u) / 0.3) : ramp((1 - u) / 0.03);
        this.alphas[p] = this.bright[j * K + i]! * fadeIn * fadeOut;
      }
    }
  }
}

const ramp = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Ricampiona una linea in K punti equidistanti lungo l'arco. */
function resample(line: FieldLine): (FieldLine & { length: number }) | null {
  const src = line.points;
  if (src.length < 2) return null;
  const cum = [0];
  for (let i = 1; i < src.length; i++) cum.push(cum[i - 1]! + length(sub3(src[i]!, src[i - 1]!)));
  const total = cum.at(-1)!;
  if (!(total > 0)) return null;
  const points: Vec3[] = [];
  let s = 0;
  for (let k = 0; k < K; k++) {
    const target = (k / (K - 1)) * total;
    while (s < src.length - 2 && cum[s + 1]! < target) s++;
    const seg = cum[s + 1]! - cum[s]!;
    const t = seg > 0 ? (target - cum[s]!) / seg : 0;
    const a = src[s]!;
    const b = src[s + 1]!;
    points.push(vec(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t));
  }
  return { points, from: line.from, to: line.to, length: total };
}

const sub3 = (a: Vec3, b: Vec3): Vec3 => vec(a.x - b.x, a.y - b.y, a.z - b.z);
