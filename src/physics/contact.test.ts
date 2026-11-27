import { describe, expect, it } from 'vitest';
import { contact } from './contact';

describe('contatto tra sferette conduttrici uguali', () => {
  it('si dividono la carica a metà, carica totale conservata, qualsiasi coppia di segni', () => {
    for (const [a, b] of [[2, -2], [3, -1], [-4.5, 1.2], [5, 5], [0, 3], [-2, -1]]) {
      const r = contact(a!, b!, 0.01, 0, 0.01, 0);
      expect(r.q1).toBeCloseTo((a! + b!) / 2, 12);
      expect(r.q2).toBe(r.q1);
      expect(r.q1 + r.q2).toBeCloseTo(a! + b!, 12);
    }
  });
  it('+2 e −2: scariche; +3 e −1: +1 e +1', () => {
    expect(contact(2, -2, 0.01, 0, 0.01, 0)).toMatchObject({ q1: 0, q2: 0 });
    expect(contact(3, -1, 0.01, 0, 0.01, 0)).toMatchObject({ q1: 1, q2: 1 });
  });
  it('urto anelastico: quantità di moto conservata; da ferme con forze opposte, velocità zero', () => {
    const r = contact(1, -1, 0.01, 0.3, 0.02, -0.1);
    expect(0.03 * r.v).toBeCloseTo(0.01 * 0.3 + 0.02 * -0.1, 12);
    expect(contact(2, -2, 0.01, 0.16, 0.01, -0.16).v).toBe(0);
  });
});
