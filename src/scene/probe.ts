import { SPHERE_RADIUS, fieldAt, fromMicroCoulomb, length, logScale, vec, type Charge } from '../physics';
import { WORLD, screenRay, toScreen, viewNormal, type Fit, type P3, type View } from './framing';
import type { SceneState } from './state';

/**
 * Cursore "carica di prova": misura il campo E nel punto puntato.
 * Modulo puro (niente DOM, niente Three.js): è testato in probe.test.ts.
 *
 * Il punto dello schermo si proietta sul PIANO DELLE CARICHE: il piano che
 * contiene l'asse delle cariche ed è rivolto alla camera. Per la simmetria
 * assiale il campo sta in quel piano, quindi la freccia disegnata (E
 * proiettato sullo schermo) è fedele anche con la camera girata.
 */

/**
 * "E ≈ 0": rapporto di cancellazione |E_tot| / Σ|E_i| sotto questa soglia.
 * Con una carica sola il rapporto vale sempre 1 e non scatta mai; con due
 * cariche segna solo dove i contributi si annullano davvero (punto neutro).
 * Tarata perché attorno al punto neutro del cap. 02 (+2/+2 µC, 20 cm) la zona
 * sia alta ~10–15 px a 1440×900 (vedi probe.test.ts).
 */
export const CANCEL_RATIO = 0.03;

/** Freccia del campo: scala logaritmica con clamp (solo disegno, il numero è quello vero). */
export const PROBE_ARROW = { vMin: 1e3, vMax: 1e8, minLen: 12, maxLen: 40 };

export type ProbeResult =
  | {
      kind: 'field';
      /** Modulo di E (N/C), vero. */
      E: number;
      /** Verso di E sullo schermo (versore, y verso il basso) e lunghezza della freccia (px). */
      dirX: number;
      dirY: number;
      len: number;
      /** Rapporto di cancellazione |E_tot| / Σ|E_i|. */
      ratio: number;
      /** Punto misurato sul piano delle cariche (m). */
      point: P3;
    }
  | { kind: 'zero'; E: number; ratio: number; point: P3 }
  | { kind: 'inside'; charge: 1 | 2 };

/** Cariche della scena in SI, come le usa il pannello letture (la seconda solo se presente). */
export function sceneCharges(s: SceneState): Charge[] {
  const list: Charge[] = [{ q: fromMicroCoulomb(s.q1), pos: vec(s.x1, 0) }];
  if (s.q2Visible >= 0.5) list.push({ q: fromMicroCoulomb(s.q2), pos: vec(s.x2, 0) });
  return list.filter((c) => c.q !== 0);
}

/** Punto (m) del piano delle cariche sotto il punto (px CSS) dello schermo, o null. */
export function projectToChargePlane(sx: number, sy: number, fit: Fit, view: View): P3 | null {
  const { origin: o, dir: d } = screenRay(sx, sy, fit, view);
  // Normale del piano: la direzione di vista senza la componente lungo l'asse x.
  const z = viewNormal(view);
  const n: P3 = [0, z[1], z[2]];
  const nn = Math.hypot(n[1], n[2]);
  if (nn < 1e-6) return null; // camera allineata all'asse: piano indefinito
  const denom = (n[1] * d[1] + n[2] * d[2]) / nn;
  if (Math.abs(denom) < 1e-6) return null;
  const t = -((n[1] * o[1] + n[2] * o[2]) / nn) / denom;
  if (t <= 0) return null;
  return [(o[0] + d[0] * t) / WORLD, (o[1] + d[1] * t) / WORLD, (o[2] + d[2] * t) / WORLD];
}

/** Misura nel punto (px CSS) dello schermo, con lo stato e l'inquadratura mostrati. */
export function probeAt(s: SceneState, fit: Fit, view: View, sx: number, sy: number): ProbeResult | null {
  const p = projectToChargePlane(sx, sy, fit, view);
  if (!p) return null;
  // Dentro una sferetta (conduttore in equilibrio): E = 0. La sferetta c'è
  // anche se è scarica, quindi conta la geometria, non la carica.
  const spheres: [1 | 2, number][] = [[1, s.x1]];
  if (s.q2Visible >= 0.5) spheres.push([2, s.x2]);
  for (const [which, x] of spheres) {
    if (Math.hypot(p[0] - x, p[1], p[2]) < SPHERE_RADIUS) return { kind: 'inside', charge: which };
  }
  const charges = sceneCharges(s);
  const point = vec(p[0], p[1], p[2]);
  if (!charges.length) return { kind: 'zero', E: 0, ratio: 0, point: p };
  // Raggio minimo 0: le sferette sono già escluse sopra, il campo fuori è quello vero.
  const e = fieldAt(point, charges, 0);
  const E = length(e);
  let sum = 0;
  for (const c of charges) sum += length(fieldAt(point, [c], 0));
  const ratio = sum > 0 ? E / sum : 0;
  if (charges.length > 1 && ratio < CANCEL_RATIO) return { kind: 'zero', E, ratio, point: p };
  // Verso sullo schermo: proiezione di un piccolo passo lungo E.
  const h = 0.002 * WORLD;
  const a = toScreen([p[0] * WORLD, p[1] * WORLD, p[2] * WORLD], fit, view);
  const b = toScreen([p[0] * WORLD + (e.x / E) * h, p[1] * WORLD + (e.y / E) * h, p[2] * WORLD + (e.z / E) * h], fit, view);
  if (!a || !b) return null;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dn = Math.hypot(dx, dy) || 1;
  return { kind: 'field', E, dirX: dx / dn, dirY: dy / dn, len: logScale(E, PROBE_ARROW), ratio, point: p };
}
