import { staggerReveal } from '../motion/motion';

/**
 * Sezioni delle simulazioni. Solo le intestazioni hanno il reveal:
 * dentro le simulazioni niente parallax né stagger (vedi CLAUDE.md).
 */
export const sim2dMarkup = `
  <section class="section" id="simulazione-2d" aria-labelledby="sim2d-title">
    <header class="section-head" data-head>
      <p class="eyebrow">Simulazione 2D</p>
      <h2 id="sim2d-title">Due cariche, una forza</h2>
      <p class="lede">Sposta le cariche e cambiane valore e segno: le forze su q₁ e q₂ hanno sempre lo stesso modulo e verso opposto.</p>
    </header>
    <div id="sim2d"></div>
  </section>
`;

export const sim3dMarkup = `
  <section class="section" id="simulazione-3d" aria-labelledby="sim3d-title">
    <header class="section-head" data-head>
      <p class="eyebrow">Simulazione 3D</p>
      <h2 id="sim3d-title">Il campo nello spazio</h2>
      <p class="lede">Le stesse due cariche, ma in tre dimensioni: il campo elettrico riempie tutto lo spazio attorno a loro.</p>
    </header>
    <div class="placeholder-box">In costruzione · Fase 4</div>
  </section>
`;

export const handMarkup = `
  <section class="section" id="hand-tracking" aria-labelledby="hand-title">
    <header class="section-head" data-head>
      <p class="eyebrow">Hand tracking</p>
      <h2 id="hand-title">La forza nelle tue mani</h2>
      <p class="lede">Con la webcam, pollice e indice diventano le due cariche: avvicinale e guarda la forza crescere.</p>
    </header>
    <div class="placeholder-box">In costruzione · Fase 5</div>
  </section>
`;

export function initSimHeads(root: HTMLElement): void {
  staggerReveal(root.querySelectorAll('[data-head]'));
}
