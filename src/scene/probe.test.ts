import { describe, it, expect } from 'vitest';
import { SPHERE_RADIUS, fieldAt, length, vec } from '../physics';
import { INITIAL_STATE, type SceneState } from './state';
import { WORLD, composition, fitCamera, toScreen, type Rect, type View } from './framing';
import { CANCEL_RATIO, probeAt, projectToChargePlane, sceneCharges } from './probe';

/** Stato del cap. 02, primo blocco: +2/+2 µC a 20 cm. */
const c02: SceneState = {
  ...INITIAL_STATE, q1: 2, q2: 2, q2Visible: 1, x1: -0.1, x2: 0.1, forces: 1, reach: 1,
  camYaw: 6, camPitch: 14, frameRef: 0.2, pairMax: 0.45,
};
/** Spazio libero misurato a 1440×900 (colonna fino a 500 px, pannello da 1137 px, margini 12 px). */
const frame1440: Rect = { left: 512, right: 1125, top: 59, bottom: 888 };
const view1440: View = { yaw: 6, pitch: 14, fov: 35, width: 1440, height: 900 };
const fit = fitCamera(composition(c02), view1440, frame1440, c02.pairMax);
const screen = (p: [number, number, number]) => toScreen([p[0] * WORLD, p[1] * WORLD, p[2] * WORLD], fit, view1440)!;

describe('proiezione sul piano delle cariche', () => {
  it('un punto del piano torna su sé stesso (anche con la camera girata)', () => {
    for (const v of [view1440, { ...view1440, yaw: 31, pitch: -1 }, { ...view1440, yaw: -25, pitch: 29 }]) {
      const f = fitCamera(composition(c02), v, frame1440, c02.pairMax);
      // punto sul piano: (x, y·n⊥) con n⊥ perpendicolare all'asse x e alla normale del piano
      const pitch = (v.pitch * Math.PI) / 180;
      const yaw = (v.yaw * Math.PI) / 180;
      const ny = Math.sin(pitch);
      const nz = Math.cos(pitch) * Math.cos(yaw);
      const m = Math.hypot(ny, nz);
      const inPlane: [number, number, number] = [0.04, (0.07 * nz) / m, (-0.07 * ny) / m];
      const s = toScreen([inPlane[0] * WORLD, inPlane[1] * WORLD, inPlane[2] * WORLD], f, v)!;
      const back = projectToChargePlane(s[0], s[1], f, v)!;
      for (let k = 0; k < 3; k++) expect(back[k]).toBeCloseTo(inPlane[k]!, 9);
    }
  });
});

describe('misura del campo', () => {
  it('E uguale a fieldAt nel punto proiettato, con il valore vero', () => {
    const [sx, sy] = screen([0.05, 0.08, 0]);
    const r = probeAt(c02, fit, view1440, sx, sy);
    const p = projectToChargePlane(sx, sy, fit, view1440)!;
    const e = length(fieldAt(vec(p[0], p[1], p[2]), sceneCharges(c02), 0));
    expect(r?.kind).toBe('field');
    if (r?.kind === 'field') expect(r.E).toBeCloseTo(e, 6);
  });
  it('verso: uscente da una carica positiva, entrante in una negativa', () => {
    const c = screen([-0.1, 0, 0]);
    const out = probeAt({ ...c02, q2: 0, q2Visible: 0 }, fit, view1440, c[0], c[1] - 60);
    expect(out?.kind).toBe('field');
    if (out?.kind === 'field') expect(out.dirY).toBeLessThan(-0.9); // sopra la carica +: E verso l'alto
    const inn = probeAt({ ...c02, q1: -2, q2: 0, q2Visible: 0 }, fit, view1440, c[0], c[1] - 60);
    if (inn?.kind === 'field') expect(inn.dirY).toBeGreaterThan(0.9);
  });
  it('dentro la sferetta: E = 0 (conduttore), anche se scarica', () => {
    const c = screen([0.1, 0, 0]);
    expect(probeAt(c02, fit, view1440, c[0], c[1])).toEqual({ kind: 'inside', charge: 2 });
    expect(probeAt({ ...c02, q2: 0 }, fit, view1440, c[0], c[1])).toEqual({ kind: 'inside', charge: 2 });
    // appena fuori dal guscio: il valore vero
    const edge = screen([0.1, SPHERE_RADIUS * 1.08, 0]);
    expect(probeAt(c02, fit, view1440, edge[0], edge[1])?.kind).toBe('field');
  });
  it('arrow: scala log con clamp 12–40 px', () => {
    const far = screen([0.3, 0.2, 0]);
    const near = screen([0.1, SPHERE_RADIUS * 1.1, 0]);
    const a = probeAt(c02, fit, view1440, far[0], far[1]);
    const b = probeAt(c02, fit, view1440, near[0], near[1]);
    if (a?.kind === 'field' && b?.kind === 'field') {
      expect(a.len).toBeGreaterThanOrEqual(12);
      expect(b.len).toBeLessThanOrEqual(40);
      expect(b.len).toBeGreaterThan(a.len);
    } else throw new Error('attese due misure');
  });
});

describe('E ≈ 0: rapporto di cancellazione', () => {
  it('con una carica sola non scatta mai, nemmeno lontano', () => {
    const one = { ...c02, q2: 0, q2Visible: 0 };
    for (const [sx, sy] of [[520, 70], [1120, 880], [800, 470], [1100, 100]]) {
      expect(probeAt(one, fit, view1440, sx!, sy!)?.kind).not.toBe('zero');
    }
  });
  it('cap. 02 (+2/+2 µC, 20 cm) a 1440×900: zona attorno al punto neutro di 10–15 px', () => {
    const [cx, cy] = screen([0, 0, 0]);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let dx = -40; dx <= 40; dx += 0.25) {
      for (let dy = -40; dy <= 40; dy += 0.25) {
        if (probeAt(c02, fit, view1440, cx + dx, cy + dy)?.kind !== 'zero') continue;
        minX = Math.min(minX, dx); maxX = Math.max(maxX, dx); minY = Math.min(minY, dy); maxY = Math.max(maxY, dy);
      }
    }
    const size = Math.max(maxX - minX, maxY - minY);
    expect(size).toBeGreaterThanOrEqual(10);
    expect(size).toBeLessThanOrEqual(15);
    expect(CANCEL_RATIO).toBeLessThan(0.08);
  });
});
