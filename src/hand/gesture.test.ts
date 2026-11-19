import { describe, it, expect } from 'vitest';
import { OneEuroFilter } from './oneEuro';
import { CALIBRATION, Calibrator, HandSignal, LM, LOST_AFTER, R_RANGE, openness, opennessToR, percentile, type Landmark } from './gesture';

/** Mano finta: polso, base del medio, pollice e indice; `open` = distanza pollice–indice, `scale` = grandezza della mano. */
const hand = (open: number, scale = 1, cx = 0.5, cy = 0.5): Landmark[] => {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }));
  lm[LM.wrist] = { x: cx, y: cy + 0.2 * scale };
  lm[LM.middleBase] = { x: cx, y: cy };
  lm[LM.thumbTip] = { x: cx - (open * 0.2 * scale) / 2, y: cy - 0.1 * scale };
  lm[LM.indexTip] = { x: cx + (open * 0.2 * scale) / 2, y: cy - 0.1 * scale };
  return lm;
};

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
  it('apri e chiudi: min e max robusti (5° e 95° percentile) dopo 4 s', () => {
    const c = new Calibrator();
    for (let i = 0; i <= 120; i++) {
      const t = i / 30;
      const a = 0.4 + 0.5 * (0.5 + 0.5 * Math.sin(t * Math.PI)); // 0,4 … 0,9
      c.add(i === 60 ? 5 : a, t); // un salto isolato non sposta il massimo
    }
    expect(c.result(3.9)).toBeNull();
    const r = c.result(CALIBRATION.seconds);
    expect(r?.ok).toBe(true);
    if (r?.ok) {
      expect(r.cal.min).toBeLessThan(0.45);
      expect(r.cal.max).toBeGreaterThan(0.85);
      expect(r.cal.max).toBeLessThan(1);
    }
  });
  it('gesto troppo piccolo: si chiede di ripetere', () => {
    const c = new Calibrator();
    for (let i = 0; i <= 130; i++) c.add(0.5 + 0.05 * Math.sin(i), i / 30);
    expect(c.result(4.4)).toEqual({ ok: false, error: 'intervallo stretto' });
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
