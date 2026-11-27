/** Valori della Taratura letti al momento della build (vite.taratura.ts). */
declare module 'virtual:taratura' {
  const data: {
    date: string;
    tests: number | null;
    perf: { date: string; device: string; fps: number; workMs: number; firstVisitBytes: number } | null;
    weight: { hand: string; model: string; engine: string } | null;
    licenses: Record<'three' | 'gsap' | 'lenis' | 'mediapipe' | 'inter' | 'plexMono' | 'noto', string>;
  };
  export default data;
}
