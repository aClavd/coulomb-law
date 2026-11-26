import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { MIN_WINDOW, WINDOW_MARGIN, dampEdge, dvOf, inFrame, stepV, uOf, windowFade, windowOf } from './flowWindow';

const flags = (K: number, on: (i: number) => boolean) => Uint8Array.from({ length: K }, (_, i) => (on(i) ? 1 : 0));

describe('finestra di una linea', () => {
  it('dal primo all\'ultimo campione dentro, più un campione per parte', () => {
    const K = 96;
    const [u0, u1] = windowOf(flags(K, (i) => i >= 20 && i <= 60))!;
    expect(u0).toBeCloseTo(19 / 95, 12);
    expect(u1).toBeCloseTo(61 / 95, 12);
  });
  it('ai capi della linea non esce da [0, 1]', () => {
    const [u0, u1] = windowOf(flags(96, (i) => i <= 50))!;
    expect(u0).toBe(0);
    const [a, b] = windowOf(flags(96, () => true))!;
    expect([a, b]).toEqual([0, 1]);
    expect(u1).toBeCloseTo(51 / 95, 12);
  });
  it('un tratto dentro, poi fuori, poi di nuovo dentro: una sola finestra che li contiene', () => {
    const [u0, u1] = windowOf(flags(96, (i) => (i >= 10 && i <= 20) || (i >= 70 && i <= 80)))!;
    expect(u0).toBeCloseTo(9 / 95, 12);
    expect(u1).toBeCloseTo(81 / 95, 12);
  });
  it('mai più stretta di MIN_WINDOW, allargata attorno al centro e dentro [0, 1]', () => {
    const [u0, u1] = windowOf(flags(96, (i) => i === 48))!;
    expect(u1 - u0).toBeCloseTo(MIN_WINDOW, 12);
    expect((u0 + u1) / 2).toBeCloseTo(48 / 95, 12);
    const [a, b] = windowOf(flags(96, (i) => i === 0))!;
    expect(a).toBe(0);
    expect(b).toBeCloseTo(MIN_WINDOW, 12);
    const [c, d] = windowOf(flags(96, (i) => i === 95))!;
    expect(d).toBeCloseTo(1, 12);
    expect(c).toBeCloseTo(1 - MIN_WINDOW, 12);
  });
  it('nessun campione dentro: nessuna finestra', () => {
    expect(windowOf(flags(96, () => false))).toBeNull();
  });
});

describe('coordinata v nella finestra', () => {
  it('finestra intera: u = v (come senza finestre)', () => {
    for (const v of [0, 0.3, 0.999]) expect(uOf(v, 0, 1)).toBe(v);
  });
  it('stessa velocità fisica in ogni finestra: lo spostamento lungo la linea non cambia', () => {
    const du = 0.013;
    for (const [u0, u1] of [[0, 1], [0.2, 0.5], [0.7, 0.82]] as const) {
      const v = 0.4;
      const moved = uOf(v + dvOf(du, u0, u1), u0, u1) - uOf(v, u0, u1);
      expect(moved).toBeCloseTo(du, 12);
    }
  });
  it('chi esce da un bordo rientra dall\'altro, v sempre in [0, 1)', () => {
    expect(stepV(0.98, 0.05)).toBeCloseTo(0.03, 12);
    expect(stepV(0.01, -0.05)).toBeCloseTo(0.96, 12);
    for (let i = 0; i < 100; i++) {
      const v = stepV(Math.random(), (Math.random() - 0.5) * 3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
  it('sfuma solo ai bordi che non sono estremi della linea', () => {
    expect(windowFade(0, 0, 1)).toBe(1);
    expect(windowFade(0.999, 0, 1)).toBe(1);
    expect(windowFade(0, 0.3, 0.6)).toBe(0);
    expect(windowFade(0.5, 0.3, 0.6)).toBe(1);
    expect(windowFade(0.999, 0, 0.6)).toBeLessThan(0.1);
  });
  it('bordi smorzati: k = 1 salta al bersaglio, k piccolo si avvicina senza superarlo', () => {
    expect(dampEdge(0.2, 0.6, 1)).toBe(0.6);
    const x = dampEdge(0.2, 0.6, 1 - Math.exp(-6 / 60));
    expect(x).toBeGreaterThan(0.2);
    expect(x).toBeLessThan(0.6);
  });
});

describe('inquadratura allargata (matrice della camera)', () => {
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 100);
  camera.position.set(0, 0, 5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
  const halfH = 5 * Math.tan(THREE.MathUtils.degToRad(35 / 2));
  const halfW = halfH * (16 / 9);
  it('dentro lo schermo e nel margine del 10% sì, oltre no', () => {
    expect(inFrame(m, 0, 0, 0)).toBe(true);
    expect(inFrame(m, halfW * 0.99, 0, 0)).toBe(true);
    expect(inFrame(m, halfW * (1 + 2 * WINDOW_MARGIN) * 0.99, 0, 0)).toBe(true);
    expect(inFrame(m, halfW * (1 + 2 * WINDOW_MARGIN) * 1.01, 0, 0)).toBe(false);
    expect(inFrame(m, 0, halfH * 1.5, 0)).toBe(false);
  });
  it('dietro la camera: no', () => {
    expect(inFrame(m, 0, 0, 10)).toBe(false);
  });
});
