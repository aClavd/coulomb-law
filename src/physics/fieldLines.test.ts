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

describe('passo adattivo', () => {
  // Come nella scena: semi fissi, regione ampia.
  const fixed: FieldLineOptions = { ...opts, bounds: { minX: -0.65, maxX: 0.65, minY: -0.65, maxY: 0.65 }, maxSteps: 420, startRadius: 0.02, stopRadius: 0.016, fixedSeeds: 32 };
  const adaptive: FieldLineOptions = { ...fixed, maxStep: 0.02 };
  /** Distanza di un punto da una spezzata. */
  const toPolyline = (p: { x: number; y: number }, pts: readonly { x: number; y: number }[]) => {
    let best = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!, b = pts[i]!;
      const vx = b.x - a.x, vy = b.y - a.y;
      const L2 = vx * vx + vy * vy;
      const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L2)) : 0;
      best = Math.min(best, Math.hypot(p.x - a.x - t * vx, p.y - a.y - t * vy));
    }
    return best;
  };

  for (const [name, charges] of [
    ['+2 / −2 a 10 cm', [charge(2, -0.05), charge(-2, 0.05)]],
    ['+2 / +2 a 20 cm', [charge(2, -0.1), charge(2, 0.1)]],
    ['+5 / −1 a 6 cm', [charge(5, -0.03), charge(-1, 0.03)]],
  ] as const) {
    it(`${name}: stesse linee (stessi estremi), entro 1,5 mm da quelle a passo fisso, con meno della metà dei passi`, () => {
      const a = traceFieldLines(charges, fixed);
      const b = traceFieldLines(charges, adaptive);
      expect(b.length).toBe(a.length);
      let ptsA = 0, ptsB = 0, worst = 0;
      b.forEach((line, i) => {
        const ref = a[i]!;
        expect([line.from, line.to, line.seed?.index]).toEqual([ref.from, ref.to, ref.seed?.index]);
        // Solo nella regione in cui le due linee esistono entrambe (la fissa può fermarsi prima per maxSteps).
        for (const p of line.points) if (Math.abs(p.x) < 0.3 && Math.abs(p.y) < 0.3) worst = Math.max(worst, toPolyline(p, ref.points));
        ptsA += ref.points.length;
        ptsB += line.points.length;
      });
      expect(worst).toBeLessThan(0.0015);
      expect(ptsB).toBeLessThan(ptsA / 2);
    });
  }

  it('senza maxStep il passo resta fisso (risultato identico a prima)', () => {
    const charges = [charge(2, -0.05), charge(-2, 0.05)];
    expect(traceFieldLines(charges, { ...fixed, maxStep: fixed.step })).toEqual(traceFieldLines(charges, fixed));
  });
});

describe('traceFieldLines: campo dato da chi traccia e filtro dei semi', () => {
  const o: FieldLineOptions = { ...opts, fixedSeeds: 16, maxStep: 0.02 };
  const pair = [charge(2, -0.1), charge(-2, 0.1)];

  it('con il campo di Coulomb passato come funzione: linee identiche a quelle predefinite', () => {
    const field = (x: number, y: number, out: Float64Array) => {
      const e = fieldAt(vec(x, y), pair);
      out[0] = e.x;
      out[1] = e.y;
    };
    const a = traceFieldLines(pair, o);
    const b = traceFieldLines(pair, { ...o, field });
    expect(b.length).toBe(a.length);
    b.forEach((line, i) => {
      expect([line.from, line.to, line.seed]).toEqual([a[i]!.from, a[i]!.to, a[i]!.seed]);
      line.points.forEach((p, j) => expect(distance(p, a[i]!.points[j]!)).toBeLessThan(1e-9));
    });
  });

  it('seedFilter: solo i semi scelti producono linee, uguali a quelle senza filtro', () => {
    const all = traceFieldLines(pair, o);
    const some = traceFieldLines(pair, { ...o, seedFilter: (c, k) => c === 0 && k % 4 === 0 });
    expect(some.length).toBe(4);
    for (const line of some) {
      const ref = all.find((l) => l.seed?.charge === line.seed?.charge && l.seed?.index === line.seed?.index)!;
      expect(line.points).toEqual(ref.points);
    }
  });

  it('nel campo con il ritardo le linee restano continue attraverso il guscio, e dopo il passaggio tornano quelle di Coulomb', async () => {
    const { retardedFieldInto } = await import('./retarded');
    const C = 0.35;
    const sources = [
      { q: 2e-6, traj: { x0: -0.1, moves: [] } },
      { q: -2e-6, traj: { x0: 0.1, moves: [{ t0: 0, t1: 0.5, from: 0.1, to: 0.05 }] } },
    ];
    const buf = new Float64Array(6);
    const at = (t: number) => (x: number, y: number, out: Float64Array) => {
      retardedFieldInto(sources, x, y, 0, t, C, buf);
      out[0] = buf[0]!;
      out[1] = buf[1]!;
    };
    // Durante: posizioni attuali come estremi; nessun salto tra punti consecutivi oltre il passo massimo.
    const now = [charge(2, -0.1), charge(-2, 0.075)];
    for (const line of traceFieldLines(now, { ...o, field: at(0.8) })) {
      for (let i = 2; i < line.points.length - 1; i++) expect(distance(line.points[i]!, line.points[i - 1]!)).toBeLessThan(0.0201);
    }
    // Molto dopo (il fronte è uscito dalla regione): stesse linee del campo statico con la posizione nuova.
    // Confronto con Coulomb senza il limite R_MIN (il campo con il ritardo non lo applica).
    const after = [charge(2, -0.1), charge(-2, 0.05)];
    const coulomb = (x: number, y: number, out: Float64Array) => {
      const e = fieldAt(vec(x, y), after, 0);
      out[0] = e.x;
      out[1] = e.y;
    };
    const a = traceFieldLines(after, { ...o, field: coulomb });
    const b = traceFieldLines(after, { ...o, field: at(10) });
    expect(b.length).toBe(a.length);
    b.forEach((line, i) => line.points.forEach((p, j) => expect(distance(p, a[i]!.points[j]!)).toBeLessThan(1e-9)));
  });
});
