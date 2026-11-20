import { describe, it, expect } from 'vitest';
import { FieldFlow, MAX_SPEED, speedAt } from './fieldFlow';
import { BUDGET, FLOW, totalPoints } from './budget';

/** Coppia +2/−2 µC a 16 cm, come nel laboratorio. */
const flowFor = () => {
  const f = new FieldFlow({ perLine: 20, copies: 8 });
  f.setCharges(2, -0.08, -2, 0.08);
  return f;
};
const frame = (section: number) => ({ dt: 0, time: 0, reach: 20, ping: 0, snap: true, section });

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
    f.advance({ dt: 0, time: 0, reach: 100, ping: 0, snap: true, section });
    return f.litLines()[0];
  };
  /** Linee nel piano in 3D: solo le copie a θ = 0 (quelle che la sezione conserva). */
  const planar3d = (q: number) => {
    const f = new FieldFlow({ perLine: 4, copies: 1 });
    f.setCharges(q, -0.25, 0, 0.25);
    f.advance({ dt: 0, time: 0, reach: 100, ping: 0, snap: true, section: 0 });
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
  it('budget di CLAUDE.md: ≤ 20k punti su desktop, ≤ 8k su mobile (sferette, campo, polvere e frecce)', () => {
    for (const p of ['desktop', 'mobile'] as const) {
      expect(totalPoints(p, new FieldFlow(FLOW[p]).count)).toBeLessThanOrEqual(BUDGET[p]);
    }
  });
  it('le scie non aggiungono punti: una particella di campo per posto', () => {
    const f = new FieldFlow(FLOW.desktop);
    expect(f.logE.length).toBe(f.count);
    expect(f.vel.length).toBe(3 * f.count);
  });
});

describe('FieldFlow: log|E| e velocità per particella (luce e scie nello shader)', () => {
  const f = flowFor();
  f.advance({ dt: 0.016, time: 0, reach: 20, ping: 0, snap: true, section: 0 });
  it('log|E| cresce verso le cariche e la velocità ha il modulo di speedAt(log|E|)', () => {
    let checked = 0;
    for (let i = 0; i < f.count; i++) {
      if (f.alphas[i]! < 0.01) continue;
      const v = Math.hypot(f.vel[i * 3]!, f.vel[i * 3 + 1]!, f.vel[i * 3 + 2]!);
      expect(v).toBeCloseTo(speedAt(f.logE[i]!), 5);
      expect(v).toBeLessThanOrEqual(MAX_SPEED + 1e-9);
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
  });
  it('vicino a una carica log|E| è più alto che lontano', () => {
    let near = -Infinity;
    let far = Infinity;
    for (let i = 0; i < f.count; i++) {
      if (f.alphas[i]! < 0.01) continue;
      const x = f.positions[i * 3]!, y = f.positions[i * 3 + 1]!, z = f.positions[i * 3 + 2]!;
      const d = Math.min(Math.hypot(x + 0.8, y, z), Math.hypot(x - 0.8, y, z)); // unità di scena (cariche a ±8 cm)
      if (d < 0.4) near = Math.max(near, f.logE[i]!);
      if (d > 3) far = Math.min(far, f.logE[i]!);
    }
    expect(near).toBeGreaterThan(far + 1);
  });
});
