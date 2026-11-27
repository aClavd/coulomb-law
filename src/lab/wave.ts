import { fromMicroCoulomb, retardedFieldInto, type Sample, type SampledTrajectory } from '../physics';

/**
 * Onda del campo nel laboratorio (modulo puro, testato in wave.test.ts).
 *
 * Ogni carica tiene la storia dei suoi movimenti: un campione (t, x, v) per
 * frame, in tempo mostrato (il moto libero è rallentato di LAB.slowdown, e la
 * luce rallentata c′ è anch'essa in tempo mostrato: β = v/c′ è lo stesso nei
 * due tempi). Linee e forze vengono dal campo di Liénard–Wiechert di queste
 * storie (physics/retarded.ts): la forza su una carica è q · E dell'altra
 * carica nel punto in cui si trova, dalla posizione ritardata.
 *
 * Troppo veloce: l'onda si disegna solo finché le cariche vanno a meno di
 * `betaMax`·c′. Oltre, c′ efficace sale con continuità verso un valore grande
 * (cMax), e linee e forze tornano a quelle istantanee senza salti; quando
 * rallentano, c′ efficace torna a c′, ma solo quando nella parte di storia che
 * può ancora arrivare nella scena non resta niente più veloce di betaMax·c.
 */

/** Rapidità della dissolvenza (s): c′ efficace si muove in scala logaritmica. */
const FADE_TAU = 0.3;
/** c′ efficace massimo, in multipli di c′: il fronte attraversa la scena in pochi ms. */
const C_MAX_FACTOR = 1000;
/** Oltre questo multiplo di c′ l'onda non si vede più: linee e forze istantanee. */
const C_OFF_FACTOR = 500;

export class LabWave {
  /** c′ efficace (m/s): c′ del laboratorio, più grande durante la dissolvenza. */
  c: number;
  private readonly hist: [Sample[], Sample[]] = [[], []];
  /** Le due storie, nel formato di physics/retarded.ts. */
  readonly trajs: readonly [SampledTrajectory, SampledTrajectory];
  private readonly buf = new Float64Array(6);
  private readonly out: [number, number] = [0, 0];

  constructor(
    /** c′ del laboratorio (m/s). */
    readonly c0: number,
    /** Velocità massima con l'onda, in frazione di c′. */
    readonly betaMax: number,
  ) {
    this.c = c0;
    this.trajs = [{ samples: this.hist[0] }, { samples: this.hist[1] }];
  }

  /** Cariche ferme in x1, x2 (m) al tempo t: nessuna storia, campo di Coulomb. */
  reset(t: number, x1: number, x2: number): void {
    this.hist[0].length = 0;
    this.hist[1].length = 0;
    this.hist[0].push({ t, x: x1, v: 0 });
    this.hist[1].push({ t, x: x2, v: 0 });
    this.c = this.c0;
  }

  /** Aggiunge il campione di questo frame (velocità vere, m/s di tempo mostrato). */
  record(t: number, x1: number, v1: number, x2: number, v2: number): void {
    for (const [h, x, v] of [
      [this.hist[0], x1, v1],
      [this.hist[1], x2, v2],
    ] as const) {
      const last = h.at(-1);
      if (last && t <= last.t) h[h.length - 1] = { t: last.t, x, v };
      else h.push({ t, x, v });
    }
  }

  /** Velocità massima (m/s) nei campioni con t ≥ from (più quello appena prima, da cui parte l'interpolazione). */
  private maxSpeedSince(from: number): number {
    let m = 0;
    for (const h of this.hist) {
      for (let i = h.length - 1; i >= 0; i--) {
        m = Math.max(m, Math.abs(h[i]!.v));
        if (h[i]!.t < from) break;
      }
    }
    return m;
  }

  /** c′ efficace più piccolo ammesso: la storia che arriva nella scena (entro `reach`) sta sotto betaMax·c. */
  private allowed(c: number, now: number, reach: number): boolean {
    return this.maxSpeedSince(now - reach / c) <= this.betaMax * c;
  }

  /**
   * Fine del frame: aggiorna c′ efficace (dissolvenza) e toglie la storia che
   * non può più arrivare nella scena. `reach` (m): fin dove il fronte si vede.
   * Restituisce se l'onda si vede (c′ efficace non troppo grande e qualche
   * movimento nella storia ancora in viaggio) e se le cariche sono troppo veloci.
   */
  update(now: number, dt: number, reach: number): { active: boolean; fast: boolean } {
    const last = [this.hist[0].at(-1), this.hist[1].at(-1)];
    const vNow = Math.max(Math.abs(last[0]?.v ?? 0), Math.abs(last[1]?.v ?? 0));
    const fast = vNow > this.betaMax * this.c0;
    const goal = fast ? this.c0 * C_MAX_FACTOR : this.c0;
    const k = 1 - Math.exp(-dt / FADE_TAU);
    let c = Math.exp(Math.log(this.c) + (Math.log(goal) - Math.log(this.c)) * k);
    // Mai sotto il minimo ammesso (con |v| ≥ c il tempo ritardato non sarebbe unico).
    if (!this.allowed(c, now, reach)) {
      c = Math.max(c, this.c);
      for (let i = 0; i < 40 && !this.allowed(c, now, reach); i++) c *= 1.25;
    }
    this.c = Math.min(c, this.c0 * C_MAX_FACTOR);
    this.prune(now - reach / this.c0 - 0.1);
    const active = this.c < this.c0 * C_OFF_FACTOR && this.moving(now - reach / this.c);
    return { active, fast };
  }

  /** Qualche movimento nella storia dopo `from`? */
  private moving(from: number): boolean {
    for (const h of this.hist) {
      for (let i = h.length - 1; i >= 0; i--) {
        const s = h[i]!;
        if (s.v !== 0 || (i > 0 && h[i - 1]!.x !== s.x)) return true;
        if (s.t < from) break;
      }
    }
    return false;
  }

  /** Toglie i campioni prima di `before`, tenendo l'ultimo di quelli (da lì parte l'interpolazione). */
  private prune(before: number): void {
    for (const h of this.hist) {
      let n = 0;
      while (n + 1 < h.length && h[n + 1]!.t < before) n++;
      if (n > 0) h.splice(0, n);
    }
  }

  /**
   * Forze (N, componente x) sulle cariche q1, q2 (µC) in x1, x2 (m) al tempo t:
   * ciascuna nel campo con il ritardo dell'altra. In transito non sono uguali e
   * opposte: la quantità di moto mancante è nel campo.
   */
  forces(q1: number, q2: number, x1: number, x2: number, t: number): readonly [number, number] {
    const Q1 = fromMicroCoulomb(q1);
    const Q2 = fromMicroCoulomb(q2);
    retardedFieldInto([{ q: Q2, traj: this.trajs[1] }], x1, 0, 0, t, this.c, this.buf);
    this.out[0] = Q1 * this.buf[0]!;
    retardedFieldInto([{ q: Q1, traj: this.trajs[0] }], x2, 0, 0, t, this.c, this.buf);
    this.out[1] = Q2 * this.buf[0]!;
    return this.out;
  }

  /** Campioni nella storia (per le verifiche). */
  get size(): number {
    return this.hist[0].length + this.hist[1].length;
  }
}
