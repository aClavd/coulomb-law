/**
 * Gesto del capitolo 05: l'apertura pollice–indice decide r. Modulo puro
 * (niente DOM, niente MediaPipe): è testato in gesture.test.ts.
 */
import { OneEuroFilter, type OneEuroOptions, ONE_EURO_DEFAULTS } from './oneEuro';

/** Un landmark di MediaPipe: coordinate normalizzate sull'immagine (0–1). */
export interface Landmark {
  x: number;
  y: number;
}

/** Indici dei landmark di MediaPipe Hands. */
export const LM = { wrist: 0, thumbTip: 4, indexTip: 8, middleBase: 9 } as const;

/** r da 4 a 50 cm (m). */
export const R_RANGE = { min: 0.04, max: 0.5 } as const;

/**
 * Apertura normalizzata: |pollice − indice| / |polso − base del medio|.
 * Le x si moltiplicano per il rapporto d'aspetto del video (le coordinate di
 * MediaPipe sono normalizzate separatamente su larghezza e altezza). La z non
 * si usa (rumorosa). Avvicinando la mano alla webcam numeratore e
 * denominatore crescono insieme: il valore non cambia.
 */
// codice:inizio apertura (mostrato nella Taratura, voce «Il codice»: al massimo 20 righe)
export function openness(lm: readonly Landmark[], aspect: number): number | null {
  const p = (i: number) => lm[i];
  const a = p(LM.thumbTip);
  const b = p(LM.indexTip);
  const w = p(LM.wrist);
  const m = p(LM.middleBase);
  if (!a || !b || !w || !m) return null;
  const d = (u: Landmark, v: Landmark) => Math.hypot((u.x - v.x) * aspect, u.y - v.y);
  const size = d(w, m);
  return size > 1e-4 ? d(a, b) / size : null;
}
// codice:fine apertura

/** Percentile `q` (0–1) di un elenco di numeri (interpolazione lineare). */
export function percentile(values: readonly number[], q: number): number {
  const s = [...values].sort((x, y) => x - y);
  if (!s.length) return NaN;
  const i = (s.length - 1) * Math.min(1, Math.max(0, q));
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return s[lo]! + (s[hi]! - s[lo]!) * (i - lo);
}

export interface Calibration {
  /** Apertura con le dita chiuse (5° percentile) e aperte (95°). */
  min: number;
  max: number;
}

/**
 * Dimensione della mano: |polso − base del medio|, con le x corrette per il
 * rapporto d'aspetto (come in `openness`).
 */
export function handSize(lm: readonly Landmark[], aspect: number): number | null {
  const w = lm[LM.wrist];
  const m = lm[LM.middleBase];
  if (!w || !m) return null;
  return Math.hypot((w.x - m.x) * aspect, w.y - m.y);
}

/** Tutti i 21 landmark dentro l'immagine, con un margine `edge` (coordinate 0–1). */
export function inFrame(lm: readonly Landmark[], edge: number): boolean {
  if (lm.length < 21) return false;
  return lm.every((p) => p.x >= edge && p.x <= 1 - edge && p.y >= edge && p.y <= 1 - edge);
}

/**
 * Selezione dei campioni per la calibrazione (DESIGN.md §7, capitolo 05).
 * - `minScore`: punteggio di MediaPipe per la mano (la confidenza della
 *   classificazione destra/sinistra, l'unico punteggio per mano che il JS
 *   espone); sotto la soglia il campione si scarta.
 * - `edge`: la mano deve stare tutta nell'inquadratura, con questo margine.
 * - `stableFor`: la raccolta parte solo dopo tanti secondi di mano buona di
 *   fila (niente campioni mentre la mano entra).
 * - `maxSizeJump`: un salto della dimensione della mano oltre questa
 *   frazione, da un frame all'altro, scarta il campione (landmark sbagliati).
 */
export const SAMPLING = { minScore: 0.8, edge: 0.02, stableFor: 0.5, maxSizeJump: 0.2 } as const;

export type SampleVerdict = 'nessuna mano' | 'punteggio basso' | 'fuori inquadratura' | 'salto' | 'in attesa' | 'ok';

export interface GateResult {
  verdict: SampleVerdict;
  /** Apertura normalizzata, solo con verdetto 'ok'. */
  value: number | null;
  /** Avanzamento 0–1 della stabilità iniziale (1 = la raccolta è partita). */
  stable: number;
}

/** Decide frame per frame quali campioni entrano nella calibrazione. */
export class SampleGate {
  private stableSince: number | null = null;
  private lastSize: number | null = null;

  check(lm: readonly Landmark[] | null, score: number, aspect: number, time: number): GateResult {
    const size = lm ? handSize(lm, aspect) : null;
    const a = lm ? openness(lm, aspect) : null;
    if (!lm || size === null || a === null) {
      this.stableSince = null;
      this.lastSize = null;
      return { verdict: 'nessuna mano', value: null, stable: 0 };
    }
    // Il salto si misura sempre rispetto al frame precedente, buono o no.
    const prev = this.lastSize;
    this.lastSize = size;
    if (score < SAMPLING.minScore) return this.unstable('punteggio basso');
    if (!inFrame(lm, SAMPLING.edge)) return this.unstable('fuori inquadratura');
    this.stableSince ??= time;
    const stable = Math.min(1, (time - this.stableSince) / SAMPLING.stableFor);
    // Un salto scarta il campione ma non azzera la stabilità: è un frame isolato.
    if (prev !== null && Math.abs(size / prev - 1) > SAMPLING.maxSizeJump) return { verdict: 'salto', value: null, stable };
    if (stable < 1) return { verdict: 'in attesa', value: null, stable };
    return { verdict: 'ok', value: a, stable };
  }

