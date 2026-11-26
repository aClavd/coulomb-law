import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { inFrame } from './flowWindow';
import { FieldFlow, MAX_SPEED, WORLD, clipToSpheres, flowCount, speedAt } from './fieldFlow';
import { SPHERE_RADIUS, vec } from '../physics';
import { BUDGET, FLOW, totalPoints } from './budget';

/** Coppia +2/−2 µC a 16 cm, come nel laboratorio. */
const flowFor = () => {
  const f = new FieldFlow({ perLine: 20, copies: 8 });
  f.setCharges(2, -0.08, -2, 0.08);
  return f;
};
const frame = (section: number) => ({ dt: 0, time: 0, reach: 20, ping: 0, snap: true, section });

/** Massimo |z| tra le particelle accese. */
const maxZ = (f: FieldFlow) => {
  let m = 0;
  for (let i = 0; i < f.count; i++) if (f.alphas[i]! > 0.01) m = Math.max(m, Math.abs(f.positions[i * 3 + 2]!));
  return m;
};
const lit = (f: FieldFlow) => {
  let n = 0;
  for (let i = 0; i < f.count; i++) if (f.alphas[i]! > 0.01) n++;
  return n;
};

describe('FieldFlow: vista sezione', () => {
  it('campo in 3D: le copie ruotate escono dal piano z = 0', () => {
    const f = flowFor();
    f.advance(frame(0));
    expect(maxZ(f)).toBeGreaterThan(0.5);
  });
  it('sezione: restano accese solo le particelle nel piano z = 0', () => {
    const f = flowFor();
    f.advance(frame(0));
    const all = lit(f);
    f.advance(frame(1));
    expect(maxZ(f)).toBeLessThan(1e-6);
    const section = lit(f);
    expect(section).toBeGreaterThan(0);
    expect(all).toBeGreaterThan(0);
  });
  it('a metà passaggio le copie si stanno richiudendo verso il piano', () => {
    const f = flowFor();
    f.advance(frame(0));
    const z0 = maxZ(f);
    f.advance(frame(0.5));
    const zHalf = maxZ(f);
    expect(zHalf).toBeLessThan(z0);
    expect(zHalf).toBeGreaterThan(0);
  });
});

describe('FieldFlow: densità in sezione (×2,5) e budget', () => {
  const linesAt = (q: number, section: number) => {
    const f = new FieldFlow({ perLine: 4, copies: 8 });
    f.setCharges(q, -0.25, 0, 0.25); // una carica sola, così si contano le sue linee
    f.advance({ dt: 0, time: 0, reach: 100, ping: 0, snap: true, section });
    return f.litLines()[0];
  };
  /** Linee nel piano in 3D: solo le copie a θ = 0 (quelle che la sezione conserva). */
  const planar3d = (q: number) => {
    const f = new FieldFlow({ perLine: 4, copies: 1 });
    f.setCharges(q, -0.25, 0, 0.25);
    f.advance({ dt: 0, time: 0, reach: 100, ping: 0, snap: true, section: 0 });
    return f.litLines()[0];
  };
  it('in sezione le linee nel piano sono ×2,5 rispetto al 3D', () => {
    for (const q of [2, 4]) expect(linesAt(q, 1) / planar3d(q)).toBeCloseTo(2.5, 0);
  });
  it('e restano proporzionali a |q| fino a 5 µC (niente saturazione, niente minimo)', () => {
    const l1 = linesAt(1, 1);
    const l2 = linesAt(2, 1);
    const l4 = linesAt(4, 1);
    const l5 = linesAt(5, 1);
    expect(l2 / l1).toBeCloseTo(2, 0);
    expect(l4 / l2).toBeCloseTo(2, 0);
    expect(l5 / l1).toBeCloseTo(5, 0);
    expect(l5).toBeLessThanOrEqual(64);
  });
  it('in 3D da +1 a +4 µC le linee nel piano diventano 4 volte tante (testo del cap. 01)', () => {
    expect(planar3d(4) / planar3d(1)).toBeCloseTo(4, 0);
  });
  it('budget di CLAUDE.md: ≤ 20k punti su desktop, ≤ 8k su mobile (sferette, campo, polvere e frecce)', () => {
    for (const p of ['desktop', 'mobile'] as const) {
      expect(totalPoints(p, new FieldFlow(FLOW[p]).count)).toBeLessThanOrEqual(BUDGET[p]);
    }
  });
  it('flowCount conta le particelle senza costruire la scena (Taratura): uguale a FieldFlow.count', () => {
    for (const p of ['desktop', 'mobile'] as const) expect(flowCount(FLOW[p])).toBe(new FieldFlow(FLOW[p]).count);
    expect(flowCount({ perLine: 4, copies: 1 })).toBe(new FieldFlow({ perLine: 4, copies: 1 }).count);
  });
  it('le scie non aggiungono punti: una particella di campo per posto', () => {
    const f = new FieldFlow(FLOW.desktop);
    expect(f.logE.length).toBe(f.count);
    expect(f.vel.length).toBe(3 * f.count);
  });
});

