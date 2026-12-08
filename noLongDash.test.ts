import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatApprox, formatFixed, formatSci } from './src/physics';

/**
 * Nessuna lineetta lunga (—) nel testo del sito: né nel markup, né nei testi
 * scritti dal codice (pannello, indicatore, HUD, formati). Si cerca in tutto
 * src/ (tranne la lookdev, che non è nella build, e i test) dopo aver tolto i
 * commenti, più index.html. I trattini medi (–) restano: Liénard–Wiechert,
 * intervalli. Nel browser lo stesso controllo è in scripts/verify/a11y.mjs.
 */
const LONG_DASH = '—';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'lookdev' ? [] : files(p);
    return /\.(ts|css|html)$/.test(name) && !/\.test\.ts$/.test(name) ? [p] : [];
  });
}

/** Codice senza commenti: blocchi, righe che iniziano con // e commenti in fondo alla riga. */
const stripComments = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n')
    .map((l) => (/^\s*\/\//.test(l) ? '' : l.replace(/\s\/\/\s.*$/, '')))
    .join('\n');

describe('niente lineette lunghe nel testo del sito', () => {
  it('nessuna «—» nel codice di src/ e in index.html (commenti esclusi)', () => {
    const offenders = [...files('src'), 'index.html'].flatMap((f) =>
      stripComments(readFileSync(f, 'utf8'))
        .split('\n')
        .map((line, i) => ({ f, i: i + 1, line }))
        .filter(({ line }) => line.includes(LONG_DASH)),
    );
    expect(offenders.map(({ f, line }) => `${f}: ${line.trim()}`)).toEqual([]);
  });

  it('i formati non scrivono «—» nemmeno per valori non finiti', () => {
    for (const v of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0]) {
      expect(formatSci('it', v, 'N')).not.toContain(LONG_DASH);
      expect(formatFixed('it', v)).not.toContain(LONG_DASH);
      expect(formatApprox('it', v)).not.toContain(LONG_DASH);
    }
  });
});
