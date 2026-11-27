import { describe, it, expect } from 'vitest';
import { LAB, LAB_DEFAULT, chase, touch, clampCharge, coulombForceFn, distanceOf, moveAt, moveCharge, planMove, setDistance, stepFree, type LabState } from './model';

const step = (s: LabState, dt: number, hold: 0 | 1 | 2 = 0) => stepFree(s, dt, coulombForceFn(s), 0, hold);

const walls = { min: -0.12, max: 0.1 };

describe('laboratorio: vincoli', () => {
  it('una carica non scavalca l\'altra e resta a distanza ≥ rMin', () => {
    const s = moveCharge(LAB_DEFAULT, 1, 0.5);
    expect(s.x1).toBeCloseTo(LAB_DEFAULT.x2 - LAB.rMin, 12);
    const t = moveCharge(LAB_DEFAULT, 2, -1);
    expect(distanceOf(t)).toBeCloseTo(LAB.rMin, 12);
  });
  it('le cariche restano entro le pareti', () => {
    expect(moveCharge(LAB_DEFAULT, 1, -9).x1).toBe(-LAB.xMax);
    expect(moveCharge(LAB_DEFAULT, 2, 9).x2).toBe(LAB.xMax);
  });
  it('setDistance mantiene il punto medio e rispetta le pareti', () => {
    const s = setDistance({ ...LAB_DEFAULT, x1: 0.1, x2: 0.2 }, 0.06);
    expect(distanceOf(s)).toBeCloseTo(0.06, 12);
    expect((s.x1 + s.x2) / 2).toBeCloseTo(0.15, 12);
    const w = setDistance({ ...LAB_DEFAULT, x1: 0.2, x2: 0.25 }, 0.4);
    expect(w.x2).toBeLessThanOrEqual(LAB.xMax + 1e-12);
    expect(distanceOf(w)).toBeCloseTo(0.4, 12);
  });
  it('cariche arrotondate a 0,1 µC entro ±qMax', () => {
    expect(clampCharge(2.34)).toBeCloseTo(2.3, 12);
    expect(clampCharge(-12)).toBe(-LAB.qMax);
  });
});

describe('laboratorio: moto libero', () => {
  it('stesso segno: si allontanano, quantità di moto conservata (senza pareti)', () => {
    let s = { ...LAB_DEFAULT, q1: 2, q2: 2, x1: -0.05, x2: 0.05 };
    for (let i = 0; i < 10; i++) s = step(s, 1 / 60).state;
    expect(distanceOf(s)).toBeGreaterThan(0.1);
    expect(s.v1).toBeLessThan(0);
    expect(s.v2).toBeGreaterThan(0);
    expect(LAB.mass * s.v1 + LAB.mass * s.v2).toBeCloseTo(0, 9);
  });
  it('+2 e −2: si toccano a r_min, si dividono la carica (scariche) e restano ferme', () => {
    let s = { ...LAB_DEFAULT };
    let event = null;
    for (let i = 0; i < 600 && !event; i++) ({ state: s, event } = step(s, 1 / 60));
    expect(event).toBe('contact');
    expect(distanceOf(s)).toBeCloseTo(LAB.rMin, 12);
    expect([s.q1, s.q2]).toEqual([0, 0]);
    expect(s.v1).toBeCloseTo(0, 12);
    expect(s.v2).toBeCloseTo(0, 12);
    const later = step(s, 1 / 60).state;
    expect(later.x1).toBeCloseTo(s.x1, 12);
  });
  it('+3 e −1: al contatto diventano +1 e +1 e si respingono', () => {
    let s = { ...LAB_DEFAULT, q1: 3, q2: -1 };
    let event = null;
    for (let i = 0; i < 600 && !event; i++) ({ state: s, event } = step(s, 1 / 60));
    expect(event).toBe('contact');
    expect([s.q1, s.q2]).toEqual([1, 1]);
    for (let i = 0; i < 30; i++) s = step(s, 1 / 60).state;
    expect(distanceOf(s)).toBeGreaterThan(LAB.rMin + 0.01);
    expect(s.v1).toBeLessThan(0);
    expect(s.v2).toBeGreaterThan(0);
  });
  it('contatto: carica totale e quantità di moto conservate nell\'urto', () => {
    const before = { ...LAB_DEFAULT, q1: 2.1, q2: -1, x1: -0.02, x2: 0.02, v1: 0.2, v2: -0.05 };
    const after = touch(before);
    expect(after.q1 + after.q2).toBeCloseTo(before.q1 + before.q2, 9);
    expect(after.q1).toBeCloseTo(0.55, 9);
    expect(LAB.mass * (after.v1 + after.v2)).toBeCloseTo(LAB.mass * (before.v1 + before.v2), 12);
    expect(after.v1).toBe(after.v2);
  });
  it('contatto con una carica guidata (trascinata): l\'altra si ferma, quella guidata resta dov\'è', () => {
    const t = touch({ ...LAB_DEFAULT, q1: 3, q2: -1, x1: -0.02, x2: 0.019, v1: 0.1, v2: -0.1 }, 1);
    expect(t.x1).toBe(-0.02);
    expect(t.x2).toBeCloseTo(0.02, 12);
    expect(t.v2).toBe(0);
  });
  it('niente pareti: due cariche che si respingono volano via oltre il banco', () => {
    let s = { ...LAB_DEFAULT, q1: 5, q2: 5, x1: -0.02, x2: 0.02 };
    for (let i = 0; i < 600; i++) s = step(s, 1 / 60).state;
    expect(s.x1).toBeLessThan(-LAB.xMax);
    expect(s.x2).toBeGreaterThan(LAB.xMax);
    expect(s.v2).toBeGreaterThan(0);
  });
  it('una carica tenuta ferma non si muove', () => {
    let s = { ...LAB_DEFAULT, q2: 3 };
    for (let i = 0; i < 5; i++) s = step(s, 1 / 60, 1).state;
    expect(s.x1).toBe(LAB_DEFAULT.x1);
    expect(s.x2).toBeGreaterThan(LAB_DEFAULT.x2);
  });
});