describe('FieldFlow: log|E| e velocità per particella (luce e scie nello shader)', () => {
  const f = flowFor();
  f.advance({ dt: 0.016, time: 0, reach: 20, ping: 0, snap: true, section: 0 });
  it('log|E| cresce verso le cariche e la velocità ha il modulo di speedAt(log|E|)', () => {
    let checked = 0;
    for (let i = 0; i < f.count; i++) {
      if (f.alphas[i]! < 0.01) continue;
      const v = Math.hypot(f.vel[i * 3]!, f.vel[i * 3 + 1]!, f.vel[i * 3 + 2]!);
      expect(v).toBeCloseTo(speedAt(f.logE[i]!), 5);
      expect(v).toBeLessThanOrEqual(MAX_SPEED + 1e-9);
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
  });
  it('vicino a una carica log|E| è più alto che lontano', () => {
    let near = -Infinity;
    let far = Infinity;
    for (let i = 0; i < f.count; i++) {
      if (f.alphas[i]! < 0.01) continue;
      const x = f.positions[i * 3]!, y = f.positions[i * 3 + 1]!, z = f.positions[i * 3 + 2]!;
      const d = Math.min(Math.hypot(x + 0.8, y, z), Math.hypot(x - 0.8, y, z)); // unità di scena (cariche a ±8 cm)
      if (d < 0.4) near = Math.max(near, f.logE[i]!);
      if (d > 3) far = Math.min(far, f.logE[i]!);
    }
    expect(near).toBeGreaterThan(far + 1);
  });
});

describe('FieldFlow: niente campo dentro le sferette (conduttori, E = 0)', () => {
  const R = SPHERE_RADIUS * WORLD;
  for (const [name, q2] of [['+2 / −2', -2], ['+2 / +2', 2]] as const) {
    it(`${name}: nessuna particella accesa a meno di R dal centro di una carica`, () => {
      const f = new FieldFlow({ perLine: 40, copies: 8 });
      f.setCharges(2, -0.08, q2, 0.08);
      // Più istanti: le particelle scorrono lungo tutta la linea.
      for (let k = 0; k < 20; k++) {
        f.advance({ dt: 0.05, time: k * 0.05, reach: 20, ping: 0, snap: true, section: 0 });
        let minD = Infinity;
        for (let i = 0; i < f.count; i++) {
          if (f.alphas[i]! < 0.001) continue;
          const x = f.positions[i * 3]!, y = f.positions[i * 3 + 1]!, z = f.positions[i * 3 + 2]!;
          minD = Math.min(minD, Math.hypot(x + 0.8, y, z), Math.hypot(x - 0.8, y, z));
        }
        expect(minD).toBeGreaterThanOrEqual(R - 1e-4);
      }
    });
  }
  it('clipToSpheres: la linea inizia e finisce esattamente sulla superficie', () => {
    const line = { points: [vec(0, 0), vec(0.01, 0), vec(0.03, 0), vec(0.07, 0), vec(0.09, 0), vec(0.1, 0)], from: 0, to: 1 };
    const charges = [{ q: 1e-6, pos: vec(0, 0) }, { q: -1e-6, pos: vec(0.1, 0) }];
    const out = clipToSpheres(line, charges, 0.0175).points;
    expect(out[0]!.x).toBeCloseTo(0.0175, 12);
    expect(out.at(-1)!.x).toBeCloseTo(0.1 - 0.0175, 12);
    expect(out.slice(1, -1).map((p) => p.x)).toEqual([0.03, 0.07]);
  });
});

describe('FieldFlow: particelle solo sui tratti inquadrati (flowWindow.ts)', () => {
  // Camera vicina a una carica sola (+1 µC nell'origine), come nel capitolo 01.
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 100);
  camera.position.set(0, 0.3, 1.6);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
  const visible = (f: FieldFlow) => {
    let n = 0;
    for (let i = 0; i < f.count; i++) {
      if (f.alphas[i]! < 0.003) continue;
      if (inFrame(m, f.positions[i * 3]!, f.positions[i * 3 + 1]!, f.positions[i * 3 + 2]!, 0)) n++;
    }
    return n;
  };
  const run = (windows: boolean, reach = 20, frames = 120, snap = false) => {
    const f = new FieldFlow({ perLine: 34, copies: 8 });
    f.setCharges(1, 0, 0, 0.25);
    f.setView(m);
    f.setWindows(windows);
    for (let i = 0; i < frames; i++) f.advance({ dt: snap ? 0 : 1 / 60, time: i / 60, reach, ping: 0, snap, section: 0 });
    return f;
  };
  it('nell\'inquadratura cadono molte più particelle (stesse linee, stesso numero di particelle)', () => {
    const off = visible(run(false));
    const on = visible(run(true));
    expect(off).toBeGreaterThan(0);
    expect(on).toBeGreaterThan(3 * off);
  });
  it('linee e particelle accese non cambiano: cambia solo dove stanno', () => {
    const a = run(false);
    const b = run(true);
    expect(b.litLines()[0]).toBeCloseTo(a.litLines()[0], 6);
    expect(b.count).toBe(a.count);
  });
  it('con movimento ridotto le finestre sono subito al loro posto', () => {
    const snap = visible(run(true, 20, 1, true));
    expect(snap).toBeGreaterThan(3 * visible(run(false, 20, 1, true)));
  });
  it('fronte del campo: la finestra si ferma dove il fronte non è ancora arrivato', () => {
    const f = run(true, 0.6);
    for (let i = 0; i < f.count; i++) {
      if (f.alphas[i]! < 0.003) continue;
      expect(Math.hypot(f.positions[i * 3]!, f.positions[i * 3 + 1]!, f.positions[i * 3 + 2]!)).toBeLessThan(0.6);
    }
    expect(visible(f)).toBeGreaterThan(3 * visible(run(false, 0.6)));
  });
  it('senza camera (o con le finestre spente) ogni linea è intera, come prima', () => {
    const f = new FieldFlow({ perLine: 34, copies: 8 });
    f.setCharges(1, 0, 0, 0.25);
    f.advance({ dt: 0, time: 0, reach: 20, ping: 0, snap: true, section: 0 });
    expect(f.lastWindows.slots).toBe(0);
  });
});

