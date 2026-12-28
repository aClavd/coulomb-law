/** Valore di `?anteprima` nell'indirizzo ('1', 'laboratorio' o null). */
const MODE = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('anteprima');

/**
 * Modo anteprima (`?anteprima=1`): il sito dentro un iframe del portfolio.
 * Niente intro (si parte dal primo blocco del capitolo 02, con le due cariche
 * già in scena), niente webcam né pulsante che la chiede (capitolo 05 con gli
 * slider), scroll del browser invece di Lenis (dentro un iframe lo scroll
 * nativo passa da solo alla pagina che lo contiene, in cima e in fondo), link
 * esterni in una scheda nuova. Il sito non ha audio.
 */
export const PREVIEW = MODE === '1';

/**
 * Solo il laboratorio (`?anteprima=laboratorio`), per un iframe piccolo del portfolio (circa 864×540):
 * si monta solo il capitolo 04, senza intro, altri capitoli, indicatore, testi, selettore di lingua né
 * webcam. Scena sopra, in basso le letture in una riga, gli slider in fila e i pulsanti. La pagina non
 * scorre (rotella e trackpad passano alla pagina esterna); trascinare le cariche e girare la vista
 * funziona. Pronto: `postMessage('lab-pronto')` alla pagina esterna, senza dati. Il disegno si ferma
 * quando l'iframe non si vede.
 */
export const LAB_ONLY = MODE === 'laboratorio';

/** Un modo per l'iframe del portfolio, qualunque: scroll del browser invece di Lenis. */
export const EMBEDDED = PREVIEW || LAB_ONLY;

/** Il sito intero (senza `?anteprima`), per aprirlo in una scheda nuova; `hash` per esempio '#cap-05'. */
export function fullSiteUrl(hash = ''): string {
  const url = new URL(window.location.href);
  url.searchParams.delete('anteprima');
  url.hash = hash;
  return url.href;
}
