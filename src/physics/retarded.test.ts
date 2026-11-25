import { describe, expect, it } from 'vitest';
import { K } from './constants';
import { fieldAt } from './field';
import { vec, type Vec3 } from './vec';
import {
  kinematicsAt,
  maxSpeed,
  minMoveDuration,
  radiationField,
  retardedField,
  retardedTime,
  waveEnd,
  type MovingCharge,
  type Trajectory,
} from './retarded';

// Luce rallentata come nella scena: c′ = 35 cm/s. q₂ si avvicina di 5 cm in 0,5 s (β max ≈ 0,43).
const C = 0.35;
const q = 2e-6;
const traj: Trajectory = { x0: 0.1, moves: [{ t0: 0, t1: 0.5, from: 0.1, to: 0.05 }] };
const moving: MovingCharge = { q, traj };

const rel = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / Math.hypot(b.x, b.y, b.z);

/** Flusso attraverso una sfera centrata sull'asse x (il campo ha simmetria assiale: integrale in θ). */
function fluxAxial(field: (p: Vec3) => Vec3, xc: number, R: number, n = 20000): number {
  let phi = 0;
  const dt = Math.PI / n;
  for (let i = 0; i < n; i++) {
    const th = (i + 0.5) * dt;
    const nx = Math.cos(th);
    const ny = Math.sin(th);
    const e = field(vec(xc + R * nx, R * ny, 0));
    phi += (e.x * nx + e.y * ny) * 2 * Math.PI * R * R * ny * dt;
  }
  return phi;
}

describe('kinematicsAt', () => {
  it('ferma prima e dopo, smoothstep in mezzo, velocità massima 1,5·Δ/T', () => {
    expect(kinematicsAt(traj, -1)).toEqual({ x: 0.1, v: 0, a: 0 });
    expect(kinematicsAt(traj, 0.7)).toEqual({ x: 0.05, v: 0, a: 0 });
    const mid = kinematicsAt(traj, 0.25);
    expect(mid.x).toBeCloseTo(0.075, 12);
    expect(mid.v).toBeCloseTo(-0.15, 12);
    expect(mid.a).toBeCloseTo(0, 12);
    expect(maxSpeed(traj)).toBeCloseTo(0.15, 12);
    // Durata minima per restare sotto β = 0,9 con c′ = 35 cm/s: 5 cm → 0,238 s.
    expect(minMoveDuration(0.05, C)).toBeCloseTo((1.5 * 0.05) / (0.9 * C), 12);
  });
});

describe('retardedTime', () => {
  it('risolve t − t_r = |P − x(t_r)| / c, anche dentro il guscio', () => {
    for (const [px, py, t] of [[0.2, 0.1, 0.3], [0.0, 0.15, 0.6], [0.4, -0.2, 1.2], [-0.3, 0.05, 0.9]] as const) {
      const tr = retardedTime(traj, px, py, 0, t, C);
      const x = kinematicsAt(traj, tr).x;
      expect(t - tr).toBeCloseTo(Math.hypot(px - x, py) / C, 10);
    }
  });
});

