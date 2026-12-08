import { describe, it, expect } from 'vitest';
import { NBSP, formatApprox, formatInt, formatSci, formatFixed, toSuperscript } from './format';
import { logScale } from './scale';

/** Le attese scritte con spazi normali: nel risultato sono spazi che non vanno a capo. */
const nb = (t: string) => t.replaceAll(' ', NBSP);

describe('formatSci', () => {
  it('formatta in notazione scientifica italiana', () => {
    expect(formatSci('it', 0.89875, 'N')).toBe(nb('8,99 × 10⁻¹ N'));
    expect(formatSci('it', 8.9875e-3, 'N')).toBe(nb('8,99 × 10⁻³ N'));
    expect(formatSci('it', 1.234e5, 'N/C')).toBe(nb('1,23 × 10⁵ N/C'));
  });

  it('omette 10⁰ ed esprime lo zero in modo pulito', () => {
    expect(formatSci('it', 2.5, 'N')).toBe(nb('2,50 N'));
    expect(formatSci('it', 0, 'N')).toBe(nb('0 N'));
  });

  it('gestisce il segno e il riporto della mantissa', () => {
    expect(formatSci('it', -4.2e-6, 'C')).toBe(nb('−4,20 × 10⁻⁶ C'));
    expect(formatSci('it', 9.996e2, 'N')).toBe(nb('1,00 × 10³ N'));
  });

  it('valori non finiti', () => {
    expect(formatSci('it', Number.NaN, 'N')).toBe('n.d.');
    expect(formatSci('it', Number.POSITIVE_INFINITY, 'N/C')).toBe(nb('∞ N/C'));
  });

  it('un numero non va mai a capo: spazi che non vanno a capo tra cifra, ×, 10 e unità', () => {
    for (const t of [formatSci('it', 0.89875, 'N'), formatSci('it', 4.28e8, '', 1), formatSci('it', -4.2e-6, 'C'), formatSci('it', 2.5, 'N')]) {
      expect(t.includes(' ')).toBe(false); // nessuno spazio normale, dove la riga potrebbe spezzarsi
    }
    expect(formatSci('it', 4.28e8, '', 1)).toBe(`4${NBSP}×${NBSP}10⁸`);
    expect(formatSci('it', 0.89875, 'N')).toBe(`8,99${NBSP}×${NBSP}10⁻¹${NBSP}N`);
  });

  it('formatApprox: una cifra significativa, per difetto con floor', () => {
    expect(formatApprox('it', 2.144)).toBe('2');
    expect(formatApprox('it', 0.268)).toBe('0,3');
    expect(formatApprox('it', 33.5, true)).toBe('30');
    expect(formatApprox('it', 0.0951)).toBe('0,1');
    expect(formatApprox('it', 9.6)).toBe('10');
  });

  it('apici', () => {
    expect(toSuperscript(-12)).toBe('⁻¹²');
  });
});

describe('formatFixed', () => {
  it('virgola decimale e segno', () => {
    expect(formatFixed('it', 2, 1, true)).toBe('+2,0');
    expect(formatFixed('it', -3.25, 1)).toBe('−3,3');
    expect(formatFixed('it', -0.01, 1)).toBe('0,0');
  });
});

describe('formati per lingua', () => {
  it('inglese: punto decimale, stessi spazi che non vanno a capo', () => {
    expect(formatSci('en', 0.89875, 'N')).toBe(nb('8.99 × 10⁻¹ N'));
    expect(formatSci('en', -4.2e-6, 'C')).toBe(nb('−4.20 × 10⁻⁶ C'));
    expect(formatSci('en', 8.9875e9, 'N·m²/C²', 5)).toBe(nb('8.9875 × 10⁹ N·m²/C²'));
    expect(formatFixed('en', 2, 1, true)).toBe('+2.0');
    expect(formatFixed('en', -3.25, 1)).toBe('−3.3');
    expect(formatApprox('en', 0.268)).toBe('0.3');
    expect(formatApprox('en', 33.5, true)).toBe('30');
  });
  it('migliaia: 19.404 in italiano, 19,404 in inglese (anche sotto 10.000)', () => {
    expect(formatInt('it', 19404)).toBe('19.404');
    expect(formatInt('it', 7660)).toBe('7.660');
    expect(formatInt('en', 19404)).toBe('19,404');
    expect(formatInt('en', 7660)).toBe('7,660');
    expect(formatInt('en', 1234567)).toBe('1,234,567');
    expect(formatInt('it', 243)).toBe('243');
    expect(formatInt('it', -1500)).toBe('−1.500');
  });
  it('valore che manca: n.d. (finché l\'inglese non è tradotto, anche in inglese)', () => {
    expect(formatSci('it', Number.NaN, 'N')).toBe('n.d.');
    expect(formatInt('it', Number.NaN)).toBe('n.d.');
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
