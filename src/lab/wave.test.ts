import { describe, expect, it } from 'vitest';
import { K, fromMicroCoulomb } from '../physics';
import { LabWave } from './wave';

const C0 = 0.35;
const coulomb1 = (q1: number, q2: number, x1: number, x2: number) => {
  const d = x1 - x2;
  return (K * fromMicroCoulomb(q1) * fromMicroCoulomb(q2) * Math.sign(d)) / (d * d);
};

/** Carica 2 spostata da x a x + dx con velocità costante (rampa morbida agli estremi) tra t0 e t1, un campione ogni 1/60 s. */
function drive(w: LabWave, x1: number, x2: number, dx: number, t0: number, t1: number, until: number): number {
  const T = t1 - t0;
  let t = t0;
  for (; t <= until + 1e-9; t += 1 / 60) {
    const u = Math.min(1, Math.max(0, (t - t0) / T));
    const x = x2 + dx * u * u * (3 - 2 * u);
    const v = u > 0 && u < 1 ? (dx * 6 * u * (1 - u)) / T : 0;
    w.record(t, x1, 0, x, v);
    w.update(t, 1 / 60, 1.2);
  }
  return t;
}

describe('onda del laboratorio', () => {
  it('cariche ferme: forze di Coulomb esatte, uguali e opposte', () => {
    const w = new LabWave(C0, 0.8);
    w.reset(0, -0.08, 0.08);
    const [f1, f2] = w.forces(2, -2, -0.08, 0.08, 3);
    expect(f1).toBeCloseTo(coulomb1(2, -2, -0.08, 0.08), 9);
    expect(f2).toBeCloseTo(-f1, 9);
  });

  it('la carica 2 si sposta: la 1 sente la forza vecchia finché non arriva il fronte, poi quella nuova', () => {
    const w = new LabWave(C0, 0.8);
    w.reset(0, -0.1, 0.1);
    // 2 si allontana di 5 cm tra t = 0 e 0,5 s (v ≤ 0,15 m/s < 0,8·c′).
    drive(w, -0.1, 0.1, 0.05, 0, 0.5, 0.3);
    // A t = 0,3 s il fronte partito a t = 0 ha fatto 10,5 cm: non è ancora arrivato a 1 (a 20 cm).
    const [early] = w.forces(1, 1, -0.1, 0.1 + 0.05 * 0.648, 0.3);
    expect(early).toBeCloseTo(coulomb1(1, 1, -0.1, 0.1), 9);
    // Molto dopo (ultimo movimento a 0,5 s, distanza 25 cm → 0,71 s di viaggio): Coulomb nella posizione nuova.
    drive(w, -0.1, 0.1, 0.05, 0, 0.5, 2);
    const [late, l2] = w.forces(1, 1, -0.1, 0.15, 2);
    expect(late).toBeCloseTo(coulomb1(1, 1, -0.1, 0.15), 9);
    expect(l2).toBeCloseTo(-late, 9);
  });

  it('in transito F₁ + F₂ ≠ 0 (la quantità di moto mancante è nel campo)', () => {
    const w = new LabWave(C0, 0.8);
    w.reset(0, -0.1, 0.1);
    drive(w, -0.1, 0.1, 0.05, 0, 0.5, 0.4);
    const [f1, f2] = w.forces(1, 1, -0.1, 0.15, 0.4);
    expect(Math.abs(f1 + f2)).toBeGreaterThan(0.01 * Math.abs(f2));
  });

  it('troppo veloce: c′ efficace sale con continuità, poi torna a c′ quando la storia veloce è uscita dalla scena', () => {
    const w = new LabWave(C0, 0.8);
    w.reset(0, -0.1, 0.1);
    let prev = w.c;
    let maxJump = 0;
    let fastSeen = false;
    let peak = 0;
    let t = 0;
    // 2 accelera fino a 0,5 m/s (> 0,8·c′ = 0,28) e poi si ferma.
    let x = 0.1;
    let v = 0;
    for (; t < 1.5; t += 1 / 60) {
      v = t < 0.8 ? 0.5 * (t / 0.8) : Math.max(0, 0.5 - (t - 0.8) * 1.5);
      x += v / 60;
      w.record(t, -0.1, 0, x, v);
      const r = w.update(t, 1 / 60, 1.2);
      fastSeen ||= r.fast;
      // Sempre valido: |v| < c.
      expect(v).toBeLessThan(w.c);
      maxJump = Math.max(maxJump, Math.abs(Math.log(w.c / prev)));
      peak = Math.max(peak, w.c);
      prev = w.c;
    }
    expect(fastSeen).toBe(true);
    // Durante la corsa veloce c′ efficace va verso il valore grande (onda in dissolvenza).
    expect(peak).toBeGreaterThan(100 * C0);
    // Nessun salto: la rampa in scala logaritmica (τ = 0,3 s verso 1000·c′) fa al massimo ×1,46 in un frame.
    expect(maxJump).toBeLessThan(Math.log(1.5));
    // Ferma: dopo che la storia veloce è uscita (1,2 m / c′ ≈ 3,4 s) torna a c′.
    for (; t < 9; t += 1 / 60) {
      w.record(t, -0.1, 0, x, 0);
      w.update(t, 1 / 60, 1.2);
    }
    expect(w.c).toBeCloseTo(C0, 6);
  });

  it('la storia resta corta: solo quello che può ancora arrivare nella scena', () => {
    const w = new LabWave(C0, 0.8);
    w.reset(0, -0.1, 0.1);
    for (let t = 0; t < 30; t += 1 / 60) {
      w.record(t, -0.1, 0, 0.1 + 0.01 * Math.sin(t), 0.01 * Math.cos(t));
      w.update(t, 1 / 60, 1.2);
    }
    // 1,2 m / 0,35 m/s ≈ 3,4 s + 0,1 s di margine: ~210 campioni per carica.
    expect(w.size).toBeLessThan(2 * 220);
  });

  it('senza movimenti nella storia l\'onda non è attiva', () => {
    const w = new LabWave(C0, 0.8);
    w.reset(0, -0.1, 0.1);
    let r = { active: true, fast: true };
    for (let t = 0; t < 1; t += 1 / 60) {
      w.record(t, -0.1, 0, 0.1, 0);
      r = w.update(t, 1 / 60, 1.2);
    }
    expect(r).toEqual({ active: false, fast: false });
  });
});
