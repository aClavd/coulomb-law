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
  formatSci,
  fromMicroCoulomb,
  inducedForceFraction,
  toCm,
} from '../physics';
import { LAB } from '../lab/model';
import { LOOK } from '../scene/look';
import { FLOW, totalPoints } from '../scene/budget';
import { flowCount } from '../scene/fieldFlow';

/** Articolo determinativo davanti a un numero scritto in cifre: "il 2%", "lo 0,3%", "l'8%", "l'11%". */
export function articleFor(num: string): string {
  if (/^0/.test(num)) return 'lo ';
  if (/^8/.test(num) || /^11?(,|$)/.test(num)) return "l'";
  return 'il ';
}

/** Cariche del capitolo 02 (±2 µC): quelle con cui si stima ΔF/F. */
const Q_CH02 = fromMicroCoulomb(2);

/** Percentuale della forza in più dovuta all'induzione a distanza r (m), arrotondata a una cifra. */
const inducedPercent = (r: number, floor = false) => formatApprox(100 * inducedForceFraction(Q_CH02, -Q_CH02, r), floor);

/** Numero intero con il punto delle migliaia (19.404, 7.660: toLocaleString('it-IT') non lo mette sotto 10.000). */
const thousands = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function taraturaValues() {
  const c = LOOK.wave.ch03.c;
  const p10 = inducedPercent(0.1);
  const p20 = inducedPercent(0.2);
  const pMin = inducedPercent(LAB.rMin, true);
  return {
    k: formatSci(K, 'N·m²/C²', 5),
    radiusCm: formatFixed(toCm(SPHERE_RADIUS), 2),
    /** c / c′ del capitolo 03 e del laboratorio, nello stesso formato della nota "luce rallentata". */
    slowdown: formatSci(C_LIGHT / c, '', 1),
    cPrimeCm: formatFixed(c * 100, 0),
    slowdownLab: formatSci(C_LIGHT / LOOK.wave.lab.c, '', 1),
    cPrimeLabCm: formatFixed(LOOK.wave.lab.c * 100, 0),
    /** "circa il 2% a 10 cm e lo 0,3% a 20 cm"; a r_min "oltre il 30%". */
    induced10: `${articleFor(p10)}${p10}%`,
    induced20: `${articleFor(p20)}${p20}%`,
    inducedMin: `oltre ${articleFor(pMin)}${pMin}%`,
    rMinCm: formatFixed(toCm(LAB.rMin), 0),
    pointsDesktop: thousands(totalPoints('desktop', flowCount(FLOW.desktop))),
    pointsMobile: thousands(totalPoints('mobile', flowCount(FLOW.mobile))),
    elementaryCharge: formatSci(E_CHARGE, 'C', 10),
  };
}
