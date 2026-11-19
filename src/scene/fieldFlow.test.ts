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
    expect(section).toBeLessThan(all / 2);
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
