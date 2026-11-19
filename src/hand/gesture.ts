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

/** Calibrazione: "apri e chiudi le dita" per CALIBRATION.seconds. */
export const CALIBRATION = { seconds: 4, minSamples: 30, minRange: 0.3, low: 0.05, high: 0.95 } as const;

export class Calibrator {
  private samples: number[] = [];
  private start: number | null = null;

  add(value: number, time: number): void {
    if (this.start === null) this.start = time;
    this.samples.push(value);
  }
  /** Avanzamento 0–1 (tempo). */
  progress(time: number): number {
    return this.start === null ? 0 : Math.min(1, (time - this.start) / CALIBRATION.seconds);
  }
  /** Risultato quando il tempo è finito; `error` se il gesto era troppo piccolo o troppo corto. */
  result(time: number): { ok: true; cal: Calibration } | { ok: false; error: 'pochi campioni' | 'intervallo stretto' } | null {
    if (this.progress(time) < 1) return null;
    if (this.samples.length < CALIBRATION.minSamples) return { ok: false, error: 'pochi campioni' };
    const min = percentile(this.samples, CALIBRATION.low);
    const max = percentile(this.samples, CALIBRATION.high);
    if (max - min < CALIBRATION.minRange) return { ok: false, error: 'intervallo stretto' };
    return { ok: true, cal: { min, max } };
  }
  reset(): void {
    this.samples = [];
    this.start = null;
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
