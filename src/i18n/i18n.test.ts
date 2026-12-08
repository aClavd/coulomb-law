import { describe, expect, it as test } from 'vitest';
import { it } from './it';
import { en } from './en';
import { fmt, formatDate, messagesFor, placeholders } from './messages';

/**
 * Le due lingue: stesse chiavi nello stesso ordine, stessi segnaposto {nome} e
 * stessi tag HTML dove l'inglese è scritto. Quando la traduzione sarà finita,
 * COMPLETE = true: allora nessun null.
 */
const COMPLETE = false;

type Tree = { [k: string]: string | null | Tree };
/** Tutte le foglie: ["ch01.lead", valore]. */
const leaves = (t: Tree, path = ''): [string, string | null][] =>
  Object.entries(t).flatMap(([k, v]) => (v === null || typeof v === 'string' ? [[`${path}${k}`, v] as [string, string | null]] : leaves(v, `${path}${k}.`)));

const IT = leaves(it as unknown as Tree);
const EN = leaves(en as unknown as Tree);
const enOf = new Map(EN);

/** Tag di apertura con la classe (il colore dei segni) e i tag senza chiusura: <strong class="pos">, <br>. */
const tags = (s: string) => [...s.matchAll(/<([a-z0-9]+)(?:\s+class="([^"]*)")?[^>]*>/g)].map((m) => `${m[1]}${m[2] ? `.${m[2]}` : ''}`).sort();

describe('testi: italiano e inglese', () => {
  test('stesse chiavi, nello stesso ordine', () => {
    expect(EN.map(([k]) => k)).toEqual(IT.map(([k]) => k));
  });

  test('ogni testo italiano è scritto', () => {
    for (const [k, v] of IT) expect(v, k).toBeTypeOf('string');
    for (const [k, v] of IT) expect((v as string).trim(), k).not.toBe('');
  });

  test('dove l\'inglese è scritto: stessi segnaposto e stessi tag', () => {
    for (const [k, v] of IT) {
      const e = enOf.get(k);
      if (typeof e !== 'string') continue;
      expect(placeholders(e).sort(), `segnaposto di ${k}`).toEqual(placeholders(v!).sort());
      expect(tags(e), `tag di ${k}`).toEqual(tags(v!));
    }
  });

  test.runIf(COMPLETE)('traduzione finita: nessun null', () => {
    expect(EN.filter(([, v]) => v === null).map(([k]) => k)).toEqual([]);
  });

  test('dove l\'inglese è null si usa l\'italiano', () => {
    const m = messagesFor('en');
    for (const [k, v] of IT) {
      const e = enOf.get(k);
      const got = k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], m);
      expect(got, k).toBe(typeof e === 'string' ? e : v);
    }
  });
});

describe('segnaposto', () => {
  test('fmt riempie i segnaposto per nome, in qualunque ordine', () => {
    expect(fmt('{b} e {a}', { a: 1, b: 'due' })).toBe('due e 1');
    expect(fmt(it.readings.noteTransit, { f1: 'X', f2: 'Y' })).toBe('In transito: F₁ = X, F₂ = Y. La quantità di moto mancante è nel campo.');
  });
  test('un segnaposto senza valore è un errore, non un «{nome}» sulla pagina', () => {
    expect(() => fmt('valore {x}', {})).toThrow(/\{x\}/);
  });
});

describe('date della Taratura', () => {
  test('giorno della build (AAAA-MM-GG) nel formato della lingua', () => {
    expect(formatDate('it', '2026-12-08')).toBe('8 dicembre 2026');
    expect(formatDate('en', '2026-12-08')).toBe('8 December 2026');
    expect(formatDate('it', '2026-01-31')).toBe('31 gennaio 2026');
  });
  test('data non valida: n.d.', () => {
    expect(formatDate('it', '26 novembre 2026')).toBe('n.d.');
  });
});
