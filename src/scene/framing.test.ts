import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { INITIAL_STATE, type SceneState } from './state';
import {
  ARROW_MIN_EXT,
  HEAD_ANGLE,
  HEAD_LEN,
  LINEAR_REF_EXT,
  LINEAR_REF_FORCE,
  forcesOf,
  forceMultiple,
  formatMultiple,
  WORLD,
  arrowSpans,
  chargeRadii,
  composition,
  fitCamera,
  pairMaxForSingle,
  screenBox,
  CHARGE_RADIUS,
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
  it('la parte che sporge oltre la sferetta è al massimo 0,30 unità (< 2 raggi), anche con forze enormi', () => {
    for (const s of [pairState(), pairState({ q1: 5, q2: 5, x1: -0.02, x2: 0.02 }), pairState({ q2: -5, q1: 5 })]) {
      const spans = arrowSpans(s, 1);
      [s.x1, s.x2].forEach((x, i) => {
        const far = Math.abs(spans[i]!.tip - x * WORLD);
        expect(far - CHARGE_RADIUS).toBeLessThanOrEqual(0.3 + 1e-9);
        expect(far - CHARGE_RADIUS).toBeLessThanOrEqual(2 * CHARGE_RADIUS + 1e-9);
      });
    }
  });
  it('partono dalla superficie della carica su cui agiscono, dal lato della forza', () => {
    for (const s of [pairState(), pairState({ q2: -2 }), pairState({ q1: -3, q2: 1, x1: -0.2, x2: 0.05 })]) {
      const [a, b] = arrowSpans(s, 1);
      expect(a!.center).toBeCloseTo(s.x1 * WORLD, 12);
      expect(b!.center).toBeCloseTo(s.x2 * WORLD, 12);
      for (const sp of [a!, b!]) {
        const dir = Math.sign(sp.tip - sp.center);
        expect(sp.tail).toBeCloseTo(sp.center + dir * sp.r, 12);
        expect(Math.sign(sp.tip - sp.tail)).toBe(dir);
      }
    }
  });
  it('scala logaritmica: la freccia è lunga tra 0,16 e 0,30 unità, con la punta intera', () => {
    for (const F of [pairState({ q1: 0.1, q2: 0.1, x1: -0.25, x2: 0.25 }), pairState(), pairState({ q1: 5, q2: 5, x1: -0.03, x2: 0.03 })]) {
      for (const a of arrowSpans(F, 1)) {
        const ext = Math.abs(a.tip - a.tail);
        expect(ext).toBeGreaterThanOrEqual(ARROW_MIN_EXT - 1e-9);
        expect(ext).toBeLessThanOrEqual(0.3 + 1e-9);
        expect(a.head).toBe(HEAD_LEN);
        expect(a.ghostAlpha).toBe(0);
      }
    }
  });
  it('nessuna parte della freccia sopra un conduttore: la punta a V parte oltre la superficie', () => {
    const states = [
      pairState(),
      pairState({ q2: -2 }),
      pairState({ q1: 0.1, q2: 0.1, x1: -0.25, x2: 0.25 }),
      pairState({ q2: 2, x1: -0.15, x2: 0.15, arrowLinear: 1 }), // ×1 del cap. 03: 0,08 unità
      ...[0.2, 0.08, 0.06, 0.045, 0.04].map((r) => pairState({ q1: 3, q2: -3, x1: -r / 2, x2: r / 2 })), // attrazione fino a r_min
      { ...pairState({ x1: -0.15, x2: 0.15, arrowLinear: 1 }), f1: -2 * LINEAR_REF_FORCE, f2: 0.01 * LINEAR_REF_FORCE }, // onda: F₂ quasi nulla
    ];
    for (const s of states) {
      for (const vis of [0.01, 0.3, 1]) {
        for (const a of arrowSpans(s, vis)) {
          const dir = Math.sign(a.tip - a.center);
          // Fondo della punta, misurato dal centro lungo il verso della freccia.
          const back = (a.tip - a.center) * dir - a.head * Math.cos(HEAD_ANGLE);
          expect(back).toBeGreaterThanOrEqual(a.r - 1e-9);
          expect(a.head).toBeLessThanOrEqual(HEAD_LEN);
          // Con la punta intera resta un pezzo d'asta visibile (≥ 0,04 unità).
          if (a.head === HEAD_LEN) expect(back - a.r).toBeGreaterThanOrEqual(0.04);
        }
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
      expect(Math.abs(a!.ghost - a!.tail)).toBeCloseTo(LINEAR_REF_EXT, 12);
      expect(a!.ghostAlpha).toBe(1);
      expect(b!.tip - b!.tail).toBeCloseTo(a!.tail - a!.tip, 12); // terza legge: stessa lunghezza
      return Math.abs(a!.tip - a!.tail);
    };
    expect(ext(30)).toBeCloseTo(LINEAR_REF_EXT, 9);
    expect(ext(15) / ext(30)).toBeCloseTo(4, 9);
    expect(ext(7.5) / ext(30)).toBeCloseTo(16, 9);
  });
  it('compaiono crescendo dalla superficie (vis), senza salti', () => {
    const [a] = arrowSpans(pairState(), 0.002);
    expect(Math.abs(a!.tip - a!.tail)).toBeCloseTo(0, 2);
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
  const fits = [1, 4, -2].map((q) => {
    const s = { ...INITIAL_STATE, q1: q, frameRef: 0, pairMax: pairMaxForSingle(0.24) };
    return fitCamera(composition(s), v, wide, s.pairMax);
  });
  it('la sferetta occupa il 24% della larghezza, dentro lo spazio libero', () => {
    const r = CHARGE_RADIUS;
    const pts: [number, number, number][] = [[-r, 0, 0], [r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]];
    const box = screenBox(pts, fits[0]!, v)!;
    expect((box.right - box.left) / v.width).toBeCloseTo(0.24, 2);
    expect(box.left).toBeGreaterThanOrEqual(wide.left);
    expect(box.right).toBeLessThanOrEqual(wide.right);
  });
  it('raggio fisso: cambiando q la camera non si muove', () => {
    expect(fits[1]!.dist).toBeCloseTo(fits[0]!.dist, 9);
    expect(fits[2]!.dist).toBeCloseTo(fits[0]!.dist, 9);
  });
});

describe('etichette ×1 / ×4 / ×16 (cap. 03)', () => {
  it('rapporto F / F(30 cm): 1, 4, 16 dimezzando r', () => {
    const at = (cm: number) => forceMultiple(pairState({ x1: -cm / 200, x2: cm / 200 }));
    expect(at(30)).toBeCloseTo(1, 9);
    expect(at(15)).toBeCloseTo(4, 9);
    expect(at(7.5)).toBeCloseTo(16, 9);
  });
  it('formato: interi sui plateau, una cifra decimale nei passaggi', () => {
    expect(formatMultiple('it', 1)).toBe('×1');
    expect(formatMultiple('it', 4.02)).toBe('×4');
    expect(formatMultiple('it', 16)).toBe('×16');
    expect(formatMultiple('it', 2.37)).toBe('×2,4');
    expect(formatMultiple('en', 2.37)).toBe('×2.4');
    expect(formatMultiple('en', 16)).toBe('×16');
  });
});

describe('raggio delle sferette', () => {
  it('fisso e uguale per tutte le cariche, qualunque sia q', () => {
    for (const [q1, q2] of [[0.1, 5], [2, -2], [5, 5]] as const) {
      expect(chargeRadii(pairState({ q1, q2 }))).toEqual([CHARGE_RADIUS, CHARGE_RADIUS]);
    }
  });
  it('sempre < r_min/2 (r_min = 4 cm): due sferette non si toccano mai', () => {
    expect(CHARGE_RADIUS).toBeLessThan((0.04 * WORLD) / 2);
  });
});

describe('arrowSpans e forceMultiple con le forze scritte dalla scena (campo con il ritardo)', () => {
  const s = { ...INITIAL_STATE, q1: 2, q2: 2, q2Visible: 1, x1: -0.15, x2: 0.15, forces: 1, arrowLinear: 1 };
  it('senza f1/f2: Coulomb dello stato (×1 a 30 cm)', () => {
    expect(forceMultiple(s)).toBeCloseTo(1, 6);
    expect(forcesOf(s)[0]).toBeCloseTo(-forcesOf(s)[1], 9);
  });
  it('con f1 ≠ −f2 (onda in transito) ogni freccia ha la sua lunghezza e il suo verso', () => {
    const F = LINEAR_REF_FORCE;
    const spans = arrowSpans({ ...s, f1: -2 * F, f2: F }, 1);
    const ext = spans.map((a) => Math.abs(a.tip - a.tail));
    expect(ext[0]! / ext[1]!).toBeCloseTo(2, 6);
    expect(Math.sign(spans[0]!.tip - spans[0]!.tail)).toBe(-1);
    expect(Math.sign(spans[1]!.tip - spans[1]!.tail)).toBe(1);
    expect(forceMultiple({ ...s, f1: -2 * F, f2: F })).toBeCloseTo(2, 9);
  });
});
