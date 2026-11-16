import { describe, it, expect } from 'vitest';
import { INITIAL_STATE, stateAt, dampState, stateDelta, type Keyframe } from './state';

const keys: Keyframe[] = [
  { start: 100, end: 200, patch: { q1: 4 } },
  { start: 300, end: 400, patch: { q1: -2, camYaw: 20 } },
];

describe('stateAt', () => {
  it('prima del primo keyframe resta lo stato base', () => {
    expect(stateAt(INITIAL_STATE, keys, 0)).toEqual(INITIAL_STATE);
  });
  it('tra start ed end interpola (a metà esatta per simmetria dello smoothstep)', () => {
    expect(stateAt(INITIAL_STATE, keys, 150).q1).toBeCloseTo(2.5, 12);
  });
  it('tra due keyframe tiene fermo lo stato raggiunto', () => {
    const s = stateAt(INITIAL_STATE, keys, 250);
    expect(s.q1).toBe(4);
    expect(s.camYaw).toBe(0);
  });
  it('le modifiche si accumulano e il segno passa per lo zero', () => {
    expect(stateAt(INITIAL_STATE, keys, 1000)).toMatchObject({ q1: -2, camYaw: 20, camDist: INITIAL_STATE.camDist });
    const mid = stateAt(INITIAL_STATE, keys, 350);
    expect(mid.q1).toBeCloseTo(1, 12);
  });
});

describe('dampState', () => {
  it('converge al bersaglio e non lo supera', () => {
    const target = { ...INITIAL_STATE, q1: 5 };
    let s = INITIAL_STATE;
    for (let i = 0; i < 120; i++) {
      s = dampState(s, target, 1 / 60);
      expect(s.q1).toBeLessThanOrEqual(5);
    }
    expect(stateDelta(s, target)).toBeLessThan(1e-4);
  });
  it('non dipende dal frame rate', () => {
    const target = { ...INITIAL_STATE, q1: 5 };
    let a = INITIAL_STATE;
    for (let i = 0; i < 60; i++) a = dampState(a, target, 1 / 60);
    let b = INITIAL_STATE;
    for (let i = 0; i < 30; i++) b = dampState(b, target, 1 / 30);
    expect(a.q1).toBeCloseTo(b.q1, 10);
  });
});

describe('dampState con velocità per chiave', () => {
  it('una chiave più lenta resta indietro, le altre no', () => {
    const a = { ...INITIAL_STATE, q1: 0, reach: 0 };
    const b = { ...INITIAL_STATE, q1: 1, reach: 1 };
    const s = dampState(a, b, 0.2, 6, { reach: 1.6 });
    expect(s.q1).toBeCloseTo(1 - Math.exp(-1.2), 10);
    expect(s.reach).toBeCloseTo(1 - Math.exp(-0.32), 10);
  });
});
