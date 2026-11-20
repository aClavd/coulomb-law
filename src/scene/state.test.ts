import { describe, it, expect } from 'vitest';
import { DUST_AMPLITUDE, DUST_MAX_SPEED, INITIAL_STATE, collapseScroll, PLATEAU, dustOffset, plateauKeyframes, plateauSpaces, stateAt, dampState, stateDelta, type BlockSpan, type Keyframe } from './state';

const keys: Keyframe[] = [
  { start: 100, end: 200, patch: { q1: 4 } },
  { start: 300, end: 400, patch: { q1: -2, camYaw: 20 } },
];

describe('stateAt', () => {
  it('prima del primo keyframe resta lo stato base', () => {
    expect(stateAt(INITIAL_STATE, keys, 0)).toEqual(INITIAL_STATE);
  });
  it('tra start ed end interpola (a metà esatta per simmetria dello smoothstep)', () => {
    expect(stateAt(INITIAL_STATE, keys, 150).q1).toBeCloseTo(2.5, 12);
  });
  it('tra due keyframe tiene fermo lo stato raggiunto', () => {
    const s = stateAt(INITIAL_STATE, keys, 250);
    expect(s.q1).toBe(4);
    expect(s.camYaw).toBe(0);
  });
  it('le modifiche si accumulano e il segno passa per lo zero', () => {
    expect(stateAt(INITIAL_STATE, keys, 1000)).toMatchObject({ q1: -2, camYaw: 20, camPitch: INITIAL_STATE.camPitch });
    const mid = stateAt(INITIAL_STATE, keys, 350);
    expect(mid.q1).toBeCloseTo(1, 12);
  });
});

describe('dampState', () => {
  it('converge al bersaglio e non lo supera', () => {
    const target = { ...INITIAL_STATE, q1: 5 };
    let s = INITIAL_STATE;
    for (let i = 0; i < 120; i++) {
      s = dampState(s, target, 1 / 60);
      expect(s.q1).toBeLessThanOrEqual(5);
    }
    expect(stateDelta(s, target)).toBeLessThan(1e-4);
  });
  it('non dipende dal frame rate', () => {
    const target = { ...INITIAL_STATE, q1: 5 };
    let a = INITIAL_STATE;
    for (let i = 0; i < 60; i++) a = dampState(a, target, 1 / 60);
    let b = INITIAL_STATE;
    for (let i = 0; i < 30; i++) b = dampState(b, target, 1 / 30);
    expect(a.q1).toBeCloseTo(b.q1, 10);
  });
});

describe('dampState con velocità per chiave', () => {
  it('una chiave più lenta resta indietro, le altre no', () => {
    const a = { ...INITIAL_STATE, q1: 0, reach: 0 };
    const b = { ...INITIAL_STATE, q1: 1, reach: 1 };
    const s = dampState(a, b, 0.2, 6, { reach: 1.6 });
    expect(s.q1).toBeCloseTo(1 - Math.exp(-1.2), 10);
    expect(s.reach).toBeCloseTo(1 - Math.exp(-0.32), 10);
  });
});

