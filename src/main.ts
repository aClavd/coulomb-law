import './style.css';
import { mountSim2D } from './sim2d/sim2d';

// Fase 2: pagina provvisoria con la sola simulazione 2D.
// Nella Fase 3 diventerà una delle sezioni dello scrollytelling.
const app = document.querySelector<HTMLElement>('#app');
if (app) {
  app.innerHTML = `
    <section class="section" aria-labelledby="sim2d-title">
      <header class="section-head">
        <p class="eyebrow">Simulazione 2D</p>
        <h2 id="sim2d-title">Due cariche, una forza</h2>
        <p class="lede">Sposta le cariche e cambiane valore e segno: le forze su q₁ e q₂ hanno sempre lo stesso modulo e verso opposto.</p>
      </header>
      <div id="sim2d"></div>
    </section>
  `;
  mountSim2D(app.querySelector<HTMLElement>('#sim2d')!);
}
