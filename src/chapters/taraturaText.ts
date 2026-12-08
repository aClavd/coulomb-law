/**
 * Valori calcolati della "Taratura dello strumento" (modulo puro, testato):
 * tutto quello che nel testo approvato sta tra [parentesi quadre] e si ricava
 * dal codice. I valori letti da file al momento della build (data, test,
 * misura di perf.mjs, licenze, peso) arrivano da vite.taratura.ts.
 */
import {
  C_LIGHT,
  E_CHARGE,
  K,
  SPHERE_RADIUS,
  formatApprox,
  formatFixed,
  formatInt,
  formatSci,
  fromMicroCoulomb,
  inducedForceFraction,
  toCm,
} from '../physics';
import { LAB } from '../lab/model';
import { LOOK } from '../scene/look';
import { FLOW, totalPoints } from '../scene/budget';
import { flowCount } from '../scene/fieldFlow';
import type { Lang } from '../i18n/messages';

/** Articolo determinativo davanti a un numero scritto in cifre: "il 2%", "lo 0,3%", "l'8%", "l'11%". */
export function articleFor(num: string): string {
  if (/^0/.test(num)) return 'lo ';
  if (/^8/.test(num) || /^11?(,|$)/.test(num)) return "l'";
  return 'il ';
}

/** Cariche del capitolo 02 (±2 µC): quelle con cui si stima ΔF/F. */
const Q_CH02 = fromMicroCoulomb(2);

/**
 * Percentuale della forza in più dovuta all'induzione a distanza r (m), arrotondata a una cifra.
 * In italiano con l'articolo («il 2%», «lo 0,3%»: dipende dal numero, quindi lo scrive il codice),
 * in inglese solo il numero («2%»). Il testo intorno è in i18n (taratura.simplified).
 */
const inducedPercent = (lang: Lang, r: number, floor = false) => {
  const n = formatApprox(lang, 100 * inducedForceFraction(Q_CH02, -Q_CH02, r), floor);
  return lang === 'it' ? `${articleFor(n)}${n}%` : `${n}%`;
};

export function taraturaValues(lang: Lang) {
  const c = LOOK.wave.ch03.c;
  return {
    k: formatSci(lang, K, 'N·m²/C²', 5),
    radiusCm: formatFixed(lang, toCm(SPHERE_RADIUS), 2),
    /** c / c′ del capitolo 03 e del laboratorio, nello stesso formato della nota "luce rallentata". */
    slowdown: formatSci(lang, C_LIGHT / c, '', 1),
    cPrimeCm: formatFixed(lang, c * 100, 0),
    slowdownLab: formatSci(lang, C_LIGHT / LOOK.wave.lab.c, '', 1),
    cPrimeLabCm: formatFixed(lang, LOOK.wave.lab.c * 100, 0),
    /** "circa il 2% a 10 cm e lo 0,3% a 20 cm"; a r_min "oltre il 30%" (per difetto). */
    induced10: inducedPercent(lang, 0.1),
    induced20: inducedPercent(lang, 0.2),
    inducedMin: inducedPercent(lang, LAB.rMin, true),
    rMinCm: formatFixed(lang, toCm(LAB.rMin), 0),
    pointsDesktop: formatInt(lang, totalPoints('desktop', flowCount(FLOW.desktop))),
    pointsMobile: formatInt(lang, totalPoints('mobile', flowCount(FLOW.mobile))),
    elementaryCharge: formatSci(lang, E_CHARGE, 'C', 10),
  };
}