describe('plateauKeyframes', () => {
  const vh = 900;
  // Tre blocchi di testo alti 300 px, uno per schermata (contenuto centrato).
  const blocks: BlockSpan[] = [
    { top: 1200, bottom: 1500, patch: { q1: 1, reach: 1 } },
    { top: 2100, bottom: 2400, patch: { q1: 4 } },
    { top: 3000, bottom: 3300, patch: { q1: -2, q2: 2 } },
  ];
  const keys = plateauKeyframes(blocks, vh);
  const expected = [
    { ...INITIAL_STATE, q1: 1, reach: 1 },
    { ...INITIAL_STATE, q1: 4, reach: 1 },
    { ...INITIAL_STATE, q1: -2, q2: 2, reach: 1 },
  ];
  /** Estremi dello scroll in cui il blocco tocca la banda 30%–70% della finestra. */
  const band = (b: BlockSpan) => [b.top - PLATEAU.enter * vh, b.bottom - PLATEAU.leave * vh] as const;

  it('finché un blocco è nella banda di lettura lo stato resta fermo sul suo valore', () => {
    blocks.forEach((b, i) => {
      const [from, to] = band(b);
      for (let y = from; y <= to; y += (to - from) / 20) {
        expect(stateAt(INITIAL_STATE, keys, y)).toEqual(expected[i]);
      }
    });
  });

  it('le transizioni avvengono solo nello spazio tra due blocchi', () => {
    for (let i = 1; i < blocks.length; i++) {
      const leavePrev = band(blocks[i - 1]!)[1];
      const enterNext = band(blocks[i]!)[0];
      expect(keys[i]!.start).toBeCloseTo(leavePrev, 9);
      expect(keys[i]!.end).toBeCloseTo(enterNext, 9);
      expect(keys[i]!.end).toBeGreaterThan(keys[i]!.start);
      // a metà dello spazio lo stato è a metà tra i due valori
      const mid = stateAt(INITIAL_STATE, keys, (leavePrev + enterNext) / 2);
      expect(mid.q1).toBeCloseTo((expected[i - 1]!.q1 + expected[i]!.q1) / 2, 9);
    }
  });

  it('prima del primo blocco vale lo stato base, e la prima transizione finisce al suo ingresso', () => {
    expect(stateAt(INITIAL_STATE, keys, 0)).toEqual(INITIAL_STATE);
    expect(keys[0]!.end).toBeCloseTo(band(blocks[0]!)[0], 9);
    expect(keys[0]!.end - keys[0]!.start).toBeCloseTo(PLATEAU.lead * vh, 9);
  });

  it('blocchi troppo vicini: transizione minima centrata, mai sovrapposta né invertita', () => {
    const tight = plateauKeyframes(
      [
        { top: 1000, bottom: 1400, patch: { q1: 1 } },
        { top: 1500, bottom: 1900, patch: { q1: 2 } },
        { top: 1950, bottom: 2300, patch: { q1: 3 } },
      ],
      vh,
    );
    for (let i = 0; i < tight.length; i++) {
      expect(tight[i]!.end).toBeGreaterThanOrEqual(tight[i]!.start);
      if (i) expect(tight[i]!.start).toBeGreaterThanOrEqual(tight[i - 1]!.end);
    }
    expect(tight[1]!.end - tight[1]!.start).toBeCloseTo(PLATEAU.minSpan * vh, 9);
  });

  it('l\'ordine dei blocchi in ingresso non conta', () => {
    expect(plateauKeyframes([...blocks].reverse(), vh)).toEqual(keys);
  });
});

describe('plateauSpaces', () => {
  it('spazio per la transizione = distanza tra i testi meno la banda di lettura', () => {
    const vh = 900;
    const spaces = plateauSpaces(
      [
        { top: 2100, bottom: 2400, patch: {} },
        { top: 1200, bottom: 1500, patch: {} },
        { top: 2500, bottom: 2800, patch: {} },
      ],
      vh,
    );
    // ordine per posizione: 1 → 0 → 2
    expect(spaces.map(({ prev, next }) => [prev, next])).toEqual([
      [1, 0],
      [0, 2],
    ]);
    expect(spaces[0]!.space).toBeCloseTo(2100 - 1500 - 0.4 * vh, 9);
    expect(spaces[1]!.space).toBeCloseTo(2500 - 2400 - 0.4 * vh, 9);
    expect(spaces[1]!.space).toBeLessThan(0); // testi in banda insieme
  });
  it('coincide con la durata della transizione calcolata da plateauKeyframes', () => {
    const vh = 720;
    const blocks = [
      { top: 1000, bottom: 1300, patch: { q1: 1 } },
      { top: 2000, bottom: 2350, patch: { q1: 2 } },
    ];
    const [k0, k1] = plateauKeyframes(blocks, vh);
    expect(k0).toBeDefined();
    expect(k1!.end - k1!.start).toBeCloseTo(plateauSpaces(blocks, vh)[0]!.space, 9);
  });
});

