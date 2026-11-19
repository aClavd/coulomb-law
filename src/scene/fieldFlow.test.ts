import { describe, it, expect } from 'vitest';
import { FieldFlow } from './fieldFlow';

/** Coppia +2/−2 µC a 16 cm, come nel laboratorio. */
const flowFor = () => {
  const f = new FieldFlow({ perLine: 20, copies: 8 });
  f.setCharges(2, -0.08, -2, 0.08);
  return f;
};
const frame = (section: number) => ({ dt: 0, time: 0, reach: 20, ping: false, snap: true, section });

/** Massimo |z| tra le particelle accese. */
const maxZ = (f: FieldFlow) => {
  let m = 0;
  for (let i = 0; i < f.count; i++) if (f.alphas[i]! > 0.01) m = Math.max(m, Math.abs(f.positions[i * 3 + 2]!));
  return m;
};
const lit = (f: FieldFlow) => {
  let n = 0;
  for (let i = 0; i < f.count; i++) if (f.alphas[i]! > 0.01) n++;
  return n;
};

describe('FieldFlow: vista sezione', () => {
  it('campo in 3D: le copie ruotate escono dal piano z = 0', () => {
    const f = flowFor();
    f.advance(frame(0));
    expect(maxZ(f)).toBeGreaterThan(0.5);
  });
  it('sezione: restano accese solo le particelle nel piano z = 0', () => {
    const f = flowFor();
    f.advance(frame(0));
    const all = lit(f);
    f.advance(frame(1));
    expect(maxZ(f)).toBeLessThan(1e-6);
    const section = lit(f);
    expect(section).toBeGreaterThan(0);
    expect(all).toBeGreaterThan(0);
  });
  it('a metà passaggio le copie si stanno richiudendo verso il piano', () => {
    const f = flowFor();
    f.advance(frame(0));
    const z0 = maxZ(f);
    f.advance(frame(0.5));
    const zHalf = maxZ(f);
    expect(zHalf).toBeLessThan(z0);
    expect(zHalf).toBeGreaterThan(0);
  });
});

describe('FieldFlow: densità in sezione (×2,5) e budget', () => {
  const linesAt = (q: number, section: number) => {
    const f = new FieldFlow({ perLine: 4, copies: 8 });
    f.setCharges(q, -0.25, 0, 0.25); // una carica sola, così si contano le sue linee
    f.advance({ dt: 0, time: 0, reach: 100, ping: false, snap: true, section });
    return f.litLines()[0];
  };
  /** Linee nel piano in 3D: solo le copie a θ = 0 (quelle che la sezione conserva). */
  const planar3d = (q: number) => {
    const f = new FieldFlow({ perLine: 4, copies: 1 });
    f.setCharges(q, -0.25, 0, 0.25);
    f.advance({ dt: 0, time: 0, reach: 100, ping: false, snap: true, section: 0 });
    return f.litLines()[0];
  };
  it('in sezione le linee nel piano sono ×2,5 rispetto al 3D', () => {
    for (const q of [2, 4]) expect(linesAt(q, 1) / planar3d(q)).toBeCloseTo(2.5, 0);
  });
  it('e restano proporzionali a |q| fino a 5 µC (niente saturazione, niente minimo)', () => {
    const l1 = linesAt(1, 1);
    const l2 = linesAt(2, 1);
    const l4 = linesAt(4, 1);
    const l5 = linesAt(5, 1);
    expect(l2 / l1).toBeCloseTo(2, 0);
    expect(l4 / l2).toBeCloseTo(2, 0);
    expect(l5 / l1).toBeCloseTo(5, 0);
    expect(l5).toBeLessThanOrEqual(64);
  });
  it('in 3D da +1 a +4 µC le linee nel piano diventano 4 volte tante (testo del cap. 01)', () => {
    expect(planar3d(4) / planar3d(1)).toBeCloseTo(4, 0);
  });
  it('budget di CLAUDE.md: ≤ 20k particelle su desktop, ≤ 8k su mobile (con sferette e polvere)', () => {
    const desktop = new FieldFlow({ perLine: 34, copies: 8 }).count + 2 * 3000 + 320;
    const mobile = new FieldFlow({ perLine: 18, copies: 6 }).count + 2 * 1100 + 160;
    expect(desktop).toBeLessThanOrEqual(20000);
    expect(mobile).toBeLessThanOrEqual(8000);
  });
});
