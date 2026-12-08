/** Valori della Taratura letti al momento della build (vite.taratura.ts). */
declare module 'virtual:taratura' {
  const data: {
    /** Giorno della build: AAAA-MM-GG. */
    date: string;
    tests: number | null;
    /** Ultima misura di perf.mjs (data AAAA-MM-GG). */
    perf: {
      date: string;
      /** Computer della misura (vite.taratura.ts, perfDevice): la frase la compone la pagina. */
      device: { gpu: string; chrome: string; w: number; h: number; dpr: number; cpu: number } | null;
      fps: number;
      workMs: number;
      firstVisitBytes: number;
    } | null;
    /** MB con il punto decimale ("23.0"). */
    weight: { hand: string; model: string; engine: string } | null;
    licenses: Record<'three' | 'gsap' | 'lenis' | 'mediapipe' | 'inter' | 'plexMono' | 'noto', string>;
    /** Voce «Il codice»: pezzi letti dai file (vite.taratura.ts, CODE_PIECES). */
    code: { id: string; file: string; from: number; to: number; lines: string[] }[];
  };
  export default data;
}
