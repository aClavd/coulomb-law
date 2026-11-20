import { K, R_MIN } from './constants';
import type { Charge } from './coulomb';
import { type Vec3, ZERO, add, sub, scale, length } from './vec';

/**
 * Campo elettrico (N/C) in un punto, per sovrapposizione:
 * E = Σ k·qᵢ / rᵢ² · r̂ᵢ, con r̂ᵢ che va dalla carica i verso il punto.
 *
 * Nel punto esatto in cui sta una carica il suo contributo non è definito
 * e viene ignorato; vicino alla carica la distanza è limitata a rMin.
 */
export function fieldAt(point: Vec3, charges: readonly Charge[], rMin = R_MIN): Vec3 {
  let e = ZERO;
  for (const c of charges) {
    const d = sub(point, c.pos);
    const r = length(d);
    if (r === 0) continue;
    const rEff = Math.max(r, rMin);
    e = add(e, scale(d, (K * c.q) / (rEff * rEff * r)));
  }
  return e;
}

/** Forza (N) su una carica di prova q posta in un punto: F = q·E. */
export function forceOnTestCharge(q: number, point: Vec3, sources: readonly Charge[], rMin = R_MIN): Vec3 {
  return scale(fieldAt(point, sources, rMin), q);
}

/**
 * |E| (N/C) in un punto del piano z = 0, senza allocare oggetti: stessa formula di
 * fieldAt (testata contro di essa), per i calcoli ripetuti lungo le linee.
 */
export function fieldMagnitudeXY(x: number, y: number, charges: readonly Charge[], rMin = R_MIN): number {
  let ex = 0;
  let ey = 0;
  let ez = 0;
  for (const c of charges) {
    const dx = x - c.pos.x;
    const dy = y - c.pos.y;
    const dz = -c.pos.z;
    const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (r === 0) continue;
    const rEff = r > rMin ? r : rMin;
    const s = (K * c.q) / (rEff * rEff * r);
    ex += dx * s;
    ey += dy * s;
    ez += dz * s;
  }
  return Math.hypot(ex, ey, ez);
}

