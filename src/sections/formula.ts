import { coulombScalar, formatSci, fromMicroCoulomb, fromCm } from '../physics';
import { gsap, mm, MEDIA } from '../motion/motion';

// ── Grafico F(r) per q₁ = q₂ = 1 µC, calcolato con il modulo di fisica ──────
const Q = fromMicroCoulomb(1);
const G = { w: 420, h: 280, l: 52, r: 18, t: 18, b: 44 };
const R_RANGE: [number, number] = [2, 30]; // cm
const F_MAX = 24; // N
const sx = (cm: number) => G.l + ((cm - R_RANGE[0]) / (R_RANGE[1] - R_RANGE[0])) * (G.w - G.l - G.r);
const sy = (n: number) => G.h - G.b - (n / F_MAX) * (G.h - G.t - G.b);
const F = (cm: number) => coulombScalar(Q, Q, fromCm(cm));

function curvePath(): string {
  const pts: string[] = [];
  for (let cm = R_RANGE[0]; cm <= R_RANGE[1] + 1e-9; cm += 0.1) {
    pts.push(`${pts.length ? 'L' : 'M'} ${sx(cm).toFixed(1)} ${sy(Math.min(F(cm), F_MAX)).toFixed(1)}`);
  }
  return pts.join(' ');
}

const marker = (cm: number, label: string, cls: string) => {
  const x = sx(cm);
  const y = sy(F(cm));
  return `
    <g class="fr-mark ${cls}">
      <line x1="${x}" y1="${y}" x2="${x}" y2="${G.h - G.b}" class="fr-guide" />
      <line x1="${G.l}" y1="${y}" x2="${x}" y2="${y}" class="fr-guide" />
      <circle cx="${x}" cy="${y}" r="5" />
      <text x="${x + 10}" y="${y - 8}">${label}</text>
    </g>`;
};

const graph = `
  <figure class="fr">
    <svg viewBox="0 0 ${G.w} ${G.h}" role="img" aria-labelledby="fr-cap">
      <defs>
        <clipPath id="fr-clip"><rect class="fr-clip-rect" x="${G.l}" y="0" width="${G.w - G.l}" height="${G.h}" /></clipPath>
      </defs>
      ${[0, 5, 10, 15, 20]
        .map(
          (n) => `<line x1="${G.l}" x2="${G.w - G.r}" y1="${sy(n)}" y2="${sy(n)}" class="fr-grid" />
                  <text x="${G.l - 10}" y="${sy(n) + 4}" class="fr-tick" text-anchor="end">${n}</text>`,
        )
        .join('')}
      ${[5, 10, 15, 20, 25, 30]
        .map((cm) => `<text x="${sx(cm)}" y="${G.h - G.b + 18}" class="fr-tick" text-anchor="middle">${cm}</text>`)
        .join('')}
      <line x1="${G.l}" y1="${G.h - G.b}" x2="${G.w - G.r}" y2="${G.h - G.b}" class="fr-axis" />
      <line x1="${G.l}" y1="${G.t}" x2="${G.l}" y2="${G.h - G.b}" class="fr-axis" />
      <text x="${G.w - G.r}" y="${G.h - 6}" class="fr-label" text-anchor="end">r (cm)</text>
      <text x="${G.l - 40}" y="${G.t + 2}" class="fr-label">F (N)</text>
      <path d="${curvePath()}" class="fr-curve" clip-path="url(#fr-clip)" />
      ${marker(5, `r = 5 cm · ${formatSci(F(5), 'N')}`, 'fr-mark--a')}
      ${marker(10, `r = 10 cm · ${formatSci(F(10), 'N')}  (÷4)`, 'fr-mark--b')}
    </svg>
    <figcaption id="fr-cap">F(r) per due cariche da 1 µC: raddoppiando r da 5 a 10 cm la forza passa da ${formatSci(F(5), 'N')} a ${formatSci(F(10), 'N')}, cioè un quarto.</figcaption>
  </figure>
`;

