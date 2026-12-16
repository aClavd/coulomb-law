/**
 * Modo anteprima (`?anteprima=1`): il sito dentro un iframe del portfolio.
 * Niente intro (si parte dal primo blocco del capitolo 02, con le due cariche
 * già in scena), niente webcam né pulsante che la chiede (capitolo 05 con gli
 * slider), scroll del browser invece di Lenis (dentro un iframe lo scroll
 * nativo passa da solo alla pagina che lo contiene, in cima e in fondo), link
 * esterni in una scheda nuova. Il sito non ha audio.
 */
export const PREVIEW = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('anteprima') === '1';

/** Il sito intero (senza `?anteprima`), per aprirlo in una scheda nuova; `hash` per esempio '#cap-05'. */
export function fullSiteUrl(hash = ''): string {
  const url = new URL(window.location.href);
  url.searchParams.delete('anteprima');
  url.hash = hash;
  return url.href;
}