describe('retardedField (Liénard–Wiechert)', () => {
  it('fuori dal fronte: esattamente Coulomb della posizione VECCHIA', () => {
    // t = 0,3 s: il fronte è a c′·0,3 = 10,5 cm dalla posizione di partenza.
    for (const p of [vec(0.4, 0.1), vec(-0.3, 0.2), vec(0.1, 0.5), vec(0.1, 0.2, 0.1)]) {
      expect(rel(retardedField([moving], p, 0.3, C), fieldAt(p, [{ q, pos: vec(0.1, 0) }]))).toBeLessThan(1e-12);
      expect(Math.hypot(...Object.values(radiationField([moving], p, 0.3, C)))).toBe(0);
    }
  });

  it('dentro il fronte, dopo lo spostamento: esattamente Coulomb della posizione NUOVA', () => {
    // t = 1,5 s: la posizione nuova (ferma da 0,5 s) si vede entro c′·1,0 = 35 cm.
    for (const p of [vec(0.15, 0.1), vec(-0.1, 0.05), vec(0.05, 0.25), vec(0.0, 0.1, -0.1)]) {
      expect(rel(retardedField([moving], p, 1.5, C), fieldAt(p, [{ q, pos: vec(0.05, 0) }]))).toBeLessThan(1e-12);
    }
  });

  it('nel guscio c’è la radiazione: le linee piegano (il campo non punta né alla posizione vecchia né alla nuova)', () => {
    // t = 0,8 s: il guscio va da c′·0,3 ≈ 10,5 cm (dalla nuova) a c′·0,8 = 28 cm (dalla vecchia).
    const p = vec(0.05, 0.2);
    const e = retardedField([moving], p, 0.8, C);
    const rad = radiationField([moving], p, 0.8, C);
    expect(Math.hypot(rad.x, rad.y)).toBeGreaterThan(0.1 * Math.hypot(e.x, e.y));
    const ang = (v: Vec3) => Math.atan2(v.y, v.x);
    const toOld = ang(vec(p.x - 0.1, p.y));
    const toNew = ang(vec(p.x - 0.05, p.y));
    expect(Math.abs(ang(e) - toOld)).toBeGreaterThan(0.05);
    expect(Math.abs(ang(e) - toNew)).toBeGreaterThan(0.05);
  });

  it('il flusso uscente da una sfera attorno alla carica resta q/ε₀ prima, durante e dopo il passaggio del fronte', () => {
    const qOverEps = 4 * Math.PI * K * q;
    // Sfera di raggio 25 cm centrata a x = 7,5 cm: il fronte la attraversa tra ~0,5 e ~1,4 s.
    for (const t of [-0.5, 0.1, 0.25, 0.5, 0.65, 0.8, 1.0, 1.2, 2.0]) {
      const phi = fluxAxial((p) => retardedField([moving], p, t, C), 0.075, 0.25);
      expect(Math.abs(phi / qOverEps - 1)).toBeLessThan(2e-4);
    }
  });

  it('il flusso attraverso una sfera che non contiene la carica è nullo, anche mentre il guscio la attraversa', () => {
    // Sfera di raggio 8 cm centrata in (7,5; 25; 0) cm, a t = 0,7 s il guscio la taglia.
    const qOverEps = 4 * Math.PI * K * q;
    const c0 = vec(0.075, 0.25, 0);
    const R = 0.08;
    const nt = 300;
    const np = 600;
    let phi = 0;
    for (let i = 0; i < nt; i++) {
      const th = ((i + 0.5) / nt) * Math.PI;
      for (let j = 0; j < np; j++) {
        const ph = ((j + 0.5) / np) * 2 * Math.PI;
        const n = vec(Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th));
        const e = retardedField([moving], vec(c0.x + R * n.x, c0.y + R * n.y, R * n.z), 0.7, C);
        phi += (e.x * n.x + e.y * n.y + e.z * n.z) * R * R * Math.sin(th) * (Math.PI / nt) * ((2 * Math.PI) / np);
      }
    }
    expect(Math.abs(phi / qOverEps)).toBeLessThan(1e-3);
  });

  it('due cariche: una ferma (Coulomb) e una che si sposta; flusso totale q₁ + q₂', () => {
    const fixed: MovingCharge = { q: -2e-6, traj: { x0: -0.1, moves: [] } };
    const p = vec(0.2, 0.3);
    expect(rel(retardedField([fixed], p, 0.7, C), fieldAt(p, [{ q: -2e-6, pos: vec(-0.1, 0) }]))).toBeLessThan(1e-12);
    const phi = fluxAxial((pt) => retardedField([fixed, moving], pt, 0.8, C), 0, 0.3);
    expect(Math.abs(phi)).toBeLessThan(2e-4 * 4 * Math.PI * K * q);
  });

  it("perché non basta 'Coulomb dalla posizione ritardata': con v/c ≈ 0,4 sbaglia il flusso nel guscio (qui ~1%)", () => {
    const qOverEps = 4 * Math.PI * K * q;
    const approx = (p: Vec3, t: number): Vec3 => {
      const tr = retardedTime(traj, p.x, p.y, p.z, t, C);
      const x = kinematicsAt(traj, tr).x;
      const r = Math.hypot(p.x - x, p.y, p.z);
      return vec((K * q * (p.x - x)) / r ** 3, (K * q * p.y) / r ** 3, (K * q * p.z) / r ** 3);
    };
    const worst = Math.max(...[0.3, 0.5, 0.65, 0.8].map((t) => Math.abs(fluxAxial((p) => approx(p, t), 0.075, 0.25) / qOverEps - 1)));
    expect(worst).toBeGreaterThan(0.005);
  });
});

