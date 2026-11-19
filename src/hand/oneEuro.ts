/**
 * Filtro One Euro (Casiez, Roussel, Vogel, CHI 2012): un passa-basso il cui
 * taglio sale con la velocità del segnale. Fermo: taglio basso, niente
 * tremolio; in movimento: taglio alto, poco ritardo. Modulo puro, testato.
 */
export interface OneEuroOptions {
  /** Taglio minimo (Hz): più basso = meno tremolio da fermi. */
  minCutoff: number;
  /** Quanto il taglio cresce con la velocità: più alto = meno ritardo in movimento. */
  beta: number;
  /** Taglio (Hz) del filtro sulla derivata. */
  dCutoff: number;
}

/**
 * Tarati sull'apertura normalizzata (valori ~0–1,5, velocità di pochi /s):
 * a mano ferma il tremolio si dimezza almeno, un gradino arriva al 90% entro
 * 0,3 s (gesture.test.ts). Da ritoccare con una mano vera se serve.
 */
export const ONE_EURO_DEFAULTS: OneEuroOptions = { minCutoff: 1.2, beta: 0.3, dCutoff: 1 };

const alpha = (cutoff: number, dt: number): number => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

export class OneEuroFilter {
  private x: number | null = null;
  private dx = 0;
  private t = 0;

  constructor(private readonly o: OneEuroOptions = ONE_EURO_DEFAULTS) {}

  /** Valore filtrato per il campione `value` al tempo `time` (secondi). */
  filter(value: number, time: number): number {
    if (this.x === null) {
      this.x = value;
      this.t = time;
      this.dx = 0;
      return value;
    }
    const dt = time - this.t;
    if (!(dt > 0)) return this.x;
    this.t = time;
    const dRaw = (value - this.x) / dt;
    this.dx += alpha(this.o.dCutoff, dt) * (dRaw - this.dx);
    const cutoff = this.o.minCutoff + this.o.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }

  /** Riparte da `value` (o da zero campioni se non dato). */
  reset(value: number | null = null, time = 0): void {
    this.x = value;
    this.dx = 0;
    this.t = time;
  }

  get value(): number | null {
    return this.x;
  }
}
