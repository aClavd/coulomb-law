/**
 * Particelle solo sui tratti inquadrati (modulo puro, testato).
 *
 * Ogni linea di campo è campionata in K punti a passo costante lungo l'arco
 * (u = frazione d'arco, 0–1). Le sue particelle non si distribuiscono su
 * tutta la linea ma su una FINESTRA [u₀, u₁]: dal primo all'ultimo campione
 * che cade nell'inquadratura allargata di un margine (fuori dallo schermo:
 * lì le particelle saltano da un estremo all'altro senza che si veda), e che
 * il fronte del campo ha già raggiunto. Ogni particella tiene una coordinata
 * v ∈ [0, 1) nella finestra: u = u₀ + v·(u₁ − u₀). Avanza con la stessa
 * velocità fisica di sempre (lo spostamento lungo la linea non cambia, cambia
 * solo quanto vale in v), quindi scie e verso del flusso restano quelli di oggi.
 * Linee e numero di particelle non cambiano: cambia solo dove stanno.
 */

/** Margine attorno all'inquadratura, in frazione del lato (10%: fuori dallo schermo). */
export const WINDOW_MARGIN = 0.1;
/**
 * Finestra minima, in frazione della linea: una linea che sfiora un angolo
 * dell'inquadratura non concentra tutte le sue particelle in un tratto
 * minuscolo (densità al massimo ×8 rispetto alla linea intera).
 */
export const MIN_WINDOW = 0.12;
/** Smorzamento dei bordi della finestra (1/s): τ ≈ 170 ms, come lo stato della scena. */
export const WINDOW_RATE = 6;
/** Dissolvenza (in v) ai bordi della finestra che non sono estremi della linea. */
const EDGE_FADE = 0.04;

/**
 * Il punto (x, y, z) cade nell'inquadratura allargata di `margin`? `m` è la
 * matrice 4×4 (16 valori, per colonne come in three.js) che porta dalle
 * coordinate delle particelle allo spazio di clip: proiezione × vista × modello.
 */
export function inFrame(m: ArrayLike<number>, x: number, y: number, z: number, margin = WINDOW_MARGIN): boolean {
  const w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
  if (w <= 1e-6) return false; // dietro la camera
  const cx = (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w;
  const cy = (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w;
  // In NDC il lato vale 2: un margine del 10% del lato è 0,2 per parte.
  const lim = 1 + 2 * margin;
  return Math.abs(cx) <= lim && Math.abs(cy) <= lim;
}

/**
 * Finestra di una linea dai flag dei suoi K campioni (1 = dentro e già
 * raggiunto dal fronte): dal primo all'ultimo campione dentro, più un
 * campione per parte, larga almeno MIN_WINDOW (allargata attorno al centro,
 * dentro [0, 1]). null se nessun campione è dentro.
 */
export function windowOf(flags: ArrayLike<number>, minWidth = MIN_WINDOW): [number, number] | null {
  const K = flags.length;
  let i0 = -1;
  let i1 = -1;
  for (let i = 0; i < K; i++) {
    if (!flags[i]) continue;
    if (i0 < 0) i0 = i;
    i1 = i;
  }
  if (i0 < 0) return null;
  let u0 = Math.max(0, i0 - 1) / (K - 1);
  let u1 = Math.min(K - 1, i1 + 1) / (K - 1);
  const w = Math.min(1, minWidth);
  if (u1 - u0 < w) {
    const c = Math.min(1 - w / 2, Math.max(w / 2, (u0 + u1) / 2));
    u0 = c - w / 2;
    u1 = c + w / 2;
  }
  return [u0, u1];
}

/** Posizione sulla linea (frazione d'arco) della particella con coordinata v nella finestra. */
export const uOf = (v: number, u0: number, u1: number): number => u0 + v * (u1 - u0);

/** Passo in v per uno spostamento `du` lungo la linea: la velocità fisica non dipende dalla finestra. */
export const dvOf = (du: number, u0: number, u1: number): number => du / Math.max(1e-3, u1 - u0);

/** v dopo un passo, riportato in [0, 1) (la particella che esce da un bordo rientra dall'altro). */
export function stepV(v: number, dv: number): number {
  const n = v + dv;
  return n - Math.floor(n);
}

/**
 * Visibilità ai bordi della finestra: dove il bordo non è un estremo della
 * linea la particella sfuma prima di saltare all'altro bordo (fuori dallo
 * schermo, ma così non si vede comunque nessun salto).
 */
export function windowFade(v: number, u0: number, u1: number): number {
  const ramp = (x: number) => Math.min(1, Math.max(0, x));
  const a = u0 > 1e-4 ? ramp(v / EDGE_FADE) : 1;
  const b = u1 < 1 - 1e-4 ? ramp((1 - v) / EDGE_FADE) : 1;
  return a * b;
}

/** Bordo smorzato verso il bersaglio: k = 1 − e^(−rate·dt) (1 = subito). */
export const dampEdge = (cur: number, target: number, k: number): number => cur + (target - cur) * k;
