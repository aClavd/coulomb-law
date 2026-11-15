import { describe, it, expect } from 'vitest';
import { traceFieldLines, revolveFieldLines, type FieldLineOptions } from './fieldLines';
import { fieldAt } from './field';
import type { Charge } from './coulomb';
import { vec, sub, dot, length, rotateAboutAxis, ZERO } from './vec';

const opts: FieldLineOptions = {
  bounds: { minX: -0.4, maxX: 0.4, minY: -0.4, maxY: 0.4 },
  step: 0.004,
  maxSteps: 600,
  startRadius: 0.012,
  stopRadius: 0.01,
  linesPerMicroC: 4,
  minLines: 6,
  maxLines: 40,
};
const charge = (uC: number, x: number): Charge => ({ q: uC * 1e-6, pos: vec(x, 0) });

describe('rotateAboutAxis', () => {
  it('ruota di 90° attorno a x: y → z', () => {
    const p = rotateAboutAxis(vec(1, 2, 0), ZERO, vec(1, 0, 0), Math.PI / 2);
    expect(p.x).toBeCloseTo(1, 12);
    expect(p.y).toBeCloseTo(0, 12);
    expect(p.z).toBeCloseTo(2, 12);
  });
  it('conserva la distanza dall\'asse e la coordinata lungo l\'asse', () => {
    const p = vec(0.3, -0.7, 0.2);
    for (const a of [0.1, 1, 2.5, 4]) {
      const r = rotateAboutAxis(p, ZERO, vec(1, 0, 0), a);
      expect(r.x).toBeCloseTo(p.x, 12);
      expect(Math.hypot(r.y, r.z)).toBeCloseTo(Math.hypot(p.y, p.z), 12);
    }
  });
});

describe('revolveFieldLines', () => {
  const cases: Record<string, Charge[]> = {
    'carica singola': [charge(3, 0)],
    dipolo: [charge(2, -0.1), charge(-2, 0.1)],
    'stesso segno': [charge(2, -0.1), charge(3, 0.1)],
  };

  for (const [name, charges] of Object.entries(cases)) {
    it(`${name}: le linee ruotate sono ancora tangenti al campo 3D`, () => {
      const lines3d = revolveFieldLines(traceFieldLines(charges, opts), 8);
      let checked = 0;
      for (const line of lines3d) {
        const pts = line.points;
        for (let i = 2; i < pts.length - 2; i += 7) {
          const a = pts[i]!;
          const b = pts[i + 1]!;
          const t = sub(b, a);
          const mid = vec((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
          const e = fieldAt(mid, charges);
          const cos = dot(t, e) / (length(t) * length(e));
          expect(cos).toBeGreaterThan(0.995); // stessa direzione e stesso verso di E
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(100);
    });
  }

  it('produce linee fuori dal piano z = 0, ma una sola copia per la linea sull\'asse', () => {
    const plane = traceFieldLines([charge(3, 0)], opts);
    const lines3d = revolveFieldLines(plane, 8);
    expect(lines3d.length).toBeGreaterThan(plane.length * 3);
    expect(lines3d.some((l) => Math.abs(l.points.at(-1)!.z) > 0.05)).toBe(true);
    const onAxis = lines3d.filter((l) => {
      const p = l.points.at(-1)!;
      return Math.hypot(p.y, p.z) < 1e-9;
    });
    expect(onAxis.length).toBe(2); // verso +x e verso −x, non duplicate
  });
});
