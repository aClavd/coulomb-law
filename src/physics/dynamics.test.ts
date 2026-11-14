import { describe, it, expect } from 'vitest';
import { stepVerlet, momentum, kineticEnergy, potentialEnergy, type Body } from './dynamics';
import { vec, distance, length } from './vec';

const body = (uC: number, grams: number, x: number, y = 0, vx = 0, vy = 0): Body => ({
  q: uC * 1e-6,
  m: grams / 1000,
  pos: vec(x, y),
  vel: vec(vx, vy),
});

const run = (bodies: Body[], dt: number, steps: number): Body[] => {
  let b = bodies;
  for (let i = 0; i < steps; i++) b = stepVerlet(b, dt);
  return b;
};

describe('dinamica (velocity Verlet)', () => {
  it('cariche dello stesso segno si allontanano', () => {
    const start = [body(1, 10, -0.05), body(1, 10, 0.05)];
    const end = run(start, 1e-4, 200);
    expect(distance(end[0]!.pos, end[1]!.pos)).toBeGreaterThan(0.1);
  });

  it('cariche di segno opposto si avvicinano', () => {
    const start = [body(1, 10, -0.1), body(-1, 10, 0.1)];
    const end = run(start, 1e-4, 200);
    expect(distance(end[0]!.pos, end[1]!.pos)).toBeLessThan(0.2);
  });

  it('la quantità di moto totale si conserva (terza legge)', () => {
    const start = [body(3, 5, -0.06, 0.01, 0.2, 0), body(-2, 20, 0.07, -0.02, 0, 0.3)];
    const p0 = momentum(start);
    const end = run(start, 5e-5, 2000);
    const p1 = momentum(end);
    expect(length(vec(p1.x - p0.x, p1.y - p0.y))).toBeLessThan(1e-12);
  });

  it("l'energia totale si conserva (moto repulsivo)", () => {
    const start = [body(2, 10, -0.05), body(2, 10, 0.05)];
    const e0 = kineticEnergy(start) + potentialEnergy(start);
    const end = run(start, 2e-5, 5000);
    const e1 = kineticEnergy(end) + potentialEnergy(end);
    expect(Math.abs(e1 - e0) / e0).toBeLessThan(1e-4);
    // Parte dell'energia potenziale si è trasformata in cinetica.
    expect(kineticEnergy(end)).toBeGreaterThan(0.5 * e0);
  });

  it('masse diverse: la più leggera accelera di più (a = F/m)', () => {
    const end = run([body(1, 2, -0.05), body(1, 20, 0.05)], 1e-5, 10);
    expect(length(end[0]!.vel) / length(end[1]!.vel)).toBeCloseTo(10, 6);
  });
});
