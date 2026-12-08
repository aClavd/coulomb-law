import { coulombForces, formatFixed, formatSci, fromMicroCoulomb, toCm, vec } from '../physics';
import { forcesOf } from '../scene/framing';
import type { SceneState } from '../scene/state';
import { LANG, M, fmt } from '../i18n';

/**
 * Grafico F(r) del capitolo 03, sincronizzato con la scena: un punto segue
 * la distanza mostrata in quell'istante. La curva si calcola col modulo di
 * fisica per le cariche della scena (si ridisegna solo se cambia |q₁q₂|).
 */
const G = { w: 360, h: 200, l: 40, r: 12, t: 12, b: 30 };
const R_RANGE: [number, number] = [5, 32]; // cm
const R_REF = 30; // cm: distanza di partenza del capitolo
const R_END = 7.5; // cm: distanza finale del capitolo

const sx = (cm: number) => G.l + ((cm - R_RANGE[0]) / (R_RANGE[1] - R_RANGE[0])) * (G.w - G.l - G.r);

export const lawGraphMarkup = `
  <figure class="law-graph" aria-labelledby="lg-cap">
    <svg viewBox="0 0 ${G.w} ${G.h}" aria-hidden="true">
      <g data-lg="grid"></g>
      ${[5, 10, 15, 20, 25, 30]
        .map((cm) => `<text x="${sx(cm)}" y="${G.h - 10}" class="lg-tick" text-anchor="middle">${cm}</text>`)
        .join('')}
      <line x1="${G.l}" y1="${G.h - G.b}" x2="${G.w - G.r}" y2="${G.h - G.b}" class="lg-axis" />
      <line x1="${G.l}" y1="${G.t}" x2="${G.l}" y2="${G.h - G.b}" class="lg-axis" />
      <text x="${G.w - G.r}" y="${G.h - G.b - 6}" class="lg-label" text-anchor="end">${M.ch03.axisR}</text>
      <text x="${G.l + 6}" y="${G.t + 8}" class="lg-label">${M.ch03.axisF}</text>
      <path data-lg="curve" class="lg-curve" />
      <g data-lg="dot" class="lg-dot">
        <line data-lg="vx" class="lg-guide" />
        <line data-lg="hy" class="lg-guide" />
        <circle data-lg="c" r="4" />
      </g>
    </svg>
    <figcaption id="lg-cap" class="mono lg-readout">
      <span><i>r</i> = <b data-lg="r"></b></span>
      <span><i>F</i> = <b data-lg="F"></b></span>
      <span>${fmt(M.ch03.ratio, { ref: R_REF })} = <b data-lg="ratio"></b></span>
    </figcaption>
  </figure>
`;

/** Dimensione minima del testo del grafico sullo schermo (px). */
const MIN_TEXT_PX = 12;