describe('dustOffset (parallax della polvere)', () => {
  const centers = [1000, 2400, 3800, 5400];
  it('non supera mai ±A (clamp 40–60 px)', () => {
    expect(DUST_AMPLITUDE).toBeGreaterThanOrEqual(40);
    expect(DUST_AMPLITUDE).toBeLessThanOrEqual(60);
    for (let y = 0; y < 7000; y += 7) expect(Math.abs(dustOffset(y, centers))).toBeLessThanOrEqual(DUST_AMPLITUDE + 1e-9);
  });
  it('continuo: nessun salto, anche ai centri dei blocchi', () => {
    for (let y = 0; y < 7000; y += 1) expect(Math.abs(dustOffset(y + 1, centers) - dustOffset(y, centers))).toBeLessThan(0.2);
  });
  it('si muove a una frazione dello scroll: velocità ≤ A·π/Δ', () => {
    const minGap = 1400;
    let maxSlope = 0;
    for (let y = 0; y < 7000; y += 1) maxSlope = Math.max(maxSlope, Math.abs(dustOffset(y + 1, centers) - dustOffset(y, centers)));
    expect(maxSlope).toBeLessThanOrEqual((DUST_AMPLITUDE * Math.PI) / minGap + 1e-6);
    expect(maxSlope).toBeGreaterThan(0.05); // si vede: almeno il 5% dello scroll
  });
  it('±A ai centri, alternando; ferma prima del primo e dopo l\'ultimo', () => {
    expect(dustOffset(1000, centers)).toBeCloseTo(DUST_AMPLITUDE, 9);
    expect(dustOffset(2400, centers)).toBeCloseTo(-DUST_AMPLITUDE, 9);
    expect(dustOffset(3800, centers)).toBeCloseTo(DUST_AMPLITUDE, 9);
    expect(dustOffset(0, centers)).toBe(DUST_AMPLITUDE);
    expect(dustOffset(9000, centers)).toBeCloseTo(dustOffset(5400, centers), 9);
    expect(dustOffset(100, [])).toBe(0);
  });
});

describe('dustOffset: velocità limitata anche con blocchi vicini', () => {
  it('con centri messi a caso (anche a 100 px l\'uno dall\'altro) la velocità resta ≤ 12% dello scroll', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let t = 0; t < 20; t++) {
      const centers: number[] = [];
      let c = 300;
      for (let i = 0; i < 14; i++) centers.push((c += 100 + rnd() * 1500));
      let prev = dustOffset(0, centers);
      for (let y = 1; y < c + 500; y += 1) {
        const v = dustOffset(y, centers);
        expect(Math.abs(v - prev)).toBeLessThanOrEqual(DUST_MAX_SPEED + 1e-6);
        expect(Math.abs(v)).toBeLessThanOrEqual(DUST_AMPLITUDE + 1e-9);
        prev = v;
      }
    }
  });
});

describe('collapseScroll (polvere ferma nel laboratorio)', () => {
  const holds = [[3000, 4000]] as const;
  it('prima del tratto invariata, dentro ferma al suo inizio, dopo ne sottrae la lunghezza', () => {
    expect(collapseScroll(2500, holds)).toBe(2500);
    expect(collapseScroll(3000, holds)).toBe(3000);
    expect(collapseScroll(3600, holds)).toBe(3000);
    expect(collapseScroll(4000, holds)).toBe(3000);
    expect(collapseScroll(4500, holds)).toBe(3500);
  });
  it('continua: la polvere non salta né entrando né uscendo', () => {
    const centers = [1000, 2600, 4800, 6400];
    for (let y = 0; y < 8000; y += 1) {
      const d = Math.abs(dustOffset(collapseScroll(y + 1, holds), centers) - dustOffset(collapseScroll(y, holds), centers));
      expect(d).toBeLessThanOrEqual(DUST_MAX_SPEED + 1e-6);
    }
    expect(dustOffset(collapseScroll(3100, holds), centers)).toBe(dustOffset(collapseScroll(3900, holds), centers));
  });
});

describe('stateAt con l’onda (waveC > 0): le posizioni saltano alla destinazione all’inizio del passaggio', () => {
  const base = { ...INITIAL_STATE, q1: 2, q2: 2, q2Visible: 1, x1: -0.15, x2: 0.15, waveC: 0.7 };
  const keys = [{ start: 100, end: 200, patch: { x1: -0.075, x2: 0.075, waveC: 0.7 } }];
  it('prima del passaggio: posizioni di partenza', () => {
    expect(stateAt(base, keys, 50).x2).toBe(0.15);
  });
  it('appena dentro il passaggio (e a metà): già la destinazione', () => {
    expect(stateAt(base, keys, 101).x2).toBe(0.075);
    expect(stateAt(base, keys, 150).x1).toBe(-0.075);
  });
  it('senza onda (waveC = 0) le posizioni seguono lo scroll come prima', () => {
    const k0 = [{ start: 100, end: 200, patch: { x1: -0.075, x2: 0.075, waveC: 0 } }];
    const mid = stateAt({ ...base, waveC: 0 }, k0, 150).x2;
    expect(mid).toBeGreaterThan(0.075);
    expect(mid).toBeLessThan(0.15);
  });
});
