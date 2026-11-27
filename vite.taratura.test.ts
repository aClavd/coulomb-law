import { describe, expect, it } from 'vitest';
import { handWeight, licenseName, mb, weighHand } from './vite.taratura';

describe('Taratura: valori letti alla build', () => {
  it('MB decimali (10⁶ byte), come il README della cartella mediapipe', () => {
    expect(mb(7_819_105)).toBe('7,8');
    expect(mb(1_000_000)).toBe('1,0');
  });

  it('mano = modello + motore (wasm, il suo JS e vision_bundle); il resto non conta', () => {
    const w = weighHand([
      { path: 'mediapipe/hand_landmarker.task', size: 7_819_105 },
      { path: 'mediapipe/wasm/vision_wasm_internal.wasm', size: 14_665_716 },
      { path: 'mediapipe/wasm/vision_wasm_internal.js', size: 336_624 },
      { path: 'assets/vision_bundle-B4a0LRtP.js', size: 130_000 },
      { path: 'mediapipe/LICENSE', size: 11_358 },
      { path: 'mediapipe/README.md', size: 1_129 },
      { path: 'assets/three-4CA3egmL.js', size: 700_000 },
    ]);
    expect(w).toEqual({ model: 7_819_105, engine: 14_665_716 + 336_624 + 130_000 });
  });

  it('il totale è la somma delle due cifre arrotondate', () => {
    // 7,84 + 15,24 = 23,08 → con gli arrotondamenti 7,8 + 15,2 = 23,0 (non 23,1)
    expect(handWeight({ model: 7_840_000, engine: 15_240_000 })).toEqual({ hand: '23,0', model: '7,8', engine: '15,2' });
  });

  it('licenze riconosciute dal testo; una sconosciuta ferma la build', () => {
    expect(licenseName('MIT', 'x')).toBe('MIT');
    expect(licenseName('Apache-2.0', 'x')).toBe('Apache 2.0');
    expect(() => licenseName('GPL-3.0', 'x')).toThrow();
  });
});
