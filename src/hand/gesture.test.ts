import { describe, it, expect } from 'vitest';
import { OneEuroFilter } from './oneEuro';
import { CALIBRATION, Calibrator, HandSignal, LM, LOST_AFTER, R_RANGE, SAMPLING, SampleGate, handSize, inFrame, openness, opennessToR, percentile, type Landmark } from './gesture';

/** Mano finta: polso, base del medio, pollice e indice; `open` = distanza pollice–indice, `scale` = grandezza della mano. */
const hand = (open: number, scale = 1, cx = 0.5, cy = 0.5): Landmark[] => {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }));
  lm[LM.wrist] = { x: cx, y: cy + 0.2 * scale };
  lm[LM.middleBase] = { x: cx, y: cy };
  lm[LM.thumbTip] = { x: cx - (open * 0.2 * scale) / 2, y: cy - 0.1 * scale };
  lm[LM.indexTip] = { x: cx + (open * 0.2 * scale) / 2, y: cy - 0.1 * scale };
  return lm;
};

/** Gesto pulito: apertura da 0,1 a 1,1 e ritorno, due volte in 4 s. */
const gesture = (t: number) => 0.1 + 1.0 * (0.5 - 0.5 * Math.cos(t * Math.PI));

describe('One Euro', () => {
  it('senza rumore, a regime, l\'uscita coincide con l\'ingresso', () => {
    const f = new OneEuroFilter();
    let out = 0;
    for (let i = 0; i < 300; i++) out = f.filter(0.7, i / 30);
    expect(out).toBeCloseTo(0.7, 9);
  });
  it('riduce il tremolio di almeno la metà da fermi', () => {
    const f = new OneEuroFilter();
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.1;
    const raw: number[] = [];
    const out: number[] = [];
    for (let i = 0; i < 600; i++) {
      const x = 1 + rnd();
      raw.push(x);
      out.push(f.filter(x, i / 30));
    }
    const sd = (v: number[]) => {
      const m = v.reduce((a, b) => a + b, 0) / v.length;
      return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
    };
    expect(sd(out.slice(100))).toBeLessThan(sd(raw.slice(100)) / 2);
  });
  it('segue un gradino: al 90% entro 0,3 s', () => {
    const f = new OneEuroFilter();
    for (let i = 0; i < 30; i++) f.filter(0, i / 30);
    let t90 = Infinity;
    for (let i = 30; i < 120; i++) {
      const y = f.filter(1, i / 30);
      if (y >= 0.9 && t90 === Infinity) t90 = (i - 30) / 30;
    }
    expect(t90).toBeLessThanOrEqual(0.3);
  });
});

describe('apertura normalizzata', () => {
  it('non cambia avvicinando la mano alla webcam (mano più grande nell\'immagine)', () => {
    expect(openness(hand(0.5, 1), 1)).toBeCloseTo(openness(hand(0.5, 2), 1)!, 9);
    expect(openness(hand(0.5, 0.5, 0.3, 0.6), 1)).toBeCloseTo(openness(hand(0.5, 1), 1)!, 9);
  });
  it('cresce aprendo le dita', () => {
    expect(openness(hand(0.9), 1)!).toBeGreaterThan(openness(hand(0.2), 1)!);
  });
  it('tiene conto del rapporto d\'aspetto del video', () => {
    // la distanza pollice–indice è orizzontale: con un video 4:3 pesa 4/3
    expect(openness(hand(0.5), 4 / 3)! / openness(hand(0.5), 1)!).toBeCloseTo(4 / 3, 9);
  });
  it('mano incompleta o degenere: null', () => {
    expect(openness([], 1)).toBeNull();
    expect(openness(Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 })), 1)).toBeNull();
  });
});

