import { describe, it, expect } from 'vitest';
import { coulombForces, coulombScalar, type Charge } from './coulomb';
import { K, R_MIN, fromMicroCoulomb } from './constants';
import { vec, dot, sub, length, add } from './vec';

const uC = fromMicroCoulomb;
const charge = (q: number, x: number, y = 0, z = 0): Charge => ({ q, pos: vec(x, y, z) });

describe('coulombForces', () => {
  it('cariche dello stesso segno si respingono', () => {
    for (const s of [1, -1]) {
      const a = charge(s * uC(2), 0);
      const b = charge(s * uC(3), 0.1);
      const { onA, onB, repulsive } = coulombForces(a, b);
      expect(repulsive).toBe(true);
      // La forza su A punta lontano da B (verso −x), quella su B lontano da A (verso +x).
      expect(onA.x).toBeLessThan(0);
      expect(onB.x).toBeGreaterThan(0);
      expect(dot(onA, sub(a.pos, b.pos))).toBeGreaterThan(0);
    }
  });

  it('cariche di segno opposto si attraggono', () => {
    const a = charge(uC(2), 0);
    const b = charge(uC(-3), 0.1);
    const { onA, onB, repulsive } = coulombForces(a, b);
    expect(repulsive).toBe(false);
    expect(onA.x).toBeGreaterThan(0); // A tirata verso B
    expect(onB.x).toBeLessThan(0); // B tirata verso A
  });

  it('raddoppiare r divide F per 4', () => {
    const f1 = coulombForces(charge(uC(1), 0), charge(uC(1), 0.1)).magnitude;
    const f2 = coulombForces(charge(uC(1), 0), charge(uC(1), 0.2)).magnitude;
    expect(f1 / f2).toBeCloseTo(4, 10);
  });

  it('forze uguali in modulo e opposte in verso (terza legge di Newton)', () => {
    const a = charge(uC(5), 0.03, -0.07, 0.02);
    const b = charge(uC(-1.5), -0.04, 0.11, -0.05);
    const { onA, onB, magnitude } = coulombForces(a, b);
    expect(length(onA)).toBeCloseTo(magnitude, 12);
    expect(length(onB)).toBeCloseTo(magnitude, 12);
    const sum = add(onA, onB);
    expect(sum.x).toBe(0);
    expect(sum.y).toBe(0);
    expect(sum.z).toBe(0);
    // Scambiare A e B dà gli stessi vettori scambiati.
    const swapped = coulombForces(b, a);
    expect(swapped.onA.x).toBeCloseTo(onB.x, 15);
    expect(swapped.onA.y).toBeCloseTo(onB.y, 15);
    expect(swapped.onA.z).toBeCloseTo(onB.z, 15);
  });

  it('la forza è diretta lungo la congiungente delle cariche', () => {
    const a = charge(uC(1), 0, 0);
    const b = charge(uC(1), 0.03, 0.04); // r = 5 cm
    const { onA, r } = coulombForces(a, b);
    expect(r).toBeCloseTo(0.05, 12);
    // onA ∥ (A − B): il prodotto vettoriale (componente z in 2D) è nullo.
    const d = sub(a.pos, b.pos);
    expect(onA.x * d.y - onA.y * d.x).toBeCloseTo(0, 12);
  });

  it('valore di riferimento: 1 µC e 1 µC a 1 m → 8,9875 × 10⁻³ N', () => {
    const { magnitude } = coulombForces(charge(uC(1), 0), charge(uC(1), 1));
    expect(magnitude).toBeCloseTo(8.9875e-3, 12);
  });

  it('valore di riferimento: 1 µC e 1 µC a 10 cm → circa 0,899 N', () => {
    const { magnitude } = coulombForces(charge(uC(1), 0), charge(uC(1), 0.1));
    expect(magnitude).toBeCloseTo(0.89875, 10);
  });

  it('una carica nulla non produce forza', () => {
    const { magnitude, repulsive } = coulombForces(charge(0, 0), charge(uC(4), 0.1));
    expect(magnitude).toBe(0);
    expect(repulsive).toBe(false);
  });
});

describe('distanza minima (singolarità r → 0)', () => {
  it('sotto R_MIN la forza resta finita e pari a quella a R_MIN', () => {
    const atMin = coulombForces(charge(uC(1), 0), charge(uC(1), R_MIN)).magnitude;
    const closer = coulombForces(charge(uC(1), 0), charge(uC(1), R_MIN / 100));
    expect(Number.isFinite(closer.magnitude)).toBe(true);
    expect(closer.magnitude).toBeCloseTo(atMin, 12);
    expect(closer.rEffective).toBe(R_MIN);
    expect(closer.r).toBeCloseTo(R_MIN / 100, 15);
  });

  it('cariche sovrapposte: nessun NaN, forze ancora opposte', () => {
    const { onA, onB, magnitude } = coulombForces(charge(uC(1), 0.2, 0.2), charge(uC(1), 0.2, 0.2));
    for (const v of [onA.x, onA.y, onA.z, onB.x, onB.y, onB.z, magnitude]) {
      expect(Number.isNaN(v)).toBe(false);
    }
    expect(magnitude).toBeCloseTo((K * 1e-12) / (R_MIN * R_MIN), 10);
    expect(onA.x).toBe(-onB.x);
  });

  it('coulombScalar ha il segno giusto', () => {
    expect(coulombScalar(1e-6, 1e-6, 0.1)).toBeGreaterThan(0);
    expect(coulombScalar(1e-6, -1e-6, 0.1)).toBeLessThan(0);
  });
});
