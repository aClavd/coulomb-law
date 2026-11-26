import { describe, it, expect } from 'vitest';
import { INDUCTION_MAX, SPHERE_RADIUS, inducedForceFraction, inductionCoefficient, surfaceDensity } from './induction';
import { E_CHARGE, fromMicroCoulomb } from './constants';

const uC = fromMicroCoulomb;

describe('inductionCoefficient', () => {
  it('segni opposti: a > 0 (accumulo verso l\'altra carica); uguali: a < 0', () => {
    expect(inductionCoefficient(uC(2), uC(-2), 0.1)).toBeGreaterThan(0);
    expect(inductionCoefficient(uC(2), uC(2), 0.1)).toBeLessThan(0);
    expect(inductionCoefficient(uC(-2), uC(2), 0.1)).toBeGreaterThan(0);
  });
  it('cariche uguali in modulo: |a| ≈ 0 a 30 cm, ≈ 0,6 a 4 cm', () => {
    expect(Math.abs(inductionCoefficient(uC(2), uC(-2), 0.3))).toBeLessThan(0.015);
    expect(inductionCoefficient(uC(2), uC(-2), 0.04)).toBeCloseTo(0.574, 3);
  });
  it('a = −3 (q′/q)(R/r)²: va come 1/r² ed è proporzionale a q′/q', () => {
    const a10 = inductionCoefficient(uC(1), uC(-1), 0.1);
    expect(a10).toBeCloseTo(3 * (SPHERE_RADIUS / 0.1) ** 2, 12);
    expect(inductionCoefficient(uC(1), uC(-1), 0.05) / a10).toBeCloseTo(4, 9);
    expect(inductionCoefficient(uC(1), uC(-2), 0.1) / a10).toBeCloseTo(2, 9);
    expect(inductionCoefficient(uC(2), uC(-1), 0.1) / a10).toBeCloseTo(0.5, 9);
  });
  it('|a| resta sotto il limite: la densità è positiva ovunque', () => {
    const a = inductionCoefficient(uC(0.5), uC(-5), 0.04);
    expect(a).toBe(INDUCTION_MAX);
    for (const c of [-1, -0.5, 0, 0.5, 1]) expect(surfaceDensity(a, c)).toBeGreaterThan(0);
    expect(inductionCoefficient(uC(0.5), uC(5), 0.04)).toBe(-INDUCTION_MAX);
  });
  it('carica nulla o altra carica assente: nessuna ridistribuzione', () => {
    expect(inductionCoefficient(0, uC(2), 0.1)).toBe(0);
    expect(inductionCoefficient(uC(2), 0, 0.1)).toBe(0);
  });
  it('la carica totale si conserva: la media di 1 + a·cos θ sulla sfera è 1', () => {
    // integrale su θ con peso sin θ (area della fascia): ∫(1 + a cos θ) sin θ dθ / ∫ sin θ dθ
    const a = 0.6;
    let num = 0;
    let den = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * Math.PI;
      num += surfaceDensity(a, Math.cos(t)) * Math.sin(t);
      den += Math.sin(t);
    }
    expect(num / den).toBeCloseTo(1, 6);
  });
  it('raggio < r_min/2 (r_min = 4 cm)', () => {
    expect(SPHERE_RADIUS).toBeLessThan(0.04 / 2);
  });
});

describe('inducedForceFraction (forza in più dovuta ai dipoli indotti)', () => {
  it('cariche uguali in modulo: 4·(R/r)³, indipendente dal segno', () => {
    const r = 0.1;
    expect(inducedForceFraction(uC(2), uC(-2), r)).toBeCloseTo(4 * (SPHERE_RADIUS / r) ** 3, 15);
    expect(inducedForceFraction(uC(2), uC(2), r)).toBeCloseTo(inducedForceFraction(uC(2), uC(-2), r), 15);
  });
  it('cap. 02 (±2 µC): circa 2% a 10 cm, 0,3% a 20 cm, oltre il 30% a 4 cm', () => {
    expect(inducedForceFraction(uC(2), uC(-2), 0.1)).toBeCloseTo(0.0214, 4);
    expect(inducedForceFraction(uC(2), uC(-2), 0.2)).toBeCloseTo(0.00268, 5);
    expect(inducedForceFraction(uC(2), uC(-2), 0.04)).toBeGreaterThan(0.3);
  });
  it('cariche diverse: |q₂/q₁| + |q₁/q₂| (simmetrica nello scambio), e ∝ 1/r³', () => {
    const a = inducedForceFraction(uC(1), uC(4), 0.1);
    expect(a).toBeCloseTo(2 * (SPHERE_RADIUS / 0.1) ** 3 * (4 + 0.25), 15);
    expect(inducedForceFraction(uC(4), uC(1), 0.1)).toBeCloseTo(a, 15);
    expect(inducedForceFraction(uC(1), uC(4), 0.2)).toBeCloseTo(a / 8, 15);
  });
  it('senza una delle due cariche non è definita', () => {
    expect(inducedForceFraction(0, uC(2), 0.1)).toBeNaN();
  });
});

describe('carica elementare', () => {
  it('1 µC ≈ 6,24 × 10¹² cariche elementari (testo del cap. 01)', () => {
    expect(fromMicroCoulomb(1) / E_CHARGE).toBeCloseTo(6.2415e12, -9);
  });
});
