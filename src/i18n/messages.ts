/**
 * Testi per lingua (modulo puro: niente DOM, si usa anche nei test e in
 * physics/format.ts). La lingua della pagina si sceglie in i18n/index.ts.
 */
import { it, type Messages } from './it';
import { en } from './en';

export type Lang = 'it' | 'en';
export const LANGS: readonly Lang[] = ['it', 'en'];
export const isLang = (x: unknown): x is Lang => x === 'it' || x === 'en';

/** Stesse chiavi dell'italiano, ogni testo una stringa o null (= si usa l'italiano). */
export type Draft<T> = { [K in keyof T]: T[K] extends string ? string | null : Draft<T[K]> };

const merge = <T extends object>(base: T, over: Draft<T> | undefined): T =>
  Object.fromEntries(
    Object.entries(base).map(([k, v]) => {
      const o = (over as Record<string, unknown> | undefined)?.[k];
      if (typeof v === 'string') return [k, typeof o === 'string' ? o : v];
      return [k, merge(v as object, o as Draft<object> | undefined)];
    }),
  ) as T;

const cache = new Map<Lang, Messages>();
/** I testi di una lingua; dove l'inglese è null, l'italiano. */
export function messagesFor(lang: Lang): Messages {
  let m = cache.get(lang);
  if (!m) cache.set(lang, (m = lang === 'it' ? it : merge(it, en)));
  return m;
}

/** Segnaposto di un testo: {nome}. */
export const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((x) => x[1]!);

/**
 * Riempie i segnaposto {nome} di un testo. Un segnaposto senza valore è un
 * errore (si vede subito, anche in sviluppo), non un «{nome}» sulla pagina.
 */
export function fmt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => {
    if (!(k in values)) throw new Error(`[i18n] manca il valore di {${k}} in «${template.slice(0, 40)}…»`);
    return String(values[k]);
  });
}

/** Data AAAA-MM-GG (ora locale della build) nel formato della lingua: «8 dicembre 2026», «8 December 2026». */
export function formatDate(lang: Lang, iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return messagesFor(lang).common.nd;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString(lang === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
