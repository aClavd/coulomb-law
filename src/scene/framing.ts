import { SPHERE_RADIUS, coulombForces, formatFixed, fromMicroCoulomb, logScale, vec } from '../physics';
import type { Lang } from '../i18n/messages';
import type { SceneState } from './state';

/**
 * Inquadratura automatica della scena. Modulo puro (niente DOM, niente
 * Three.js): è testato in framing.test.ts.
 *
 * La scena deve stare nello spazio libero tra la colonna di testo e il
 * pannello letture (il "frame", in px CSS). A ogni frame si cerca la distanza
 * della camera e lo spostamento dell'immagine (setViewOffset) tali che le
 * cariche E le frecce delle forze stiano dentro il frame, con la coppia di
 * riferimento più grande possibile ma non oltre `pairMax` della larghezza.
 *
 * Coordinate di scena: 1 unità = 10 cm (WORLD), cariche sull'asse x.
 */

export const WORLD = 10;

/**
 * Raggio delle sferette (unità di scena): FISSO e uguale per tutte, perché le
 * cariche sono sferette conduttrici (SPHERE_RADIUS = 1,75 cm < r_min/2).
 * Il valore di |q| si legge dalla densità dei punti sulla superficie.
 */
export const CHARGE_RADIUS = SPHERE_RADIUS * WORLD;

/** Raggi da disegnare per le due cariche: sempre CHARGE_RADIUS (< r/2 per ogni r ≥ 4 cm). */
export function chargeRadii(_s?: Pick<SceneState, 'q1' | 'q2' | 'x1' | 'x2' | 'q2Visible'>): [number, number] {
  return [CHARGE_RADIUS, CHARGE_RADIUS];
}

/** Rettangolo in px CSS (origine in alto a sinistra). */
export interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface View {
  /** Angoli della camera in gradi (attorno al centro della composizione). */
  yaw: number;
  pitch: number;
  /** Campo visivo verticale (gradi). */
  fov: number;
  /** Dimensioni della finestra (px CSS). */
  width: number;
  height: number;
}

export interface Fit {
  /** Punto guardato (x, unità di scena). */
  cx: number;
  /** Distanza della camera (unità di scena). */
  dist: number;
  /** Spostamento dell'immagine per setViewOffset (px CSS). */
  offX: number;
  offY: number;
}

export type P3 = readonly [number, number, number];

// ── Frecce delle forze ─────────────────────────────────────────────────────
// Ogni freccia parte dalla superficie della carica su cui agisce (centro +
// R · verso della forza) e punta nel verso della forza. La sua lunghezza
// ("est.", in unità di scena) si misura da lì. Due scale, mescolate da `arrowLinear` (0–1):
// - logaritmica (racconto e laboratorio): est. tra 0,16 e 0,30 unità (< 2 raggi);
// - lineare (capitolo 03): est. proporzionale a F, con un segno fantasma alla
//   lunghezza che la freccia ha a 30 cm (×1, poi ×4 e ×16 dimezzando r).
// I numeri del pannello restano quelli veri: questa è solo scala visiva.
// Nessuna parte della freccia sta sopra un conduttore: la punta a V parte oltre
// la superficie. Con est. ≥ ARROW_MIN_EXT la punta è intera e resta un pezzo
// d'asta visibile; dove la freccia è più corta (mentre compare, ×1 del cap. 03,
// attrazione a pochi cm) la punta si rimpicciolisce in proporzione (`head`).

/** Mappa logaritmica del modulo della forza in [0, 1] (solo per il disegno). */
const ARROW_LOG = { vMin: 0.01, vMax: 30, minLen: 0, maxLen: 1 };
/** Punta della freccia (unità di scena): lunghezza dei due tratti e semiapertura (rad). */
export const HEAD_LEN = 0.13;
export const HEAD_ANGLE = 0.46;
/**
 * Lunghezza minima con la punta intera: la punta lungo l'asse (0,13 · cos 0,46 ≈ 0,117)
 * più 0,043 di asta visibile (≈ R/4, ~12 px nel cap. 02 a 1440×900).
 */