describe('laboratorio: banco dallo spazio libero', () => {
  it('il trascinamento si ferma alle pareti date', () => {
    expect(moveCharge(LAB_DEFAULT, 2, 0.5, walls).x2).toBe(0.1);
    expect(moveCharge(LAB_DEFAULT, 1, -0.5, walls).x1).toBe(-0.12);
  });
  it('una carica già oltre la parete può rientrare ma non allontanarsi', () => {
    const out = { ...LAB_DEFAULT, x2: 0.2 };
    expect(moveCharge(out, 2, 0.3, walls).x2).toBe(0.2);
    expect(moveCharge(out, 2, 0.05, walls).x2).toBe(0.05);
  });
});

describe('laboratorio: moto libero in tempo mostrato', () => {
  it('rallentato di LAB.slowdown: la stessa fisica di un moto vero 50 volte più veloce', () => {
    // ±2 µC a 10 cm: F = 3,6 N, a vera = F/m = 360 m/s²; in tempo mostrato a / 50².
    const s = { ...LAB_DEFAULT, q1: 2, q2: 2, x1: -0.05, x2: 0.05 };
    const n = step(s, 1 / 60).state;
    const F = (8.9875e9 * 4e-12) / 0.01;
    const aShown = F / LAB.mass / LAB.slowdown ** 2;
    expect(n.v2).toBeCloseTo(aShown / 60, 3);
  });
  it('le forze possono dipendere dal tempo (campo con il ritardo): si usano quelle date', () => {
    const s = { ...LAB_DEFAULT, q1: 1, q2: 1, x1: -0.1, x2: 0.1 };
    const times: number[] = [];
    stepFree(s, 1 / 60, (_a, _b, t) => (times.push(t), [0, 0]), 5);
    expect(times[0]).toBe(5);
    expect(times.at(-1)).toBeCloseTo(5 + 1 / 60, 9);
  });
});

describe('laboratorio: trascinamento e slider con l\'onda', () => {
  it('chase: velocità ≤ vMax, accelerazione ≤ aMax, arriva ferma sul punto', () => {
    let p = { x: 0, v: 0 };
    let maxV = 0;
    let maxA = 0;
    for (let i = 0; i < 600; i++) {
      const n = chase(p.x, p.v, 0.2, 1 / 60, 0.28, 1.5);
      maxV = Math.max(maxV, Math.abs(n.v));
      maxA = Math.max(maxA, Math.abs(n.v - p.v) * 60);
      p = n;
    }
    expect(maxV).toBeLessThanOrEqual(0.28 + 1e-12);
    expect(maxA).toBeLessThanOrEqual(1.5 + 1e-9);
    expect(p.x).toBe(0.2);
    expect(p.v).toBe(0);
  });
  it('planMove: da ferma è lo smoothstep di 1,05 s; più lungo se servirebbe v > vMax', () => {
    const m = planMove(0, 0, 0.1, 0, 1.05, 0.28);
    expect(m.T).toBe(1.05);
    expect(moveAt(m, 0.525).x).toBeCloseTo(0.05, 12);
    expect(moveAt(m, 0.525).v).toBeCloseTo((1.5 * 0.1) / 1.05, 9);
    expect(moveAt(m, 2)).toEqual({ x: 0.1, v: 0 });
    const long = planMove(0, 0, 0.4, 0, 1.05, 0.28);
    expect(long.T).toBeGreaterThan(1.05);
    for (let k = 0; k <= 100; k++) expect(Math.abs(moveAt(long, (k / 100) * long.T).v)).toBeLessThanOrEqual(0.28 + 1e-9);
  });
  it('planMove: una carica già più veloce di vMax non allunga lo spostamento senza fine', () => {
    const m = planMove(0, 0.5, 0.1, 0, 1.05, 0.28);
    expect(m.T).toBeLessThan(5);
  });
  it('planMove: parte con la velocità che la carica ha già (niente salti)', () => {
    const m = planMove(0, 0.1, 0.05, 3, 1.05, 0.28);
    expect(moveAt(m, 3).v).toBeCloseTo(0.1, 12);
    expect(moveAt(m, 3).x).toBe(0);
  });
});
