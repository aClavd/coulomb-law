import { C_LIGHT, formatSci } from '../physics';
import type { SceneHandle } from '../scene/scene';

/**
 * Nota "luce rallentata" in un angolo (capitolo 03): compare solo mentre c'è
 * un'onda del campo, con il fattore vero c / c′ calcolato dal c′ della sezione
 * (LOOK.wave in look.ts). Solo comparsa e scomparsa in opacità; con riduci
 * movimento non c'è onda, quindi nemmeno la nota.
 *
 * Lettori di schermo: niente regione live (l'onda parte tre volte nel
 * capitolo 03 e annunciarla ogni volta sarebbe rumore). Mentre è visibile la
 * nota è nell'albero di accessibilità e si legge come testo normale; quando è
 * nascosta ha aria-hidden.
 */
export const slowLightText = (c: number): string => `luce rallentata di circa ${formatSci(C_LIGHT / c, '', 1)} volte`;

export const slowLightMarkup = `<p class="slow-light mono" aria-hidden="true"></p>`;

export function initSlowLight(el: HTMLElement, scene: SceneHandle): void {
  scene.onWave((c) => {
    if (c !== null) el.textContent = slowLightText(c);
    el.classList.toggle('is-on', c !== null);
    el.setAttribute('aria-hidden', c === null ? 'true' : 'false');
  });
}
