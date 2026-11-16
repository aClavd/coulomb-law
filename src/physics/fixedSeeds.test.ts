import { describe, it, expect } from 'vitest';
import { traceFieldLines, type FieldLineOptions } from './fieldLines';
import type { Charge } from './coulomb';
import { vec } from './vec';

const opts: FieldLineOptions = {
  bounds: { minX: -0.4, maxX: 0.4, minY: -0.4, maxY: 0.4 },
  step: 0.004,
  maxSteps: 400,
  startRadius: 0.012,
  stopRadius: 0.01,
  linesPerMicroC: 4,
  minLines: 6,
  maxLines: 40,
  fixedSeeds: 16,
};
const charge = (uC: number, x: number): Charge => ({ q: uC * 1e-6, pos: vec(x, 0) });

/** Angolo con cui la linea lascia (o raggiunge) la carica seme. */
const seedAngle = (pts: readonly { x: number; y: number }[], fromStart: boolean): number => {
  const [a, b] = fromStart ? [pts[0]!, pts[1]!] : [pts.at(-1)!, pts.at(-2)!];
  return Math.atan2(b.y - a.y, b.x - a.x);
};

describe('traceFieldLines con semi fissi', () => {
  it('stesso numero di linee qualunque sia |q|', () => {
    for (const q of [0.3, 1, 4, 20]) expect(traceFieldLines([charge(q, 0)], opts)).toHaveLength(16);
  });

  it('semi agli angoli (k + ½)/n · 2π, con indice del seme', () => {
    const lines = traceFieldLines([charge(2, 0)], opts);
    lines.forEach((l, k) => {
      expect(l.seed).toEqual({ charge: 0, index: k });
      const expected = ((k + 0.5) / 16) * Math.PI * 2;
      const a = seedAngle(l.points, true);
      expect(Math.cos(a - expected)).toBeCloseTo(1, 9);
    });
  });

  it('la geometria non dipende da q: cambia solo il verso col segno', () => {
    const a = traceFieldLines([charge(1, 0)], opts);
    const b = traceFieldLines([charge(7, 0)], opts);
    const c = traceFieldLines([charge(-3, 0)], opts);
    a.forEach((l, k) => {
      const pb = b[k]!.points;
      const pc = c[k]!.points;
      expect(pb).toHaveLength(l.points.length);
      expect(pb.at(-1)!.x).toBeCloseTo(l.points.at(-1)!.x, 12);
      // carica negativa: stessa linea percorsa al contrario (dall'infinito alla carica)
      expect(pc.at(0)!.x).toBeCloseTo(l.points.at(-1)!.x, 9);
      expect(pc.at(0)!.y).toBeCloseTo(l.points.at(-1)!.y, 9);
      expect(c[k]!.to).toBe(0);
      expect(c[k]!.from).toBeNull();
    });
  });

  it('dipolo: le linee condivise non sono duplicate e ogni seme è unico', () => {
    const lines = traceFieldLines([charge(2, -0.1), charge(-2, 0.1)], opts);
    const keys = new Set(lines.map((l) => `${l.seed!.charge}:${l.seed!.index}`));
    expect(keys.size).toBe(lines.length);
    expect(lines.filter((l) => l.from === 0 && l.to === 1).length).toBeGreaterThan(4);
    expect(lines.filter((l) => l.seed!.charge === 1 && l.from === 0)).toHaveLength(0);
  });
});
