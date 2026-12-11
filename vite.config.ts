import { defineConfig, type Plugin } from 'vite';
import { taratura } from './vite.taratura';
import { it } from './src/i18n/it';
import { en } from './src/i18n/en';

/**
 * Testi di index.html da src/i18n (titolo, descrizione, noscript): senza JavaScript la lingua non si
 * sceglie, quindi titolo e descrizione restano in italiano e il noscript ha le due lingue, una sotto l'altra.
 */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const i18nHtml = (): Plugin => ({
  name: 'coulomb-i18n-html',
  transformIndexHtml: (html) =>
    html
      .replace('%I18N_TITLE%', esc(it.meta.title))
      .replace('%I18N_DESCRIPTION%', esc(it.meta.description))
      .replace('%I18N_NOSCRIPT%', esc(it.meta.noscript))
      .replace('%I18N_NOSCRIPT_EN%', esc(en.meta.noscript ?? it.meta.noscript)),
});

/**
 * Build: Three.js e le librerie del movimento (GSAP, Lenis) in pezzi separati
 * dal codice del sito. Cambiano di rado, quindi dopo un aggiornamento del
 * sito il browser li riusa dalla cache. MediaPipe resta a parte (import()
 * dinamico, si carica solo con il pulsante del capitolo 05).
 * Three.js da solo supera i 500 kB minificati (530 kB, 131 kB compresso): il limite
 * dell'avviso è alzato apposta.
 */
export default defineConfig({
  // Valori della Taratura letti da file al momento della build (vite.taratura.ts).
  plugins: [taratura(), i18nHtml()],
  build: {
    chunkSizeWarningLimit: 560,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            { name: 'motion', test: /node_modules[\\/](gsap|lenis)[\\/]/ },
          ],
        },
      },
    },
  },
});
