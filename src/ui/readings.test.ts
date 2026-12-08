import { describe, expect, it } from 'vitest';
import { noteFor } from './readings';

describe('pannello letture: nota', () => {
  it('forze uguali e opposte: attrazione o repulsione', () => {
    expect(noteFor('it', 3.59, -3.59, false)).toBe('Attrazione: F₁ = −F₂.');
    expect(noteFor('it', -1, 1, true)).toBe('Repulsione: F₁ = −F₂.');
    expect(noteFor('it', 0, 0, true)).toBe('Nessuna forza.');
  });
  it('in transito (|F₁ + F₂| oltre lo 0,1% di F): i due moduli e la quantità di moto nel campo', () => {
    const n = noteFor('it', 3.59, -3.2, false).replace(/ /g, ' ');
    expect(n).toBe('In transito: F₁ = 3,59 N, F₂ = 3,20 N. La quantità di moto mancante è nel campo.');
    // Sotto lo 0,1%: ancora uguali e opposte (rumore numerico).
    expect(noteFor('it', 3.59, -3.5891, false)).toBe('Attrazione: F₁ = −F₂.');
  });
  it('in inglese i numeri hanno il punto decimale', () => {
    const n = noteFor('en', 3.59, -3.2, false).replace(/\u00a0/g, ' ');
    expect(n).toContain('3.59 N');
    expect(n).toContain('3.20 N');
  });
});
