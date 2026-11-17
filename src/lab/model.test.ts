import { describe, it, expect } from 'vitest';
import { LAB, LAB_DEFAULT, clampCharge, distanceOf, moveCharge, setDistance, stepFree } from './model';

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
    for (let i = 0; i < 10; i++) s = stepFree(s, 1 / 60).state;
    expect(distanceOf(s)).toBeGreaterThan(0.1);
    expect(s.v1).toBeLessThan(0);
    expect(s.v2).toBeGreaterThan(0);
    expect(LAB.mass * s.v1 + LAB.mass * s.v2).toBeCloseTo(0, 9);
  });
  it('segni opposti: si avvicinano fino al contatto e il moto si ferma', () => {
    let s = { ...LAB_DEFAULT };
    let event = null;
    for (let i = 0; i < 600 && !event; i++) ({ state: s, event } = stepFree(s, 1 / 60));
    expect(event).toBe('contact');
    expect(distanceOf(s)).toBeCloseTo(LAB.rMin, 9);
    expect(s.v1).toBe(0);
  });
  it('una carica tenuta ferma non si muove', () => {
    let s = { ...LAB_DEFAULT, q2: 3 };
    for (let i = 0; i < 5; i++) s = stepFree(s, 1 / 60, 1).state;
    expect(s.x1).toBe(LAB_DEFAULT.x1);
    expect(s.x2).toBeGreaterThan(LAB_DEFAULT.x2);
  });
  it('rimbalzo sulle pareti', () => {
    let s = { ...LAB_DEFAULT, q1: 0, q2: 0, x2: 0.29, v2: 50 };
    s = stepFree(s, 1 / 30).state;
    expect(s.x2).toBeLessThanOrEqual(LAB.xMax);
    expect(s.v2).toBeLessThan(0);
  });
});

describe('laboratorio: pareti dallo spazio libero', () => {
  it('il trascinamento si ferma alle pareti date', () => {
    expect(moveCharge(LAB_DEFAULT, 2, 0.5, walls).x2).toBe(0.1);
    expect(moveCharge(LAB_DEFAULT, 1, -0.5, walls).x1).toBe(-0.12);
  });
  it('una carica già oltre la parete può rientrare ma non allontanarsi', () => {
    const out = { ...LAB_DEFAULT, x2: 0.2 };
    expect(moveCharge(out, 2, 0.3, walls).x2).toBe(0.2);
    expect(moveCharge(out, 2, 0.05, walls).x2).toBe(0.05);
  });
  it('nel moto libero si rimbalza sulle pareti date', () => {
    let s = { ...LAB_DEFAULT, q1: 0, q2: 0, x2: 0.09, v2: 50 };
    s = stepFree(s, 1 / 30, 0, walls).state;
    expect(s.x2).toBeLessThanOrEqual(walls.max);
    expect(s.v2).toBeLessThan(0);
  });
});
