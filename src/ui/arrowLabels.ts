import type { ArrowLabel, SceneHandle } from '../scene/scene';
import { LABEL_GAP } from '../scene/framing';

/**
 * Etichette ×1 / ×4 / ×16 sopra la punta delle frecce (capitolo 03):
 * quante volte la parte di freccia fuori dalla carica contiene il segno
 * fantasma, cioè F / F(30 cm). Monospace 12 px, nel colore della carica.
 * Sono decorative per i lettori di schermo: lo stesso valore è scritto sotto
 * il grafico ("F / F(30 cm)").
 */
export const arrowLabelsMarkup = `
  <div class="arrow-labels" aria-hidden="true">
    <span class="arrow-label mono"></span><span class="arrow-label mono"></span>
  </div>
`;

export function initArrowLabels(root: HTMLElement, scene: SceneHandle): void {
  const els = [...root.querySelectorAll<HTMLElement>('.arrow-label')];
  const last = els.map(() => ({ text: '', cls: '', transform: '', opacity: '' }));
  scene.onFrame((labels: ArrowLabel[]) => {
    els.forEach((el, i) => {
      const l = labels[i];
      const prev = last[i]!;
      const opacity = l && l.alpha > 0.01 ? l.alpha.toFixed(3) : '0';
      if (opacity !== prev.opacity) el.style.opacity = prev.opacity = opacity;
      if (!l || opacity === '0') return;
      if (l.text !== prev.text) el.textContent = prev.text = l.text;
      const cls = `arrow-label mono ${l.q >= 0 ? 'pos' : 'neg'}`;
      if (cls !== prev.cls) el.className = prev.cls = cls;
      // Sopra la punta, più in alto della sferetta, allineata alla punta verso
      // l'interno: verso destra finisce alla punta (−100%), verso sinistra ci comincia.
      // Così sta dentro l'ingombro orizzontale di cariche e frecce.
      const y = l.top - LABEL_GAP;
      const transform = `translate3d(${l.x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(${l.dir > 0 ? '-100%' : '0'}, -100%)`;
      if (transform !== prev.transform) el.style.transform = prev.transform = transform;
    });
  });
}
