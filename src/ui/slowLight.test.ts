import { describe, it, expect } from 'vitest';
import { slowLightText } from './slowLight';
import { LOOK } from '../scene/look';
import { C_LIGHT, NBSP } from '../physics';

describe('nota "luce rallentata"', () => {
  it('fattore vero c / c′ dal c′ del capitolo 03 (70 cm/s → 4,28 × 10⁸ ≈ 4 × 10⁸)', () => {
    expect(C_LIGHT / LOOK.wave.ch03.c).toBeCloseTo(4.283e8, -5);
    expect(slowLightText('it', LOOK.wave.ch03.c)).toBe(`luce rallentata di circa 4${NBSP}×${NBSP}10⁸ volte`);
  });
  it('segue c′: con 35 cm/s (laboratorio) il fattore è 9 × 10⁸', () => {
    expect(slowLightText('it', LOOK.wave.lab.c)).toBe(`luce rallentata di circa 9${NBSP}×${NBSP}10⁸ volte`);
  });
});