describe('FieldFlow: semi accesi simmetrici (asse e verticale) e copie sfasate', () => {
  /** Baricentro delle particelle accese (pesate con alpha), in frazione della loro distanza media dal centro. */
  const centroid = (f: FieldFlow, cx = 0) => {
    let w = 0, x = 0, y = 0, z = 0, d = 0;
    for (let i = 0; i < f.count; i++) {
      const a = f.alphas[i]!;
      if (a < 1e-3) continue;
      const px = f.positions[i * 3]! - cx, py = f.positions[i * 3 + 1]!, pz = f.positions[i * 3 + 2]!;
      w += a;
      x += a * px;
      y += a * py;
      z += a * pz;
      d += a * Math.hypot(px, py, pz);
    }
    return { x: x / d, y: y / d, z: z / d, w };
  };
  const single = (q: number, section: number, copies = 8) => {
    const f = new FieldFlow({ perLine: 34, copies });
    f.setCharges(q, 0, 0, 0.25);
    f.advance({ dt: 0, time: 0, reach: 100, ping: 0, snap: true, section });
    return f;
  };
  it('una carica sola: il campo acceso non pende da nessuna parte, a ogni |q|, in 3D e in sezione', () => {
    for (const q of [0.5, 1, 1.5, 2, 3, 4, 5, -1]) {
      for (const section of [0, 1]) {
        for (const copies of [8, 6]) {
          const c = centroid(single(q, section, copies));
          expect(c.w).toBeGreaterThan(0);
          expect(Math.abs(c.x)).toBeLessThan(0.03);
          expect(Math.abs(c.y)).toBeLessThan(0.03);
          expect(Math.abs(c.z)).toBeLessThan(0.03);
        }
      }
    }
  });
  it('due cariche uguali: il campo è simmetrico rispetto alla verticale in mezzo', () => {
    for (const q of [1, 2, 4]) {
      const f = new FieldFlow({ perLine: 34, copies: 8 });
      f.setCharges(q, -0.08, q, 0.08);
      f.advance({ dt: 0, time: 0, reach: 100, ping: 0, snap: true, section: 0 });
      expect(Math.abs(centroid(f).x)).toBeLessThan(0.03);
    }
  });
  it('in 3D ogni gruppo ha il suo sfasamento: nessun piano per l\'asse contiene le copie di due gruppi', () => {
    // 7 µC: tutti gli 8 gruppi del 3D accesi. Copie per anello (8·|sin α|): 1, 2, 3, 5, 6, 7, 8, 8.
    const f = single(7, 0);
    const az = new Set<number>();
    let inPlane = 0;
    for (let i = 0; i < f.count; i++) {
      if (f.alphas[i]! < 1e-3) continue;
      const y = f.positions[i * 3 + 1]!, z = f.positions[i * 3 + 2]!;
      if (Math.hypot(y, z) < 0.02) continue;
      if (Math.abs(z) < 1e-9) inPlane++;
      const a = Math.atan2(z, y);
      az.add(Math.round(((a % Math.PI) + Math.PI) % Math.PI * 1e3));
    }
    expect(az.size).toBe(1 + 2 + 3 + 5 + 6 + 7 + 8 + 8);
    expect(inPlane).toBe(0);
  });
  it('in sezione le copie si richiudono sul piano e le linee sono le stesse del 3D più quelle della sezione', () => {
    const f = single(2, 1);
    for (let i = 0; i < f.count; i++) if (f.alphas[i]! > 1e-3) expect(Math.abs(f.positions[i * 3 + 2]!)).toBeLessThan(1e-6);
    // 2 µC · 5 · 2,5 = 25 linee nel piano.
    expect(f.litLines()[0]).toBeCloseTo(25, 6);
  });
});
