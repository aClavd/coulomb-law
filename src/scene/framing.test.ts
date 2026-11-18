import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { INITIAL_STATE, type SceneState } from './state';
import {
  LABEL_PAD,
  LINEAR_REF_EXT,
  fitFrame,
  forceMultiple,
  formatMultiple,
  WORLD,
  arrowSpans,
  chargeRadii,
  composition,
  fitCamera,
  pairMaxForSingle,
  screenBox,
  shellRadius,
  toScreen,
  type Rect,
  type View,
} from './framing';

const pairState = (patch: Partial<SceneState> = {}): SceneState => ({
  ...INITIAL_STATE, q1: 2, q2: 2, q2Visible: 1, x1: -0.1, x2: 0.1, forces: 1, frameRef: 0.2, pairMax: 0.45, ...patch,
});
const view = (patch: Partial<View> = {}): View => ({ yaw: 6, pitch: 14, fov: 35, width: 1280, height: 720, ...patch });
const frame: Rect = { left: 456, right: 1000, top: 70, bottom: 704 };
const inside = (r: Rect, f: Rect, eps = 0.5) =>
  r.left >= f.left - eps && r.right <= f.right + eps && r.top >= f.top - eps && r.bottom <= f.bottom + eps;

describe('frecce', () => {
  it('repulsione: puntano verso l\'esterno; attrazione: verso l\'altra carica', () => {
    const [a, b] = arrowSpans(pairState(), 1);
    expect(a!.tip).toBeLessThan(a!.tail);
    expect(b!.tip).toBeGreaterThan(b!.tail);
    const [c, d] = arrowSpans(pairState({ q2: -2 }), 1);
    expect(c!.tip).toBeGreaterThan(c!.tail);
    expect(d!.tip).toBeLessThan(d!.tail);
  });
  it('la parte che sporge oltre il guscio è al massimo 1 raggio, anche con forze enormi', () => {
    for (const s of [pairState(), pairState({ q1: 5, q2: 5, x1: -0.02, x2: 0.02 }), pairState({ q2: -5, q1: 5 })]) {
      const spans = arrowSpans(s, 1);
      [s.x1, s.x2].forEach((x, i) => {
        const r = shellRadius(i ? s.q2 : s.q1);
        const far = Math.max(Math.abs(spans[i]!.tip - x * WORLD), Math.abs(spans[i]!.tail - x * WORLD));
        expect(far - r).toBeLessThanOrEqual(r + 1e-9);
      });
    }
  });
  it('partono dal centro della carica su cui agiscono', () => {
    for (const s of [pairState(), pairState({ q2: -2 })]) {
      const [a, b] = arrowSpans(s, 1);
      expect(a!.tail).toBeCloseTo(s.x1 * WORLD, 12);
      expect(b!.tail).toBeCloseTo(s.x2 * WORLD, 12);
    }
  });
  it('scala logaritmica: la parte fuori dal guscio è tra 0,25 R e 1 R', () => {
    for (const F of [pairState({ q1: 0.1, q2: 0.1, x1: -0.25, x2: 0.25 }), pairState(), pairState({ q1: 5, q2: 5, x1: -0.03, x2: 0.03 })]) {
      for (const a of arrowSpans(F, 1)) {
        const ext = Math.abs(a.tip - a.tail) - a.r;
        expect(ext).toBeGreaterThanOrEqual(0.25 * a.r - 1e-9);
        expect(ext).toBeLessThanOrEqual(a.r + 1e-9);
        expect(a.ghostAlpha).toBe(0);
      }
    }
  });
  it('attrazione: la punta non entra mai nel guscio dell\'altra carica', () => {
    for (const r of [0.2, 0.08, 0.06, 0.045]) {
      const s = pairState({ q1: 3, q2: -3, x1: -r / 2, x2: r / 2 });
      const [a, b] = arrowSpans(s, 1);
      const [r1, r2] = chargeRadii(s);
      expect(s.x2 * WORLD - a!.tip).toBeGreaterThanOrEqual(r2 + 0.04 - 1e-9);
      expect(b!.tip - s.x1 * WORLD).toBeGreaterThanOrEqual(r1 + 0.04 - 1e-9);
    }
  });
  it('scala lineare (cap. 03): la parte fuori dal guscio cresce come F, 1 : 4 : 16, fantasma a 30 cm', () => {
    const ext = (cm: number) => {
      const s = pairState({ q2: 2, x1: -cm / 200, x2: cm / 200, arrowLinear: 1 });
      const [a, b] = arrowSpans(s, 1);
      expect(Math.abs(a!.ghost - a!.tail)).toBeCloseTo(a!.r + LINEAR_REF_EXT, 12);
      expect(a!.ghostAlpha).toBe(1);
      expect(b!.tip - b!.tail).toBeCloseTo(a!.tail - a!.tip, 12); // terza legge: stessa lunghezza
      return Math.abs(a!.tip - a!.tail) - a!.r;
    };
    expect(ext(30)).toBeCloseTo(LINEAR_REF_EXT, 9);
    expect(ext(15) / ext(30)).toBeCloseTo(4, 9);
    expect(ext(7.5) / ext(30)).toBeCloseTo(16, 9);
  });
  it('compaiono crescendo dal guscio (vis), senza salti', () => {
    const [a] = arrowSpans(pairState(), 0.002);
    expect(Math.abs(a!.tip - a!.tail)).toBeCloseTo(a!.r, 2);
  });
  it('nessuna freccia senza seconda carica o con forze spente', () => {
    expect(arrowSpans(pairState(), 0)).toEqual([]);
  });
});

