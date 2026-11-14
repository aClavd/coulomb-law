import { staggerReveal } from '../motion/motion';

const points = [
  ['F ∝ q₁·q₂', 'Raddoppi una carica, raddoppia la forza. Segni uguali si respingono, segni opposti si attraggono.'],
  ['F ∝ 1/r²', 'A distanza doppia la forza diventa un quarto: cala in fretta, ma non si annulla mai.'],
  ['F₁ = −F₂', 'Le due cariche subiscono forze uguali in modulo e opposte in verso, lungo la retta che le unisce.'],
  ['E = Σ Eᵢ', 'Il campo di più cariche è la somma dei campi di ciascuna: le linee di campo lo rendono visibile.'],
] as const;

export const closingMarkup = `
  <section class="section closing" id="riepilogo" aria-labelledby="closing-title">
    <header class="section-head">
      <p class="eyebrow">Riepilogo</p>
      <h2 id="closing-title">Cosa portarsi via</h2>
    </header>
    <ul class="summary">
      ${points
        .map(
          ([f, t]) => `
        <li class="summary-item" data-summary>
          <span class="summary-formula">${f}</span>
          <span>${t}</span>
        </li>`,
        )
        .join('')}
    </ul>
    <p class="closing-note" data-summary>
      Modello ideale: cariche puntiformi, nel vuoto, senza effetti magnetici. Il prossimo passo naturale? Mettere le cariche in moto e scoprire il campo magnetico.
    </p>
    <footer class="site-footer">Coulomb LAW · progetto di portfolio</footer>
  </section>
`;

export function initClosing(root: HTMLElement): void {
  staggerReveal(root.querySelectorAll('[data-summary]'));
}