export const ARROW_MIN_EXT = 0.16;
/** Scala logaritmica: lunghezza (unità di scena) da 0,16 (forze minime) a 0,30 (massime), cioè < 2 raggi. */
const LOG_MIN = ARROW_MIN_EXT;
const LOG_SPAN = 0.3 - ARROW_MIN_EXT;
/** Scala lineare: forza di riferimento (±2 µC a 30 cm, N) e sua sporgenza (unità di scena). */
export const LINEAR_REF_FORCE = (8.9875e9 * 2e-6 * 2e-6) / (0.3 * 0.3);
export const LINEAR_REF_EXT = 0.08;
/** Con l'attrazione la punta si ferma prima del guscio dell'altra carica (unità di scena). */
const CLEARANCE = 0.04;
/** Mezza lunghezza del segno fantasma (unità di scena). */
export const GHOST_HALF = 0.1;

export interface ArrowSpan {
  /** Coda (sulla superficie della carica, dal lato della forza) e punta sull'asse x (unità di scena). */
  tail: number;
  tip: number;
  /** Centro della carica su cui agisce (x, unità di scena). */
  center: number;
  /** Raggio del guscio (unità di scena). */
  r: number;
  /** Lunghezza dei tratti della punta (unità di scena): HEAD_LEN, o meno se la freccia è corta. */
  head: number;
  /** Carica su cui agisce (µC), per il colore. */
  q: number;
  /** Segno fantasma: x della lunghezza a 30 cm (solo scala lineare), e sua opacità (0–1). */
  ghost: number;
  ghostAlpha: number;
}

/**
 * Frecce delle forze per lo stato `s` (vuoto se non visibili).
 * `vis` (0–1) le fa crescere dalla superficie mentre compaiono, così l'inquadratura non salta.
 */
export function arrowSpans(s: SceneState, vis: number): ArrowSpan[] {
  if (vis <= 0.001) return [];
  const [fx1, fx2] = forcesOf(s);
  if (fx1 === 0 && fx2 === 0) return [];
  const lin = Math.min(1, Math.max(0, s.arrowLinear));
  const d = Math.abs(s.x2 - s.x1) * WORLD;
  const [ra, rb] = chargeRadii(s);
  const sides = [
    { x: s.x1, q: s.q1, fx: fx1, r: ra, rOther: rb },
    { x: s.x2, q: s.q2, fx: fx2, r: rb, rOther: ra },
  ];
  return sides.map((c) => {
    const r = c.r;
    const dir = Math.sign(c.fx) || 1;
    // Ogni freccia con la sua forza: durante l'onda F₁ e F₂ possono differire.
    const F = Math.abs(c.fx);
    const extLog = LOG_MIN + LOG_SPAN * logScale(F, ARROW_LOG);
    const extLin = (LINEAR_REF_EXT * F) / LINEAR_REF_FORCE;
    // Distanza della punta dal centro: raggio + lunghezza della freccia.
    let len = r + (extLog + (extLin - extLog) * lin) * vis;
    // Attrazione: la freccia punta verso l'altra carica e non deve entrarci.
    const towardOther = Math.sign((sides[0] === c ? s.x2 - s.x1 : s.x1 - s.x2) || 0) === dir;
    if (towardOther) len = Math.max(r, Math.min(len, d - c.rOther - CLEARANCE));
    const cx = c.x * WORLD;
    // Freccia corta: la punta si rimpicciolisce, così resta oltre la superficie.
    const head = HEAD_LEN * Math.min(1, (len - r) / ARROW_MIN_EXT);
    return {
      tail: cx + dir * r,
      tip: cx + dir * len,
      center: cx,
      r,
      head,
      q: c.q,
      ghost: cx + dir * (r + LINEAR_REF_EXT),
      ghostAlpha: lin * vis,
    };
  });
}

