import { gsap, mm, MEDIA, PARALLAX_MAX, STAGGER } from '../motion/motion';

/**
 * Hero: titolo + due cariche su tre livelli di profondità.
 * Ogni livello ha data-depth ∈ (0, 1]: lo spostamento è depth × PARALLAX_MAX,
 * quindi il massimo assoluto è PARALLAX_MAX px (clamp implicito: il progresso
 * di ScrollTrigger è sempre tra 0 e 1).
 */
export const heroMarkup = `
  <section class="hero" aria-labelledby="hero-title">
    <div class="hero-visual" aria-hidden="true">
      <div class="hero-layer hero-grid" data-depth="0.35"></div>
      <div class="hero-layer" data-depth="0.65">
        <svg class="hero-field" viewBox="-300 -160 600 320" preserveAspectRatio="xMidYMid meet">
          ${[40, 75, 115, 160]
            .map(
              (a) => `
            <path d="M -110 0 C -60 ${-a * 1.35}, 60 ${-a * 1.35}, 110 0" />
            <path d="M -110 0 C -60 ${a * 1.35}, 60 ${a * 1.35}, 110 0" />`,
            )
            .join('')}
          <path d="M -110 0 L 110 0" />
        </svg>
      </div>
      <div class="hero-layer hero-charges" data-depth="1">
        <span class="hero-charge hero-charge--pos" data-idle="1">+</span>
        <span class="hero-charge hero-charge--neg" data-idle="-1">−</span>
      </div>
    </div>

    <div class="hero-copy">
      <p class="eyebrow" data-reveal>Fisica 2 · Elettrostatica</p>
      <h1 id="hero-title" data-reveal>Coulomb <span class="pos">LAW</span></h1>
      <p class="hero-sub" data-reveal>Due cariche, una forza. Scorri per scoprire come si attraggono, come si respingono e perché basta raddoppiare la distanza per dividere la forza per quattro.</p>
      <p class="hero-cue" data-reveal><span aria-hidden="true">↓</span> Scorri</p>
    </div>
  </section>
`;

export function initHero(root: HTMLElement): void {
  const layers = root.querySelectorAll<HTMLElement>('.hero-layer');
  const reveal = root.querySelectorAll<HTMLElement>('[data-reveal]');
  const charges = root.querySelectorAll<HTMLElement>('[data-idle]');

  mm.add(MEDIA.motion, () => {
    // Titolo e sottotitolo: reveal a cascata all'apertura.
    gsap.from(reveal, { opacity: 0, y: 28, duration: 0.9, ease: 'power3.out', stagger: STAGGER, delay: 0.15 });

    // Parallax controllato: 3 livelli, velocità diverse, massimo PARALLAX_MAX px.
    layers.forEach((layer) => {
      const depth = Math.min(1, Math.max(0, Number(layer.dataset.depth) || 0));
      gsap.to(layer, {
        y: -PARALLAX_MAX * depth,
        ease: 'none',
        scrollTrigger: { trigger: root, start: 'top top', end: 'bottom top', scrub: true },
      });
    });

    // Le due cariche "respirano" avvicinandosi e allontanandosi (solo transform).
    charges.forEach((c) => {
      gsap.to(c, { x: 10 * Number(c.dataset.idle), duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    });
  });
}