describe('calibrazione e mappatura', () => {
  it('percentili', () => {
    expect(percentile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(percentile([0, 10], 0.25)).toBe(2.5);
  });
  const feed = (c: Calibrator, f: (t: number) => number, seconds: number = CALIBRATION.seconds, t0 = 0) => {
    for (let i = 0; i <= seconds * 30; i++) c.add(f(t0 + i / 30), t0 + i / 30);
  };

  it('apri e chiudi: min e max robusti (5° e 95° percentile) dopo 4 s di campioni buoni', () => {
    const c = new Calibrator();
    for (let i = 0; i <= 120; i++) {
      const t = i / 30;
      c.add(i === 60 ? 5 : gesture(t), t); // un salto isolato non sposta il massimo
      if (i === 117) expect(c.result()).toBeNull();
    }
    const r = c.result();
    expect(r?.ok).toBe(true);
    if (r?.ok) {
      expect(r.cal.min).toBeLessThan(0.15);
      expect(r.cal.max).toBeGreaterThan(1.0);
      expect(r.cal.max).toBeLessThan(1.2);
    }
  });
  it('il tempo conta solo mentre arrivano campioni buoni: un buco non accorcia la calibrazione', () => {
    const c = new Calibrator();
    feed(c, gesture, 2);
    feed(c, gesture, 1, 10); // 8 s dopo: il buco vale al più maxGap
    expect(c.progress()).toBeLessThan(0.8);
    expect(c.result()).toBeNull();
    feed(c, gesture, 1, 20);
    expect(c.result()).not.toBeNull();
  });
  it('mancano le dita aperte: non si salva', () => {
    const c = new Calibrator();
    feed(c, (t) => 0.1 + 0.5 * (0.5 - 0.5 * Math.cos(t * Math.PI))); // 0,1 … 0,6
    expect(c.result()).toMatchObject({ ok: false, error: 'mancano le dita aperte' });
  });
  it('mancano le dita chiuse: non si salva', () => {
    const c = new Calibrator();
    feed(c, (t) => 0.5 + 0.6 * (0.5 - 0.5 * Math.cos(t * Math.PI))); // 0,5 … 1,1
    expect(c.result()).toMatchObject({ ok: false, error: 'mancano le dita chiuse' });
  });
  it('escursione piccola: pochi estremi isolati non bastano', () => {
    const c = new Calibrator();
    for (let i = 0; i <= 130; i++) c.add(i < 6 ? 0.2 : i < 12 ? 0.9 : 0.55 + 0.02 * Math.sin(i), i / 30);
    expect(c.counts()).toEqual({ closed: 6, open: 6 });
    expect(c.result()).toMatchObject({ ok: false, error: 'escursione piccola' });
  });
  it('dita chiuse → 4 cm, aperte → 50 cm, con clamp', () => {
    const cal = { min: 0.4, max: 0.9 };
    expect(opennessToR(0.4, cal)).toBeCloseTo(R_RANGE.min, 12);
    expect(opennessToR(0.9, cal)).toBeCloseTo(R_RANGE.max, 12);
    expect(opennessToR(0.65, cal)).toBeCloseTo(0.27, 12);
    expect(opennessToR(0.1, cal)).toBe(R_RANGE.min);
    expect(opennessToR(2, cal)).toBe(R_RANGE.max);
  });
});

describe('mano persa', () => {
  it('senza mano per più di 250 ms il valore si congela, poi riparte senza salti', () => {
    const s = new HandSignal();
    let t = 0;
    for (; t < 2; t += 1 / 30) s.update(0.8, t);
    const before = s.update(0.8, t).value!;
    expect(s.update(null, t + 0.1).lost).toBe(false);
    const lost = s.update(null, t + LOST_AFTER + 0.05);
    expect(lost.lost).toBe(true);
    expect(lost.value).toBeCloseTo(before, 9);
    // la mano torna a un valore diverso: il primo campione resta vicino al congelato
    const back = s.update(0.3, t + 1);
    expect(back.lost).toBe(false);
    expect(Math.abs(back.value! - before)).toBeLessThan(Math.abs(0.3 - before));
  });
});

describe('selezione dei campioni (SampleGate)', () => {
  const OK = 0.95;
  it('dimensione della mano e inquadratura', () => {
    expect(handSize(hand(0.5, 1), 1)).toBeCloseTo(0.2, 12);
    expect(handSize(hand(0.5, 2), 1)).toBeCloseTo(0.4, 12);
    expect(inFrame(hand(0.5), SAMPLING.edge)).toBe(true);
    expect(inFrame(hand(0.5, 1, 0.97), SAMPLING.edge)).toBe(false); // l'indice esce a destra
    expect(inFrame(hand(0.5).slice(0, 20), SAMPLING.edge)).toBe(false);
  });
  it('nessun campione mentre la mano entra: si parte dopo 0,5 s di mano stabile', () => {
    const g = new SampleGate();
    const verdicts: string[] = [];
    let firstOk: number | null = null;
    for (let i = 0; i <= 45; i++) {
      const t = i / 30;
      // per 0,5 s la mano entra da destra (fuori inquadratura, punteggio basso), poi è dentro
      const entering = t < 0.5;
      const lm = entering ? hand(0.5, 1, 1.05 - t * 0.9) : hand(0.5);
      const r = g.check(lm, entering ? 0.5 + 0.5 * t : OK, 4 / 3, t); // punteggio che sale, sotto la soglia
      verdicts.push(r.verdict);
      if (r.verdict === 'ok' && firstOk === null) firstOk = t;
      if (r.verdict !== 'ok') expect(r.value).toBeNull();
    }
    expect(verdicts.slice(0, 5).every((v) => v === 'punteggio basso' || v === 'fuori inquadratura')).toBe(true);
    expect(firstOk).not.toBeNull();
    expect(firstOk!).toBeGreaterThanOrEqual(0.5 + SAMPLING.stableFor - 1e-9);
  });
  it('punteggio basso: il campione si scarta e la stabilità riparte da zero', () => {
    const g = new SampleGate();
    for (let i = 0; i <= 30; i++) g.check(hand(0.5), OK, 1, i / 30);
    expect(g.check(hand(0.5), OK, 1, 31 / 30).verdict).toBe('ok');
    expect(g.check(hand(0.5), SAMPLING.minScore - 0.01, 1, 32 / 30)).toMatchObject({ verdict: 'punteggio basso', value: null });
    expect(g.check(hand(0.5), OK, 1, 33 / 30).verdict).toBe('in attesa');
  });
  it('salto della dimensione oltre il 20% tra due frame: scartato, senza azzerare la stabilità', () => {
    const g = new SampleGate();
    for (let i = 0; i <= 30; i++) g.check(hand(0.5), OK, 1, i / 30);
    expect(g.check(hand(0.5, 1.25), OK, 1, 31 / 30)).toMatchObject({ verdict: 'salto', value: null });
    // il frame dopo, alla nuova dimensione, è di nuovo buono (il confronto è frame a frame)
    expect(g.check(hand(0.5, 1.25), OK, 1, 32 / 30).verdict).toBe('ok');
    // un cambio del 15% passa
    expect(g.check(hand(0.5, 1.25 * 1.15), OK, 1, 33 / 30).verdict).toBe('ok');
    // anche un salto verso il piccolo
    expect(g.check(hand(0.5, 0.9), OK, 1, 34 / 30).verdict).toBe('salto');
  });
  it('mano che sparisce: si riparte dall\'attesa', () => {
    const g = new SampleGate();
    for (let i = 0; i <= 30; i++) g.check(hand(0.5), OK, 1, i / 30);
    expect(g.check(null, 0, 1, 31 / 30).verdict).toBe('nessuna mano');
    expect(g.check(hand(0.5), OK, 1, 32 / 30).verdict).toBe('in attesa');
  });
  it('sessione completa: i campioni sbagliati mentre la mano entra non rovinano la calibrazione', () => {
    const g = new SampleGate();
    const c = new Calibrator();
    let t = 0;
    const step = (lm: Landmark[] | null, score: number) => {
      const r = g.check(lm, score, 4 / 3, t);
      if (r.value !== null) c.add(r.value, t);
      t += 1 / 30;
    };
    // la mano entra di taglio: landmark deformati (apertura enorme), mezza fuori, punteggio basso
    for (let i = 0; i < 20; i++) step(hand(4, 0.3 + i * 0.05, 1.04 - i * 0.02), 0.6);
    // due frame con la dimensione che salta (landmark sbagliati) a mano già dentro
    for (let i = 0; i < 60; i++) step(i === 30 ? hand(3, 2) : hand(0.6), OK);
    // poi il gesto vero: 0,1 … 1,1
    for (let i = 0; i <= 150 && c.result() === null; i++) step(hand(gesture(i / 30) / (4 / 3)), OK);
    const r = c.result();
    expect(r?.ok).toBe(true);
    if (r?.ok) {
      expect(r.cal.max).toBeLessThan(1.2); // l'apertura 4 (o 3) dell'ingresso non c'è
      expect(r.cal.min).toBeLessThan(0.2);
    }
  });
});