// ── Etichette ×1 / ×4 / ×16 (scala lineare, capitolo 03) ────────────────
/**
 * Distanza (px) tra il bordo superiore della sferetta e l'etichetta, che sta
 * sopra la punta: così resta dentro l'ingombro orizzontale della composizione
 * e non serve spazio in più ai lati.
 */
export const LABEL_GAP = 6;

/** Quante volte la freccia (parte fuori dalla carica) contiene il segno fantasma: F / F(30 cm). */
export function forceMultiple(s: SceneState): number {
  const [fx1, fx2] = forcesOf(s);
  return Math.max(Math.abs(fx1), Math.abs(fx2)) / LINEAR_REF_FORCE;
}

/**
 * Forze sulle due cariche (componente x, N): quelle scritte dalla scena nello
 * stato mostrato (campo con il ritardo, f1/f2) o, se mancano, Coulomb dello stato.
 */
export function forcesOf(s: SceneState): [number, number] {
  if (s.f1 !== undefined && s.f2 !== undefined) return [s.f1, s.f2];
  const f = coulombForces({ q: fromMicroCoulomb(s.q1), pos: vec(s.x1, 0) }, { q: fromMicroCoulomb(s.q2), pos: vec(s.x2, 0) });
  return [f.onA.x, f.onB.x];
}

/** "×1", "×4", "×16"; nei passaggi tra i blocchi una cifra decimale ("×2,4", in inglese "×2.4"). */
export function formatMultiple(lang: Lang, v: number): string {
  const n = Math.round(v);
  if (Math.abs(v - n) < 0.05) return `×${n}`;
  return `×${formatFixed(lang, v, 1)}`;
}

/** Punti da inquadrare per una freccia: coda, punta, ali della punta e segno fantasma. */
export function arrowPoints(a: ArrowSpan): P3[] {
  const dir = Math.sign(a.tip - a.center) || 1;
  const back = a.tip - dir * a.head * Math.cos(HEAD_ANGLE);
  const w = a.head * Math.sin(HEAD_ANGLE);
  const pts: P3[] = [[a.tail, 0, 0], [a.tip, 0, 0], [back, w, 0], [back, -w, 0], [back, 0, w], [back, 0, -w]];
  if (a.ghostAlpha > 0.01) pts.push([a.ghost, GHOST_HALF, 0], [a.ghost, -GHOST_HALF, 0], [a.ghost, 0, GHOST_HALF], [a.ghost, 0, -GHOST_HALF]);
  return pts;
}

/** Visibilità delle frecce: forze accese, seconda carica presente. */
export const arrowVisibility = (s: SceneState, gather = 1): number =>
  Math.max(0, s.forces * Math.min(1, s.q2Visible * 2 - 1) * Math.max(0, (gather - 0.5) * 2));

// ── Composizione: i punti che devono stare nel frame ───────────────────────
/** Margine sulle sfere: la proiezione è un po' più larga, e i punti hanno una dimensione. */
const INFLATE = 1.04;
/** Raggio dei gusci della coppia di riferimento: quello delle sferette. */
const REF_RADIUS = CHARGE_RADIUS;

/** Direzioni su una sfera: 6 assi + 8 diagonali, gonfiate di INFLATE. */
const SPHERE_DIRS: P3[] = (() => {
  const d: P3[] = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  ];
  const k = 1 / Math.sqrt(3);
  for (const x of [-k, k]) for (const y of [-k, k]) for (const z of [-k, k]) d.push([x, y, z]);
  return d.map(([x, y, z]) => [x * INFLATE, y * INFLATE, z * INFLATE] as P3);
})();

const sphere = (cx: number, r: number, out: P3[]) => {
  for (const [x, y, z] of SPHERE_DIRS) out.push([cx + x * r, y * r, z * r]);
};

export interface Composition {
  /** Tutti i punti da inquadrare (cariche, frecce, coppia di riferimento). */
  points: P3[];
  /** Solo i gusci (veri e di riferimento): servono al limite pairMax. */
  pair: P3[];
  /** Centro sull'asse x (unità di scena). */
  cx: number;
}