describe('waveEnd', () => {
  it('l’onda finisce quando anche il punto più lontano vede la posizione nuova', () => {
    expect(waveEnd(traj, 1.2, C)).toBeCloseTo(0.5 + 1.2 / C, 12);
    expect(waveEnd({ x0: 0, moves: [] }, 1.2, C)).toBe(-Infinity);
  });
});

describe('storia campionata (laboratorio): Hermite tra i campioni', () => {
  // Lo stesso spostamento smoothstep di sopra, campionato a 60 Hz con le velocità vere.
  const samples = [{ t: -1, x: 0.1, v: 0 }];
  for (let t = 0; t <= 0.5 + 1e-9; t += 1 / 60) {
    const k = kinematicsAt(traj, t);
    samples.push({ t, x: k.x, v: k.v });
  }
  samples.push({ t: 3, x: 0.05, v: 0 });
  const sampled = { samples };
  const movingS: MovingCharge = { q, traj: sampled };

  it('riproduce posizione e velocità dello spostamento analitico', () => {
    for (const t of [0.07, 0.2, 0.33, 0.49]) {
      const a = kinematicsAt(traj, t);
      const b = kinematicsAt(sampled, t);
      expect(Math.abs(b.x - a.x)).toBeLessThan(1e-7);
      expect(Math.abs(b.v - a.v)).toBeLessThan(1e-4);
    }
    // Prima del primo campione: ferma; dopo l'ultimo: prosegue con la sua velocità (qui 0).
    expect(kinematicsAt(sampled, -5)).toEqual({ x: 0.1, v: 0, a: 0 });
    expect(kinematicsAt(sampled, 9).x).toBe(0.05);
  });

  it('il campo coincide con quello dello spostamento analitico (anche nel guscio)', () => {
    for (const [p, t] of [[vec(0.05, 0.2), 0.8], [vec(0.2, 0.15), 0.7], [vec(-0.1, 0.1), 0.6]] as const) {
      expect(rel(retardedField([movingS], p, t, C), retardedField([moving], p, t, C))).toBeLessThan(2e-3);
    }
  });

  it('fuori e dentro il fronte: Coulomb esatto della posizione vecchia e di quella nuova', () => {
    expect(rel(retardedField([movingS], vec(0.4, 0.1), 0.3, C), fieldAt(vec(0.4, 0.1), [{ q, pos: vec(0.1, 0) }]))).toBeLessThan(1e-12);
    expect(rel(retardedField([movingS], vec(0.15, 0.1), 1.5, C), fieldAt(vec(0.15, 0.1), [{ q, pos: vec(0.05, 0) }]))).toBeLessThan(1e-12);
  });

  it('il flusso resta q/ε₀ mentre il guscio attraversa la superficie', () => {
    const qOverEps = 4 * Math.PI * K * q;
    for (const t of [0.25, 0.65, 0.8, 1.0]) {
      const phi = fluxAxial((p) => retardedField([movingS], p, t, C), 0.075, 0.25);
      expect(Math.abs(phi / qOverEps - 1)).toBeLessThan(1e-3);
    }
  });

  it('waveEnd: l’ultimo campione in moto più il tempo per arrivare a reach', () => {
    expect(waveEnd(sampled, 1.2, C)).toBeCloseTo(0.5 + 1.2 / C, 6);
    expect(waveEnd({ samples: [{ t: 0, x: 0.1, v: 0 }] }, 1.2, C)).toBe(-Infinity);
  });
});
