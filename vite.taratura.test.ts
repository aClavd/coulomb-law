import { describe, expect, it } from 'vitest';
import { CODE_MAX_LINES, CODE_PIECES, extractPiece, handWeight, licenseName, mb, perfDevice, readCode, weighHand } from './vite.taratura';

describe('Taratura: valori letti alla build', () => {
  it('MB decimali (10⁶ byte), come il README della cartella mediapipe; punto decimale (la virgola la mette la pagina)', () => {
    expect(mb(7_819_105)).toBe('7.8');
    expect(mb(1_000_000)).toBe('1.0');
  });

  it('dispositivo della misura: i dati di perf.mjs, o la frase italiana di una misura vecchia', () => {
    const d = { gpu: 'Apple M1', chrome: '158', w: 1440, h: 900, dpr: 1.5, cpu: 1 };
    expect(perfDevice({ dispositivoDati: d })).toEqual(d);
    expect(perfDevice({ dispositivo: 'Apple M1, Chrome 158, finestra 1440×900, DPR del canvas 1,5' })).toEqual(d);
    expect(perfDevice({ dispositivo: 'Apple M1, Chrome 158, finestra 375×812, DPR del canvas 1,5, CPU ×4' })).toEqual({ ...d, w: 375, h: 812, cpu: 4 });
    expect(perfDevice({ dispositivo: 'altro' })).toBeNull();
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
    expect(handWeight({ model: 7_840_000, engine: 15_240_000 })).toEqual({ hand: '23.0', model: '7.8', engine: '15.2' });
  });

  it('licenze riconosciute dal testo; una sconosciuta ferma la build', () => {
    expect(licenseName('MIT', 'x')).toBe('MIT');
    expect(licenseName('Apache-2.0', 'x')).toBe('Apache 2.0');
    expect(licenseName("GreenSock's standard 'no charge' license", 'x')).toBe('no-charge');
    expect(() => licenseName('GPL-3.0', 'x')).toThrow();
  });

  describe('voce «Il codice»: pezzi letti dai file', () => {
    it('ogni pezzo ha i suoi segnaposto e al massimo 20 righe', () => {
      const code = readCode(process.cwd());
      expect(code.map((c) => c.id)).toEqual(CODE_PIECES.map((p) => p.id));
      for (const c of code) {
        expect(c.lines.length, c.id).toBeGreaterThan(0);
        expect(c.lines.length, c.id).toBeLessThanOrEqual(CODE_MAX_LINES);
        expect(c.to - c.from + 1, c.id).toBe(c.lines.length);
        // Senza il blocco di commento iniziale e senza i segnaposto.
        expect(c.lines[0]!.startsWith('/**'), c.id).toBe(false);
        expect(c.lines.some((l) => l.includes('codice:')), c.id).toBe(false);
      }
    });

    it('i pezzi sono il codice vero: la funzione o le righe dello shader', () => {
      const first = Object.fromEntries(readCode(process.cwd()).map((c) => [c.id, c.lines[0]]));
      expect(first['tempo-ritardato']).toMatch(/^export function retardedTime\(/);
      expect(first['contatto']).toMatch(/^export function contact\(/);
      expect(first['apertura']).toMatch(/^export function openness\(/);
      expect(readCode(process.cwd()).find((c) => c.id === 'luce')!.lines.join('\n')).toMatch(/aLogE/);
    });

    it('segnaposto mancante, doppio o pezzo troppo lungo: errore (la build si ferma)', () => {
      const ok = '// a\n  // codice:inizio x\n    uno\n      due\n  // codice:fine x\n';
      expect(extractPiece(ok, 'x', 'f')).toEqual({ id: 'x', file: 'f', from: 3, to: 4, lines: ['uno', '  due'] });
      expect(() => extractPiece('// codice:inizio x\nuno\n', 'x', 'f')).toThrow(/segnaposto/);
      expect(() => extractPiece('uno\n// codice:fine x\n', 'x', 'f')).toThrow(/segnaposto/);
      expect(() => extractPiece(ok + ok, 'x', 'f')).toThrow(/segnaposto/);
      expect(() => extractPiece('// codice:inizio xy\nuno\n// codice:fine xy\n', 'x', 'f')).toThrow(/segnaposto/);
      const long = ['// codice:inizio x', ...Array.from({ length: CODE_MAX_LINES + 1 }, (_, i) => `r${i}`), '// codice:fine x'].join('\n');
      expect(() => extractPiece(long, 'x', 'f')).toThrow(/al massimo 20/);
    });
  });
});