/**
 * Cariche + frecce dello stato, unite a una coppia di riferimento larga
 * `frameRef` (m, con gusci di raggio fisso) centrata sulla composizione
 * (frameRef = 0: un solo guscio di riferimento, per la carica sola): se le cariche si avvicinano la
 * camera non zooma (si vede che si avvicinano), se si allontanano si allarga.
 * La seconda carica entra con continuità (q2Visible), così la camera non salta.
 */
export function composition(state: SceneState, gather = 1): Composition {
  // Oltre frameBox (laboratorio: il banco) le cariche non spostano più la camera.
  const box = state.frameBox ?? Infinity;
  const s = { ...state, x1: Math.max(-box, Math.min(box, state.x1)), x2: Math.max(-box, Math.min(box, state.x2)) };
  const [ra, rb] = chargeRadii(s);
  const r1 = ra;
  const v = Math.min(1, Math.max(0, s.q2Visible));
  const x1 = s.x1 * WORLD;
  const x2 = (s.x1 + (s.x2 - s.x1) * v) * WORLD;
  const r2 = r1 + (rb - r1) * v;
  const pair: P3[] = [];
  sphere(x1, r1, pair);
  sphere(x2, r2, pair);
  const points: P3[] = [...pair];
  const arrows = arrowSpans(s, arrowVisibility(s, gather));
  for (const a of arrows) points.push(...arrowPoints(a));
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of points) {
    lo = Math.min(lo, p[0]);
    hi = Math.max(hi, p[0]);
  }
  const cx = (lo + hi) / 2;
  // Coppia di riferimento: due gusci a ±frameRef/2 dal centro.
  const half = (s.frameRef / 2) * WORLD;
  const rr = REF_RADIUS;
  const ref: P3[] = [];
  sphere(cx - half, rr, ref);
  sphere(cx + half, rr, ref);
  return { points: [...points, ...ref], pair: [...pair, ...ref], cx };
}

/**
 * Carica sola (frameRef = 0): `pairMax` per cui la sferetta occupa
 * `fraction` della larghezza (il tetto si applica alla sfera gonfiata di INFLATE).
 */
export function pairMaxForSingle(fraction: number): number {
  return fraction * INFLATE;
}

// ── Proiezione (come PerspectiveCamera + lookAt + setViewOffset) ──────────
interface Basis {
  eye: P3;
  x: P3;
  y: P3;
  z: P3;
  focal: number;
}

function basis(cx: number, dist: number, v: View): Basis {
  const yaw = (v.yaw * Math.PI) / 180;
  const pitch = (v.pitch * Math.PI) / 180;
  // z: dalla mira verso l'occhio; x = up × z; y = z × x (come Object3D.lookAt).
  const z: P3 = [Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)];
  let x: P3 = [z[2], 0, -z[0]]; // (0,1,0) × z
  const xn = Math.hypot(x[0], x[2]) || 1;
  x = [x[0] / xn, 0, x[2] / xn];
  const y: P3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const eye: P3 = [cx + z[0] * dist, z[1] * dist, z[2] * dist];
  const focal = v.height / 2 / Math.tan(((v.fov / 2) * Math.PI) / 180);
  return { eye, x, y, z, focal };
}

/** Posizione sullo schermo (px CSS dal centro dell'immagine, y verso l'alto) di un punto. */
function project(p: P3, b: Basis): [number, number] | null {
  const d: P3 = [p[0] - b.eye[0], p[1] - b.eye[1], p[2] - b.eye[2]];
  const depth = -(d[0] * b.z[0] + d[1] * b.z[1] + d[2] * b.z[2]);
  if (depth <= 1e-3) return null;
  return [
    (b.focal * (d[0] * b.x[0] + d[1] * b.x[1] + d[2] * b.x[2])) / depth,
    (b.focal * (d[0] * b.y[0] + d[1] * b.y[1] + d[2] * b.y[2])) / depth,
  ];
}

interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function bounds(points: readonly P3[], b: Basis): Box | null {
  const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const p of points) {
    const s = project(p, b);
    if (!s) return null;
    box.minX = Math.min(box.minX, s[0]);
    box.maxX = Math.max(box.maxX, s[0]);
    box.minY = Math.min(box.minY, s[1]);
    box.maxY = Math.max(box.maxY, s[1]);
  }
  return box;
}

/**
 * Distanza minima della camera tale che la composizione stia nel frame e la
 * coppia non superi `pairMax` della larghezza; poi l'immagine viene spostata
 * in modo che la composizione sia centrata nel frame.
 */
export function fitCamera(c: Composition, v: View, frame: Rect, pairMax: number): Fit {
  const fw = Math.max(40, frame.right - frame.left);
  const fh = Math.max(40, frame.bottom - frame.top);
  const ok = (dist: number): boolean => {
    const b = basis(c.cx, dist, v);
    const all = bounds(c.points, b);
    const pair = bounds(c.pair, b);
    if (!all || !pair) return false;
    return all.maxX - all.minX <= fw && all.maxY - all.minY <= fh && pair.maxX - pair.minX <= pairMax * v.width;
  };
  let lo = 0.5;
  let hi = 400;
  for (let i = 0; i < 40 && !ok(hi); i++) hi *= 2;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  const dist = hi;
  const box = bounds(c.points, basis(c.cx, dist, v))!;
  // Centro della composizione sullo schermo = centro del frame.
  const bx = (box.minX + box.maxX) / 2;
  const by = (box.minY + box.maxY) / 2;
  return {
    cx: c.cx,
    dist,
    offX: v.width / 2 + bx - (frame.left + frame.right) / 2,
    offY: v.height / 2 - by - (frame.top + frame.bottom) / 2,
  };
}

/**
 * Raggio che parte dalla camera e passa per il punto (px CSS, y verso il basso)
 * dello schermo: l'inverso di toScreen. Origine e direzione (unitaria) in
 * unità di scena.
 */
export function screenRay(sx: number, sy: number, fit: Fit, v: View): { origin: P3; dir: P3 } {
  const b = basis(fit.cx, fit.dist, v);
  // toScreen: sx = W/2 + u − offX, sy = H/2 − w − offY, con (u, w) = focal · (x_cam, y_cam) / profondità.
  const u = sx - v.width / 2 + fit.offX;
  const w = v.height / 2 - fit.offY - sy;
  const d: P3 = [
    b.x[0] * u + b.y[0] * w - b.z[0] * b.focal,
    b.x[1] * u + b.y[1] * w - b.z[1] * b.focal,
    b.x[2] * u + b.y[2] * w - b.z[2] * b.focal,
  ];
  const n = Math.hypot(d[0], d[1], d[2]);
  return { origin: b.eye, dir: [d[0] / n, d[1] / n, d[2] / n] };
}

/** Versore della camera verso la mira (dalla mira all'occhio), per l'inquadratura `fit`. */
export function viewNormal(v: View): P3 {
  const yaw = (v.yaw * Math.PI) / 180;
  const pitch = (v.pitch * Math.PI) / 180;
  return [Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)];
}

/** Posizione sullo schermo (px CSS, y verso il basso) di un punto, con l'inquadratura `fit`. */
export function toScreen(p: P3, fit: Fit, v: View): [number, number] | null {
  const s = project(p, basis(fit.cx, fit.dist, v));
  if (!s) return null;
  return [v.width / 2 + s[0] - fit.offX, v.height / 2 - s[1] - fit.offY];
}

/** Riquadro sullo schermo (px CSS) di un insieme di punti con l'inquadratura `fit`. */
export function screenBox(points: readonly P3[], fit: Fit, v: View): Rect | null {
  const box = bounds(points, basis(fit.cx, fit.dist, v));
  if (!box) return null;
  return {
    left: v.width / 2 + box.minX - fit.offX,
    right: v.width / 2 + box.maxX - fit.offX,
    top: v.height / 2 - box.maxY - fit.offY,
    bottom: v.height / 2 - box.minY - fit.offY,
  };
}
