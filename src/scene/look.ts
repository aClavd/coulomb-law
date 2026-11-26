/**
 * Grafica della scena: valori scelti dall'utente nella pagina /lookdev.html
 * (JSON di "copia valori", 2026-11-20, con conversione sRGB accesa, luce minima
 * 0,025, esposizione 0,9, teste piccole, impulso 0,7 e lunghezza delle scie
 * ∝ velocità³). Le descrizioni sono in DESIGN.md §4.
 */
export const LOOK = {
  /**
   * Particelle del campo: luce e grandezza in funzione di log10|E| (N/C).
   * t = ((log|E| − eMin) / (eMax − eMin))^curve, poi da min a max.
   */
  intensity: { eMin: 4.2, eMax: 7.4, curve: 1.8, lightMin: 0.025, lightMax: 1.5, sizeMin: 0.03, sizeMax: 0.045, maxPx: 5 },
  /** Bloom: soglia sulla luce lineare (solo le parti luminose), risoluzione di partenza in frazione del canvas. */
  bloom: {
    desktop: { threshold: 0.8, strength: 0.7, radius: 0.4, resolution: 0.5 },
    mobile: { threshold: 0.8, strength: 0.55, radius: 0.3, resolution: 0.25 },
  },
  /**
   * Profondità: grandezza e luce ∝ (fuoco / distanza)^esponente; sfocatura fino a
   * blurPx (px CSS) per i punti a `range` unità o più dal piano di fuoco (quello
   * delle cariche), con la luce in parte conservata (keepLight).
   */
  depth: { size: 0.5, light: 1, focus: 0, range: 3, blurPx: 5, keepLight: 0.6 },
  /**
   * Scie a cometa: lunghezza = velocità × duration × (v / vMax)^(speedExp − 1),
   * tetto maxPx (px CSS). Dove la scena è ingrandita più di pxPerUnitRef px per
   * unità (inquadratura del cap. 02 a 1440×900) la durata si accorcia di
   * (pxPerUnitRef / px per unità)^zoomExp: nel cap. 01, dove l'inquadratura
   * contiene solo campo intenso, lontano dalla carica restano quasi puntini.
   */
  trails: { duration: 0.12, maxPx: 22, tailLight: 0.5, falloff: 1.2, width: 0.5, speedExp: 3, pxPerUnitRef: 277, zoomExp: 1.5 },
  /** Uscita: ACES con questa esposizione, poi conversione sRGB (colori come theme.ts). */
  output: { exposure: 0.9 },
  /**
   * Frecce delle forze: strato opaco sopra la scena (arrowLayer.ts), fuori dal
   * bloom, nel colore di theme.ts. Larghezza del tratto e bordo del colore di
   * fondo che le stacca dal fascio del campo (px CSS).
   */
  arrows: { widthPx: 3, borderPx: 0 },
  /** Luce dei punti di carica delle sferette, del campo, e impulso ogni 6 s. */
  scene: { chargeLight: 2.2, fieldLight: 1, pulse: 0.7 },
  /**
   * Onda del campo quando le cariche si spostano (physics/retarded.ts):
   * c′ = luce rallentata (m/s) e durata degli spostamenti a tempo fisso (s).
   * Cap. 03: c′ = 70 cm/s e 1,2 s, così il picco della forza resta ~×1,08.
   * kinkLight: luce in più dove le linee piegano (|E_rad| / |E|).
   * reach: oltre questa distanza (m) dalle cariche la scena non si vede più.
   */
  wave: { ch03: { c: 0.7, duration: 1.2 }, lab: { c: 0.35, duration: 1.05, maxSpeed: 0.8 }, kinkLight: 2, reach: 1.2 },
};
