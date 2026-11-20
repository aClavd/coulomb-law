import { describe, it, expect } from 'vitest';
import { fieldAt, fieldMagnitudeXY, forceOnTestCharge } from './field';
import { coulombForces, type Charge } from './coulomb';
import { K } from './constants';
import { vec, length } from './vec';

const charge = (q: number, x: number, y = 0, z = 0): Charge => ({ q, pos: vec(x, y, z) });

describe('fieldAt', () => {
  it('campo di una carica positiva: esce radialmente con modulo k·q/r²', () => {
    const E = fieldAt(vec(0.1, 0), [charge(1e-6, 0)]);
    expect(E.x).toBeCloseTo((K * 1e-6) / 0.01, 6);
    expect(E.y).toBe(0);
  });

  it('campo di una carica negativa: entra verso la carica', () => {
    const E = fieldAt(vec(0, 0.2), [charge(-1e-6, 0)]);
    expect(E.y).toBeLessThan(0);
    expect(E.x).toBe(0);
  });

  it('sovrapposizione: il campo totale è la somma dei campi', () => {
    const a = charge(2e-6, -0.05, 0.01);
    const b = charge(-3e-6, 0.07, -0.02, 0.03);
    const p = vec(0.01, 0.12, -0.04);
    const Ea = fieldAt(p, [a]);
    const Eb = fieldAt(p, [b]);
    const E = fieldAt(p, [a, b]);
    expect(E.x).toBeCloseTo(Ea.x + Eb.x, 6);
    expect(E.y).toBeCloseTo(Eb.y + Ea.y, 6);
    expect(E.z).toBeCloseTo(Ea.z + Eb.z, 6);
  });

  it('dipolo: nel punto medio il campo va dalla carica + alla carica −', () => {
    const E = fieldAt(vec(0, 0), [charge(1e-6, -0.1), charge(-1e-6, 0.1)]);
    expect(E.x).toBeGreaterThan(0);
    expect(E.y).toBeCloseTo(0, 12);
  });

  it('due cariche uguali: nel punto medio il campo è nullo', () => {
    const E = fieldAt(vec(0, 0), [charge(1e-6, -0.1), charge(1e-6, 0.1)]);
    expect(length(E)).toBeCloseTo(0, 6);
  });

  it('nella posizione esatta di una carica il suo contributo è ignorato (niente NaN)', () => {
    const E = fieldAt(vec(0, 0), [charge(1e-6, 0)]);
    expect(E).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('F = q·E coincide con la legge di Coulomb', () => {
    const a = charge(3e-6, 0.02, 0.01);
    const b = charge(-2e-6, -0.06, 0.05);
    const viaField = forceOnTestCharge(a.q, a.pos, [b]);
    const { onA } = coulombForces(a, b);
    expect(viaField.x).toBeCloseTo(onA.x, 10);
    expect(viaField.y).toBeCloseTo(onA.y, 10);
  });
});

describe('fieldMagnitudeXY', () => {
  it('coincide con |fieldAt| (anche con cariche fuori dal piano e dentro rMin)', () => {
    const charges: Charge[] = [
      { q: 2e-6, pos: vec(-0.05, 0) },
      { q: -3e-6, pos: vec(0.07, 0.01, 0.02) },
    ];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4;
    for (let i = 0; i < 200; i++) {
      const p = vec(rnd(), rnd());
      expect(fieldMagnitudeXY(p.x, p.y, charges)).toBeCloseTo(length(fieldAt(p, charges)), 6);
    }
    const near = vec(-0.05 + 0.001, 0);
    expect(fieldMagnitudeXY(near.x, near.y, charges)).toBeCloseTo(length(fieldAt(near, charges)), 6);
  });
});