export function initLawGraph(root: HTMLElement): (s: SceneState) => void {
  // L'SVG scala con la colonna (e su mobile con l'altezza massima): le scritte,
  // in unità del viewBox, vanno ingrandite in proporzione perché sullo schermo
  // non scendano mai sotto i 12 px.
  const svg = root.querySelector<SVGSVGElement>('svg');
  if (svg) {
    const fitText = () => {
      const r = svg.getBoundingClientRect();
      const scale = Math.min(r.width / G.w, r.height / G.h);
      if (scale > 0) svg.style.setProperty('--lg-font', `${(MIN_TEXT_PX / scale).toFixed(2)}px`);
    };
    new ResizeObserver(fitText).observe(svg);
    fitText();
  }
  const q = <T extends Element>(k: string) => root.querySelector<T>(`[data-lg="${k}"]`)!;
  const curve = q<SVGPathElement>('curve');
  const grid = q<SVGGElement>('grid');
  const dot = q<SVGGElement>('dot');
  const c = q<SVGCircleElement>('c');
  const vx = q<SVGLineElement>('vx');
  const hy = q<SVGLineElement>('hy');
  const out = { r: q<HTMLElement>('r'), F: q<HTMLElement>('F'), ratio: q<HTMLElement>('ratio') };
  let qq = NaN; // |q₁q₂| della curva disegnata
  let fMax = 1;

  const force = (q1: number, q2: number, cm: number) =>
    coulombForces({ q: fromMicroCoulomb(q1), pos: vec(0, 0) }, { q: fromMicroCoulomb(q2), pos: vec(cm / 100, 0) }).magnitude;
  const sy = (n: number) => G.h - G.b - (Math.min(n, fMax) / fMax) * (G.h - G.t - G.b);

  const redraw = (q1: number, q2: number) => {
    fMax = force(q1, q2, R_RANGE[0]) * 1.05;
    const d: string[] = [];
    for (let cm = R_RANGE[0]; cm <= R_RANGE[1] + 1e-9; cm += 0.25) {
      d.push(`${d.length ? 'L' : 'M'}${sx(cm).toFixed(1)} ${sy(force(q1, q2, cm)).toFixed(1)}`);
    }
    curve.setAttribute('d', d.join(''));
    // Righe orizzontali a valori "tondi" (N), scelte in base al massimo.
    const step = fMax > 12 ? 5 : fMax > 5 ? 2 : fMax > 2 ? 1 : 0.5;
    let g = '';
    for (let n = step; n < fMax; n += step) {
      g += `<line x1="${G.l}" x2="${G.w - G.r}" y1="${sy(n)}" y2="${sy(n)}" class="lg-grid" />`;
      g += `<text x="${G.l - 6}" y="${sy(n) + 3}" class="lg-tick" text-anchor="end">${formatFixed(LANG, n, step < 1 ? 1 : 0)}</text>`;
    }
    grid.innerHTML = g;
  };

  const text = (n: HTMLElement, t: string) => {
    if (n.textContent !== t) n.textContent = t;
  };

  /**
   * Disegna il punto e i valori per le cariche q₁, q₂ (µC) a distanza `cm`.
   * `measured` (N): la forza vera dell'istante (campo con il ritardo); durante
   * l'onda il punto lascia la curva di Coulomb e ci torna quando il fronte è passato.
   */
  const show = (q1: number, q2: number, cm: number, measured?: number) => {
    const prod = Math.abs(q1 * q2);
    if (Number.isNaN(qq) || Math.abs(prod - qq) > 1e-6) {
      qq = prod;
      redraw(q1, q2);
    }
    const f = measured ?? force(q1, q2, cm);
    const x = sx(Math.min(R_RANGE[1], Math.max(R_RANGE[0], cm)));
    const y = sy(f);
    dot.style.opacity = '1';
    c.setAttribute('cx', x.toFixed(1));
    c.setAttribute('cy', y.toFixed(1));
    vx.setAttribute('x1', x.toFixed(1));
    vx.setAttribute('x2', x.toFixed(1));
    vx.setAttribute('y1', y.toFixed(1));
    vx.setAttribute('y2', String(G.h - G.b));
    hy.setAttribute('x1', String(G.l));
    hy.setAttribute('x2', x.toFixed(1));
    hy.setAttribute('y1', y.toFixed(1));
    hy.setAttribute('y2', y.toFixed(1));
    text(out.r, `${formatFixed(LANG, cm, 1)} cm`);
    text(out.F, formatSci(LANG, f, 'N'));
    text(out.ratio, `× ${formatFixed(LANG, f / force(q1, q2, R_REF), 2)}`);
  };

  // Cariche del capitolo 03 (le ultime viste nel suo stato).
  let lastQ = { q1: 2, q2: 2 };

  return (s) => {
    // Il grafico segue la scena solo nello stato del capitolo 03 (frecce in
    // scala lineare, arrowLinear = 1). Fuori da quello stato (prima o dopo il
    // capitolo, quando la scena sta già cambiando ma il grafico è ancora
    // visibile) mostra il valore del capitolo dal lato in cui si trova: 30 cm
    // se il grafico deve ancora arrivare, 7,5 cm se è già passato. Così anche
    // scorrendo veloce non resta congelato su un valore intermedio.
    if (s.arrowLinear < 0.999) {
      const passed = root.getBoundingClientRect().top < window.innerHeight / 2;
      show(lastQ.q1, lastQ.q2, passed ? R_END : R_REF);
      return;
    }
    if (s.q2Visible < 0.5 || s.q1 === 0 || s.q2 === 0) {
      dot.style.opacity = '0';
      return;
    }
    lastQ = { q1: s.q1, q2: s.q2 };
    const [f1, f2] = forcesOf(s);
    show(s.q1, s.q2, toCm(Math.abs(s.x2 - s.x1)), Math.max(Math.abs(f1), Math.abs(f2)));
  };
}