describe('fitCamera', () => {
  const cases: [string, SceneState, View][] = [
    ['cap. 02 +2/+2 a 20 cm, 1280×720', pairState(), view()],
    ['cap. 03 a 30 cm', pairState({ q2: -2, x1: -0.15, x2: 0.15 }), view({ yaw: 0, pitch: 12 })],
    ['cap. 03 a 7,5 cm', pairState({ q2: -2, x1: -0.0375, x2: 0.0375 }), view({ yaw: 10, pitch: 12 })],
    ['cap. 01 carica sola', { ...INITIAL_STATE, q1: 4 }, view({ yaw: 16 })],
    ['cursore: camera girata di 25°', pairState(), view({ yaw: 31, pitch: -1 })],
  ];
  for (const [name, s, v] of cases) {
    it(`${name}: cariche e frecce dentro il frame`, () => {
      const c = composition(s);
      const fit = fitCamera(c, v, frame, s.pairMax);
      expect(inside(screenBox(c.points, fit, v)!, frame)).toBe(true);
    });
  }

  it('stessa proiezione di Three.js (PerspectiveCamera + lookAt + setViewOffset)', () => {
    const s = pairState();
    const v = view();
    const c = composition(s);
    const fit = fitCamera(c, v, frame, s.pairMax);
    const cam = new THREE.PerspectiveCamera(v.fov, v.width / v.height, 0.1, 1000);
    const yaw = THREE.MathUtils.degToRad(v.yaw);
    const pitch = THREE.MathUtils.degToRad(v.pitch);
    cam.position.set(fit.cx + fit.dist * Math.cos(pitch) * Math.sin(yaw), fit.dist * Math.sin(pitch), fit.dist * Math.cos(pitch) * Math.cos(yaw));
    cam.lookAt(fit.cx, 0, 0);
    cam.setViewOffset(v.width, v.height, fit.offX, fit.offY, v.width, v.height);
    cam.updateMatrixWorld();
    for (const p of c.points) {
      const ndc = new THREE.Vector3(...p).project(cam);
      const mine = toScreen(p, fit, v)!;
      expect(((ndc.x + 1) / 2) * v.width).toBeCloseTo(mine[0], 6);
      expect(((1 - ndc.y) / 2) * v.height).toBeCloseTo(mine[1], 6);
    }
  });

  it('il frame viene riempito: la composizione tocca un lato (non è più piccola del necessario)', () => {
    const s = pairState();
    const v = view();
    const c = composition(s);
    const box = screenBox(c.points, fitCamera(c, v, frame, 1), v)!;
    const fillW = (box.right - box.left) / (frame.right - frame.left);
    const fillH = (box.bottom - box.top) / (frame.bottom - frame.top);
    expect(Math.max(fillW, fillH)).toBeGreaterThan(0.995);
  });

  it('pairMax limita la coppia su schermi larghi', () => {
    const s = pairState({ forces: 0 });
    const v = view({ width: 375, height: 812 });
    const wide: Rect = { left: 16, right: 359, top: 60, bottom: 340 };
    const c = composition(s);
    const fit = fitCamera(c, v, wide, 0.45);
    const pair = screenBox(c.pair, fit, v)!;
    expect(pair.right - pair.left).toBeLessThanOrEqual(0.45 * 375 + 0.5);
  });

  it('cariche vicine: la camera non zooma (riferimento), lontane: si allarga', () => {
    const v = view({ yaw: 0, pitch: 12 });
    const near = fitCamera(composition(pairState({ forces: 0, x1: -0.0375, x2: 0.0375 })), v, frame, 0.45);
    const ref = fitCamera(composition(pairState({ forces: 0 })), v, frame, 0.45);
    const far = fitCamera(composition(pairState({ forces: 0, x1: -0.15, x2: 0.15 })), v, frame, 0.45);
    expect(near.dist).toBeCloseTo(ref.dist, 6);
    expect(far.dist).toBeGreaterThan(ref.dist * 1.1);
  });
});

