import './style.css';
import { coulombForces, fromMicroCoulomb, formatSci, vec } from './physics';

// Fase 1: pagina segnaposto che usa il modulo di fisica, per verificare che
// tutto sia collegato. Verrà sostituita dalle sezioni nelle fasi successive.
const { magnitude } = coulombForces(
  { q: fromMicroCoulomb(1), pos: vec(0, 0) },
  { q: fromMicroCoulomb(1), pos: vec(0.1, 0) },
);

const app = document.querySelector<HTMLElement>('#app');
if (app) {
  app.innerHTML = `
    <section class="placeholder">
      <h1>Coulomb <span class="pos">L</span>A<span class="neg">W</span></h1>
      <p>Fase 1 · setup e fisica</p>
      <p>Due cariche da 1 µC a 10 cm: <code>F = ${formatSci(magnitude, 'N')}</code></p>
    </section>
  `;
}
