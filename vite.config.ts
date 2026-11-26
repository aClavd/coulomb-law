import { defineConfig } from 'vite';
import { taratura } from './vite.taratura';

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
  plugins: [taratura()],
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
