import { K, R_MIN } from './constants';
import { type Charge, coulombForces } from './coulomb';
import { type Vec3, ZERO, add, scale, dot, distance } from './vec';

/** Particella carica con massa (kg) e velocità (m/s). */
export interface Body extends Charge {
  readonly m: number;
  readonly vel: Vec3;
}

/** Forza risultante su ogni corpo, sommando le coppie (ogni coppia rispetta la terza legge). */
export function netForces(bodies: readonly Body[], rMin = R_MIN): Vec3[] {
  const f: Vec3[] = bodies.map(() => ZERO);
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const { onA, onB } = coulombForces(bodies[i]!, bodies[j]!, rMin);
      f[i] = add(f[i]!, onA);
      f[j] = add(f[j]!, onB);
    }
  }
  return f;
}

/**
 * Un passo di integrazione "velocity Verlet": semplice, stabile e conserva
 * bene l'energia nel tempo (molto meglio del metodo di Eulero).
 */
export function stepVerlet(bodies: readonly Body[], dt: number, rMin = R_MIN): Body[] {
  const f0 = netForces(bodies, rMin);
  const moved = bodies.map((b, i) => {
    const vHalf = add(b.vel, scale(f0[i]!, dt / (2 * b.m)));
    return { ...b, vel: vHalf, pos: add(b.pos, scale(vHalf, dt)) };
  });
  const f1 = netForces(moved, rMin);
  return moved.map((b, i) => ({ ...b, vel: add(b.vel, scale(f1[i]!, dt / (2 * b.m))) }));
}

export const momentum = (bodies: readonly Body[]): Vec3 =>
  bodies.reduce((p, b) => add(p, scale(b.vel, b.m)), ZERO);

export const kineticEnergy = (bodies: readonly Body[]): number =>
  bodies.reduce((e, b) => e + 0.5 * b.m * dot(b.vel, b.vel), 0);

/** Energia potenziale elettrica U = Σ k·qᵢ·qⱼ / rᵢⱼ (valida per r ≥ rMin). */
export function potentialEnergy(bodies: readonly Body[], rMin = R_MIN): number {
  let u = 0;
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i]!;
      const b = bodies[j]!;
      u += (K * a.q * b.q) / Math.max(distance(a.pos, b.pos), rMin);
    }
  }
  return u;
}