  private unstable(verdict: SampleVerdict): GateResult {
    this.stableSince = null;
    return { verdict, value: null, stable: 0 };
  }

  reset(): void {
    this.stableSince = null;
    this.lastSize = null;
  }
}

/**
 * Calibrazione: "apri e chiudi le dita" per `seconds` di campioni buoni (il
 * tempo conta solo mentre arrivano campioni: buchi più lunghi di `maxGap`
 * non valgono, quindi servono almeno seconds / maxGap = 40 campioni). Alla fine servono un'escursione ≥ `minRange` tra il 5° e il
 * 95° percentile e almeno `minEach` campioni "chiusi" (≤ `closedMax`) e
 * altrettanti "aperti" (≥ `openMin`), altrimenti non si salva.
 */
export const CALIBRATION = {
  seconds: 4,
  maxGap: 0.1,
  minRange: 0.3,
  low: 0.05,
  high: 0.95,
  closedMax: 0.35,
  openMin: 0.7,
  minEach: 5,
} as const;

export type CalibrationError = 'escursione piccola' | 'mancano le dita chiuse' | 'mancano le dita aperte';

export class Calibrator {
  private samples: number[] = [];
  private elapsed = 0;
  private last: number | null = null;

  /** Aggiunge un campione buono (già passato da SampleGate). */
  add(value: number, time: number): void {
    if (this.last !== null) this.elapsed += Math.min(CALIBRATION.maxGap, Math.max(0, time - this.last));
    this.last = time;
    this.samples.push(value);
  }
  /** Avanzamento 0–1 (tempo dei campioni buoni). */
  progress(): number {
    return Math.min(1, this.elapsed / CALIBRATION.seconds);
  }
  /** Campioni "chiusi" e "aperti" raccolti finora (per l'HUD). */
  counts(): { closed: number; open: number } {
    let closed = 0;
    let open = 0;
    for (const v of this.samples) {
      if (v <= CALIBRATION.closedMax) closed++;
      if (v >= CALIBRATION.openMin) open++;
    }
    return { closed, open };
  }
  /** Risultato quando il tempo è finito, altrimenti null. */
  result(): { ok: true; cal: Calibration } | { ok: false; error: CalibrationError; min: number; max: number } | null {
    if (this.progress() < 1) return null;
    const min = percentile(this.samples, CALIBRATION.low);
    const max = percentile(this.samples, CALIBRATION.high);
    const fail = (error: CalibrationError) => ({ ok: false as const, error, min, max });
    const { closed, open } = this.counts();
    if (closed < CALIBRATION.minEach) return fail('mancano le dita chiuse');
    if (open < CALIBRATION.minEach) return fail('mancano le dita aperte');
    if (max - min < CALIBRATION.minRange) return fail('escursione piccola');
    return { ok: true, cal: { min, max } };
  }
  reset(): void {
    this.samples = [];
    this.elapsed = 0;
    this.last = null;
  }
}

/** r (m) per l'apertura `a`: dita chiuse → 4 cm, aperte → 50 cm, con clamp. */
export function opennessToR(a: number, cal: Calibration): number {
  const t = (a - cal.min) / (cal.max - cal.min);
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return R_RANGE.min + c * (R_RANGE.max - R_RANGE.min);
}

/** Dopo quanto tempo senza mano (s) r si congela. */
export const LOST_AFTER = 0.25;

/**
 * Apertura filtrata (One Euro) e "mano persa": senza mano per più di
 * LOST_AFTER secondi il valore resta congelato; quando la mano torna il
 * filtro riparte dal valore congelato, così r non salta.
 */
export class HandSignal {
  private readonly filter: OneEuroFilter;
  private lastSeen: number | null = null;
  private frozen: number | null = null;

  constructor(options: OneEuroOptions = ONE_EURO_DEFAULTS) {
    this.filter = new OneEuroFilter(options);
  }

  /** Campione: apertura misurata, o null se la mano non c'è. */
  update(a: number | null, time: number): { value: number | null; lost: boolean } {
    if (a === null) {
      const lost = this.lastSeen === null || time - this.lastSeen > LOST_AFTER;
      if (lost && this.frozen === null) this.frozen = this.filter.value;
      return { value: this.frozen ?? this.filter.value, lost };
    }
    if (this.frozen !== null) {
      // La mano è tornata: riparte dal valore congelato, poi insegue il nuovo.
      this.filter.reset(this.frozen, this.lastSeen ?? time);
      this.frozen = null;
    }
    this.lastSeen = time;
    return { value: this.filter.filter(a, time), lost: false };
  }
}
