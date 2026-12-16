import { defineConfig, type Plugin } from 'vite';
import { taratura } from './vite.taratura';
import { it } from './src/i18n/it';
import { en } from './src/i18n/en';

/**
 * INDIRIZZO PUBBLICO DEL SITO: l'unico posto in cui è scritto. Ne escono og:url, <link rel="canonical"> e
 * l'URL assoluto dell'immagine di anteprima (og:image, twitter:image: chi crea le anteprime vuole URL assoluti).
 * Per cambiarlo (dominio rinominato o proprio): qui, oppure alla build con la variabile d'ambiente SITE_URL
 * (per esempio nelle impostazioni del progetto su Vercel), che vince su questo valore. Con la barra finale.
 */
const SITE_URL_DEFAULT = 'https://coulomb-law-nu.vercel.app/';
const SITE_URL = new URL(process.env.SITE_URL || SITE_URL_DEFAULT).href.replace(/\/?$/, '/');
/** Immagine di anteprima dei link, in public/ (si rifà con scripts/verify/anteprima.mjs). */
const OG_IMAGE = { file: 'og.jpg', width: 1200, height: 630 };

/**
 * Testi di index.html da src/i18n (titolo, descrizione, noscript, testo dell'immagine) e indirizzo del sito:
 * senza JavaScript la lingua non si sceglie, quindi titolo, descrizione e anteprime restano in italiano e il
 * noscript ha le due lingue, una sotto l'altra.
 */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const i18nHtml = (): Plugin => ({
  name: 'coulomb-i18n-html',
  transformIndexHtml: (html) =>
    html
      .replaceAll('%I18N_TITLE%', esc(it.meta.title))
      .replaceAll('%I18N_DESCRIPTION%', esc(it.meta.description))
      .replaceAll('%I18N_IMAGE_ALT%', esc(it.meta.imageAlt))
      .replaceAll('%I18N_NOSCRIPT%', esc(it.meta.noscript))
      .replaceAll('%I18N_NOSCRIPT_EN%', esc(en.meta.noscript ?? it.meta.noscript))
      .replaceAll('%SITE_URL%', esc(SITE_URL))
      .replaceAll('%OG_IMAGE_URL%', esc(new URL(OG_IMAGE.file, SITE_URL).href))
      .replaceAll('%OG_IMAGE_WIDTH%', String(OG_IMAGE.width))
      .replaceAll('%OG_IMAGE_HEIGHT%', String(OG_IMAGE.height)),
});

/**
 * Build: Three.js e GSAP in pezzi separati dal codice del sito. Cambiano di
 * rado, quindi dopo un aggiornamento del sito il browser li riusa dalla cache.
 * Lenis e MediaPipe restano a parte (import() dinamici: Lenis solo con mouse o
 * trackpad, motion.ts; MediaPipe solo con il pulsante del capitolo 05).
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
            { name: 'motion', test: /node_modules[\\/]gsap[\\/]/ },
          ],
        },
      },
    },
  },
});