describe('carica sola (capitolo 01)', () => {
  const wide: Rect = { left: 532, right: 1124, top: 60, bottom: 888 };
  const v = view({ width: 1440, height: 900, yaw: 0, pitch: 12 });
  for (const [q, pct] of [[1, 0.225], [4, 0.25], [-2, 0.24]] as const) {
    it(`${q} µC occupa il ${pct * 100}% della larghezza`, () => {
      const s = { ...INITIAL_STATE, q1: q, frameRef: 0, pairMax: pairMaxForSingle(q, pct) };
      const c = composition(s);
      const fit = fitCamera(c, v, wide, s.pairMax);
      const r = shellRadius(q);
      const pts: [number, number, number][] = [[-r, 0, 0], [r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]];
      const box = screenBox(pts, fit, v)!;
      expect((box.right - box.left) / v.width).toBeCloseTo(pct, 2);
      expect(box.left).toBeGreaterThanOrEqual(wide.left);
      expect(box.right).toBeLessThanOrEqual(wide.right);
    });
  }
});

describe('etichette ×1 / ×4 / ×16 (cap. 03)', () => {
  it('rapporto F / F(30 cm): 1, 4, 16 dimezzando r', () => {
    const at = (cm: number) => forceMultiple(pairState({ x1: -cm / 200, x2: cm / 200 }));
    expect(at(30)).toBeCloseTo(1, 9);
    expect(at(15)).toBeCloseTo(4, 9);
    expect(at(7.5)).toBeCloseTo(16, 9);
  });
  it('formato: interi sui plateau, una cifra decimale nei passaggi', () => {
    expect(formatMultiple(1)).toBe('×1');
    expect(formatMultiple(4.02)).toBe('×4');
    expect(formatMultiple(16)).toBe('×16');
    expect(formatMultiple(2.37)).toBe('×2,4');
  });
  it('con la scala lineare lo spazio libero si restringe di LABEL_PAD per lato', () => {
    const f = fitFrame(frame, pairState({ arrowLinear: 1 }));
    expect(f.left).toBe(frame.left + LABEL_PAD);
    expect(f.right).toBe(frame.right - LABEL_PAD);
    expect(fitFrame(frame, pairState())).toEqual(frame);
  });
});

describe('raggio visivo delle cariche (sempre < r/2)', () => {
  const cases: [number, number, number][] = [
    [2, 2, 0.3], [2, 2, 0.2], [2, 2, 0.075], [2, -2, 0.075], [5, 5, 0.04], [5, -1, 0.04], [0.5, 4, 0.06],
  ];
  for (const [q1, q2, r] of cases) {
    it(`${q1}/${q2} µC a ${r * 100} cm: entrambi i raggi < r/2, gusci separati`, () => {
      const s = pairState({ q1, q2, x1: -r / 2, x2: r / 2 });
      const [r1, r2] = chargeRadii(s);
      const half = (r * WORLD) / 2;
      expect(r1).toBeLessThan(half);
      expect(r2).toBeLessThan(half);
      expect(r * WORLD - r1 - r2).toBeGreaterThanOrEqual(0.2 * r * WORLD - 1e-9);
      // lontano dal limite il raggio è quello solito (∝ ∛|q|)
      if (shellRadius(q1) < 0.8 * half) expect(r1).toBe(shellRadius(q1));
    });
  }
  it('con una carica sola il limite non vale; entra con continuità con la seconda', () => {
    const base = { ...INITIAL_STATE, q1: 4, q2: 4, x1: -0.02, x2: 0.02 };
    expect(chargeRadii({ ...base, q2Visible: 0 })[0]).toBe(shellRadius(4));
    const steps = [0, 0.25, 0.5, 0.75, 1].map((v) => chargeRadii({ ...base, q2Visible: v })[0]);
    for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeLessThanOrEqual(steps[i - 1]!);
    expect(steps[4]).toBeCloseTo(0.8 * 0.2, 12);
  });
});
