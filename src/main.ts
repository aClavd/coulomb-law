import './style.css';
import './sections/sections.css';
import { initProgressBar, initSmoothScroll, ScrollTrigger } from './motion/motion';
import { heroMarkup, initHero } from './sections/hero';
import { conceptsMarkup, initConcepts } from './sections/concepts';
import { formulaMarkup, initFormula } from './sections/formula';
import { sim2dMarkup, sim3dMarkup, handMarkup, initSimHeads } from './sections/simSections';
import { closingMarkup, initClosing } from './sections/closing';
import { mountSim2D } from './sim2d/sim2d';

const app = document.querySelector<HTMLElement>('#app')!;

app.innerHTML = `
  <div class="progress" aria-hidden="true"><div class="progress-bar"></div></div>
  ${heroMarkup}
  ${conceptsMarkup}
  ${formulaMarkup}
  ${sim2dMarkup}
  ${sim3dMarkup}
  ${handMarkup}
  ${closingMarkup}
`;

const q = (sel: string) => app.querySelector<HTMLElement>(sel)!;

initSmoothScroll();
initProgressBar(q('.progress-bar'));
initHero(q('.hero'));
initConcepts(q('#concetti'));
initFormula(q('#formula'));
initSimHeads(app);
initClosing(q('#riepilogo'));
mountSim2D(q('#sim2d'));

// I font e il layout definitivo possono spostare le sezioni: ricalcola i trigger.
window.addEventListener('load', () => ScrollTrigger.refresh());
