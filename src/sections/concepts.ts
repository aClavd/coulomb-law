import { staggerReveal } from '../motion/motion';

const pair = (a: '+' | '−', b: '+' | '−', arrows: 'out' | 'in') => {
  const cls = (s: string) => (s === '+' ? 'pos' : 'neg');
  // Frecce: verso l'esterno (repulsione) o verso l'interno (attrazione).
  const left = arrows === 'out' ? 'M 27 30 L 3 30' : 'M 53 30 L 77 30';
  const right = arrows === 'out' ? 'M 133 30 L 157 30' : 'M 107 30 L 83 30';
  return `
    <svg viewBox="0 0 160 60" class="concept-art" aria-hidden="true">
      <path d="${left}" class="concept-arrow" marker-end="url(#arrowhead)" />
      <path d="${right}" class="concept-arrow" marker-end="url(#arrowhead)" />
      <circle cx="40" cy="30" r="13" class="concept-dot ${cls(a)}" />
      <text x="40" y="31" class="concept-sign ${cls(a)}">${a}</text>
      <circle cx="120" cy="30" r="13" class="concept-dot ${cls(b)}" />
      <text x="120" y="31" class="concept-sign ${cls(b)}">${b}</text>
    </svg>`;
};

export const conceptsMarkup = `
  <section class="section" id="concetti" aria-labelledby="concepts-title">
    <svg width="0" height="0" aria-hidden="true" style="position:absolute">
      <defs>
        <marker id="arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
        </marker>
      </defs>
    </svg>
    <header class="section-head">
      <p class="eyebrow">Concetti base</p>
      <h2 id="concepts-title">Prima della formula</h2>
      <p class="lede">Quattro idee bastano per leggere tutto il resto della pagina.</p>
    </header>
    <div class="concepts">
      <article class="card" data-card>
        <svg viewBox="0 0 160 60" class="concept-art" aria-hidden="true">
          <circle cx="80" cy="30" r="15" class="concept-dot pos" />
          <text x="80" y="31" class="concept-sign pos">q</text>
        </svg>
        <h3>La carica elettrica</h3>
        <p>È una proprietà della materia e si misura in coulomb (C). Un coulomb è enorme: qui useremo i microcoulomb, 1 µC = 10⁻⁶ C. La carica più piccola libera in natura è quella dell'elettrone, e = 1,602 × 10⁻¹⁹ C.</p>
      </article>
      <article class="card" data-card>
        <svg viewBox="0 0 160 60" class="concept-art" aria-hidden="true">
          <circle cx="50" cy="30" r="13" class="concept-dot pos" />
          <text x="50" y="31" class="concept-sign pos">+</text>
          <circle cx="110" cy="30" r="13" class="concept-dot neg" />
          <text x="110" y="31" class="concept-sign neg">−</text>
        </svg>
        <h3>Due segni</h3>
        <p>Le cariche sono <strong class="pos">positive</strong> (come i protoni) o <strong class="neg">negative</strong> (come gli elettroni). In tutta la pagina il caldo indica il positivo, il freddo il negativo.</p>
      </article>
      <article class="card" data-card>
        ${pair('+', '+', 'out')}
        <h3>Segni uguali si respingono</h3>
        <p>Due cariche dello stesso segno si spingono lontano l'una dall'altra, lungo la retta che le unisce.</p>
      </article>
      <article class="card" data-card>
        ${pair('+', '−', 'in')}
        <h3>Segni opposti si attraggono</h3>
        <p>Una carica positiva e una negativa si tirano l'una verso l'altra. La forza su ciascuna ha lo stesso modulo e verso opposto.</p>
      </article>
    </div>
  </section>
`;

export function initConcepts(root: HTMLElement): void {
  staggerReveal(root.querySelectorAll('[data-card]'));
}
