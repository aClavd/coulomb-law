/** Valori della Taratura letti al momento della build (vite.taratura.ts). */
declare module 'virtual:taratura' {
  const data: {
    date: string;
    tests: number | null;
    perf: { date: string; device: string; medianMs: number } | null;
    weight: { page: string; hand: string } | null;
    licenses: Record<'three' | 'gsap' | 'lenis' | 'mediapipe' | 'newsreader' | 'plexMono', string>;
  };
  export default data;
}
