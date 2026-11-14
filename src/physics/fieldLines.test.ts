import { describe, it, expect } from 'vitest';
import {
  traceFieldLines,
  lineCount,
  _fastFieldDirection,
  _referenceFieldDirection,
  type FieldLineOptions,
} from './fieldLines';
import { fieldAt } from './field';
import type { Charge } from './coulomb';
import { vec, sub, dot, distance } from './vec';

const opts: FieldLineOptions = {
  bounds: { minX: -0.4, maxX: 0.4, minY: -0.3, maxY: 0.3 },
  step: 0.004,
  maxSteps: 600,
  startRadius: 0.012,
  stopRadius: 0.01,
  linesPerMicroC: 4,
  minLines: 4,
  maxLines: 40,
};

const charge = (uC: number, x: number, y = 0): Charge => ({ q: uC * 1e-6, pos: vec(x, y) });

describe('lineCount', () => {
  it('proporzionale a |q| entro i limiti', () => {
    expect(lineCount(2e-6, opts)).toBe(8);
    expect(lineCount(-5e-6, opts)).toBe(20);
    expect(lineCount(0.2e-6, opts)).toBe(4);
    expect(lineCount(100e-6, opts)).toBe(40);
    expect(lineCount(0, opts)).toBe(0);
  });
});

describe('traceFieldLines', () => {
  it('carica positiva isolata: linee radiali, uscenti', () => {
    const c = charge(2, 0);
    const lines = traceFieldLines([c], opts);
    expect(lines).toHaveLength(8);
    for (const l of lines) {
      expect(l.from).toBe(0);
      expect(l.to).toBeNull();
      const pts = l.points;
      for (let k = 1; k < pts.length; k++) {
        expect(distance(pts[k]!, c.pos)).toBeGreaterThan(distance(pts[k - 1]!, c.pos));
      }
    }
  });

  it('carica negativa isolata: le linee entrano nella carica', () => {
    const c = charge(-2, 0);
    const lines = traceFieldLines([c], opts);
    for (const l of lines) {
      expect(l.to).toBe(0);
      const first = l.points[0]!;
      const last = l.points[l.points.length - 1]!;
      expect(distance(last, c.pos)).toBeLessThan(distance(first, c.pos));
    }
  });

  it('dipolo: alcune linee vanno dal + al −, senza duplicati', () => {
    const charges = [charge(3, -0.08), charge(-3, 0.08)];
    const lines = traceFieldLines(charges, opts);
    const connecting = lines.filter((l) => l.from === 0 && l.to === 1);
    expect(connecting.length).toBeGreaterThan(4);
    // Senza duplicati le linee + → − non possono superare quelle uscenti dal + (12),
    // e il totale non supera la somma delle linee delle due cariche.
    expect(connecting.length).toBeLessThanOrEqual(12);
    expect(lines.length).toBeLessThan(24);
  });

  it('ogni linea è orientata nel verso del campo E', () => {
    const charges = [charge(4, -0.1, 0.02), charge(-1.5, 0.09, -0.03)];
    for (const l of traceFieldLines(charges, opts)) {
      const pts = l.points;
      // Saltiamo il primo e l'ultimo segmento (agganciati al centro delle cariche).
      for (let k = 2; k < pts.length - 2; k += 5) {
        const a = pts[k]!;
        const b = pts[k + 1]!;
        const mid = vec((a.x + b.x) / 2, (a.y + b.y) / 2);
        expect(dot(fieldAt(mid, charges), sub(b, a))).toBeGreaterThan(0);
      }
    }
  });

  it('il calcolo veloce del campo coincide con fieldAt()', () => {
    const charges = [charge(4, -0.1, 0.02), charge(-1.5, 0.09, -0.03)];
    for (const p of [vec(0, 0), vec(0.2, 0.1), vec(-0.095, 0.021), vec(0.09, -0.025), vec(-0.3, -0.2)]) {
      const fast = _fastFieldDirection(p, charges)!;
      const ref = _referenceFieldDirection(p, charges)!;
      expect(fast.x).toBeCloseTo(ref.x, 12);
      expect(fast.y).toBeCloseTo(ref.y, 12);
    }
  });

  it('carica nulla: nessuna linea', () => {
    expect(traceFieldLines([charge(0, 0)], opts)).toHaveLength(0);
  });
});
