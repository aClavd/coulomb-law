import { describe, it, expect } from 'vitest';
import { articleFor, taraturaValues } from './taraturaText';
import { NBSP } from '../physics';

const nb = (t: string) => t.replaceAll(' ', NBSP);

describe('Taratura: valori calcolati', () => {
  const v = taraturaValues('it');
  it('stima dell\'induzione con le cariche del cap. 02 (±2 µC): 2% a 10 cm, 0,3% a 20 cm, oltre il 30% a 4 cm', () => {
    expect(v.induced10).toBe('il 2%');
    expect(v.induced20).toBe('lo 0,3%');
    expect(v.inducedMin).toBe('il 30%'); // «oltre» è nel testo (i18n, taratura.simplified)
    expect(v.rMinCm).toBe('4');
  });
  it('luce rallentata: stesso formato della nota (4 × 10⁸), c′ = 70 cm/s', () => {
    expect(v.slowdown).toBe(nb('4 × 10⁸'));
    expect(v.cPrimeCm).toBe('70');
    expect(v.slowdownLab).toBe(nb('9 × 10⁸'));
    expect(v.cPrimeLabCm).toBe('35');
  });
  it('costanti e raggio come nel testo approvato', () => {
    expect(v.k).toBe(nb('8,9875 × 10⁹ N·m²/C²'));
    expect(v.radiusCm).toBe('1,75');
    expect(v.elementaryCharge).toBe(nb('1,602176634 × 10⁻¹⁹ C'));
  });
  it('particelle dal budget (budget.ts): 19.404 su computer, 7.660 su telefono', () => {
    expect(v.pointsDesktop).toBe('19.404');
    expect(v.pointsMobile).toBe('7.660');
  });
  it('in inglese: punto decimale, virgola delle migliaia, percentuali senza articolo', () => {
    const e = taraturaValues('en');
    expect(e.induced10).toBe('2%');
    expect(e.induced20).toBe('0.3%');
    expect(e.inducedMin).toBe('30%');
    expect(e.k).toBe(nb('8.9875 × 10⁹ N·m²/C²'));
    expect(e.radiusCm).toBe('1.75');
    expect(e.pointsDesktop).toBe('19,404');
    expect(e.pointsMobile).toBe('7,660');
    expect(e.elementaryCharge).toBe(nb('1.602176634 × 10⁻¹⁹ C'));
  });
  it('articolo davanti ai numeri', () => {
    expect(articleFor('2')).toBe('il ');
    expect(articleFor('0,3')).toBe('lo ');
    expect(articleFor('8')).toBe("l'");
    expect(articleFor('11')).toBe("l'");
    expect(articleFor('1')).toBe("l'");
    expect(articleFor('1,5')).toBe("l'");
    expect(articleFor('10')).toBe('il ');
    expect(articleFor('30')).toBe('il ');
  });
});