const steps = [
  {
    term: null,
    title: 'La legge di Coulomb',
    text: 'Una sola riga descrive la forza tra due cariche puntiformi ferme. Leggiamola un termine alla volta.',
  },
  {
    term: 'F',
    title: 'F · la forza',
    text: 'Il modulo della forza, in newton. È identico sulle due cariche: ciascuna spinge o tira l\'altra con la stessa intensità e verso opposto (terza legge di Newton).',
  },
  {
    term: 'k',
    title: 'k · la costante di Coulomb',
    text: 'k = 8,99 × 10⁹ N·m²/C², cioè 1/(4πε₀). È enorme: per questo bastano pochi microcoulomb per avere forze che si sentono.',
  },
  {
    term: 'q',
    title: 'q₁ · q₂ · il prodotto delle cariche',
    text: 'Raddoppi una carica, raddoppia la forza. Il segno del prodotto dice il tipo di interazione: positivo → repulsione, negativo → attrazione.',
  },
  {
    term: 'r',
    title: 'r² · il quadrato della distanza',
    text: 'La forza cala con il quadrato della distanza: a distanza doppia diventa un quarto, a distanza tripla un nono. Il grafico lo mostra.',
  },
] as const;

export const formulaMarkup = `
  <section class="formula" id="formula" aria-labelledby="formula-title">
    <div class="formula-pin">
      <div class="formula-main">
        <p class="eyebrow">La formula</p>
        <h2 id="formula-title" class="sr-only">La legge di Coulomb</h2>
        <p class="eq" aria-label="F uguale k per q1 per q2 diviso r al quadrato">
          <span class="eq-term" data-term="F"><i>F</i></span>
          <span class="eq-op">=</span>
          <span class="eq-term" data-term="k"><i>k</i></span>
          <span class="eq-op">·</span>
          <span class="eq-frac">
            <span class="eq-term" data-term="q"><i>q</i>₁ · <i>q</i>₂</span>
            <span class="eq-term" data-term="r"><i>r</i>²</span>
          </span>
        </p>
        <ol class="formula-steps">
          ${steps
            .map(
              (s, i) => `
            <li class="formula-step" data-step="${i}">
              <h3>${s.title}</h3>
              <p>${s.text}</p>
            </li>`,
            )
            .join('')}
        </ol>
      </div>
      ${graph}
    </div>
  </section>
`;

export function initFormula(root: HTMLElement): void {
  const pin = root.querySelector<HTMLElement>('.formula-pin')!;
  const terms = [...root.querySelectorAll<HTMLElement>('[data-term]')];
  const stepEls = [...root.querySelectorAll<HTMLElement>('[data-step]')];
  const clip = root.querySelector<SVGRectElement>('.fr-clip-rect')!;
  const marks = root.querySelectorAll<SVGGElement>('.fr-mark');

  mm.add(MEDIA.motion, () => {
    root.classList.add('is-pinned');
    gsap.set(stepEls.slice(1), { opacity: 0, y: 16 });
    gsap.set(clip, { scaleX: 0, transformOrigin: '0% 50%' });
    gsap.set(marks, { opacity: 0 });

    const tl = gsap.timeline({
      defaults: { ease: 'power2.out', duration: 0.4 },
      scrollTrigger: { trigger: pin, pin: true, start: 'top top', end: '+=320%', scrub: true },
    });

    steps.forEach((s, i) => {
      if (i === 0) return;
      const at = i; // un'unità di timeline per passo
      const active = terms.find((t) => t.dataset.term === s.term);
      const others = terms.filter((t) => t !== active);
      tl.to(others, { opacity: 0.25, scale: 1 }, at);
      if (active) tl.to(active, { opacity: 1, scale: 1.12 }, at);
      tl.to(stepEls[i - 1]!, { opacity: 0, y: -16 }, at);
      tl.to(stepEls[i]!, { opacity: 1, y: 0 }, at + 0.1);
    });

    // Il grafico si disegna lungo tutto il pin; i punti r e 2r compaiono con il termine r².
    tl.to(clip, { scaleX: 1, ease: 'none', duration: 3.6 }, 0.6);
    tl.to(marks, { opacity: 1, stagger: 0.25 }, steps.length - 1 + 0.3);
    tl.to({}, { duration: 0.6 }); // breve pausa prima di sbloccare

    return () => root.classList.remove('is-pinned');
  });
}
