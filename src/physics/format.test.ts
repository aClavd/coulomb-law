import { describe, it, expect } from 'vitest';
import { formatSci, formatFixed, toSuperscript } from './format';
import { logScale } from './scale';

describe('formatSci', () => {
  it('formatta in notazione scientifica italiana', () => {
    expect(formatSci(0.89875, 'N')).toBe('8,99 × 10⁻¹ N');
    expect(formatSci(8.9875e-3, 'N')).toBe('8,99 × 10⁻³ N');
    expect(formatSci(1.234e5, 'N/C')).toBe('1,23 × 10⁵ N/C');
  });

  it('omette 10⁰ ed esprime lo zero in modo pulito', () => {
    expect(formatSci(2.5, 'N')).toBe('2,50 N');
    expect(formatSci(0, 'N')).toBe('0 N');
  });

  it('gestisce il segno e il riporto della mantissa', () => {
    expect(formatSci(-4.2e-6, 'C')).toBe('−4,20 × 10⁻⁶ C');
    expect(formatSci(9.996e2, 'N')).toBe('1,00 × 10³ N');
  });

  it('valori non finiti', () => {
    expect(formatSci(Number.NaN, 'N')).toBe('— N');
  });

  it('apici', () => {
    expect(toSuperscript(-12)).toBe('⁻¹²');
  });
});

describe('formatFixed', () => {
  it('virgola decimale e segno', () => {
    expect(formatFixed(2, 1, true)).toBe('+2,0');
    expect(formatFixed(-3.25, 1)).toBe('−3,3');
    expect(formatFixed(-0.01, 1)).toBe('0,0');
  });
});

describe('logScale (solo visiva)', () => {
  const o = { vMin: 1e-3, vMax: 1e3, minLen: 10, maxLen: 70 };
  it('mappa logaritmicamente e limita agli estremi', () => {
    expect(logScale(1e-3, o)).toBe(10);
    expect(logScale(1e3, o)).toBe(70);
    expect(logScale(1, o)).toBeCloseTo(40, 10);
    expect(logScale(1e9, o)).toBe(70);
    expect(logScale(1e-9, o)).toBe(10);
    expect(logScale(0, o)).toBe(0);
  });
});
