/**
 * Stato della scena fissa. Lo scroll sceglie uno stato "bersaglio" interpolando
 * tra keyframe; il render loop lo insegue con uno smorzamento esponenziale.
 * Modulo puro (niente DOM, niente Three.js): è testato in state.test.ts.
 */
export interface SceneState {
  /** Cariche in µC (unità dell'interfaccia; si converte in SI ai bordi). */
  q1: number;
  q2: number;
  /** Posizioni sull'asse x, in metri. */
  x1: number;
  x2: number;
  /** Quanto è presente la seconda carica (0 = assente, 1 = presente). */
  q2Visible: number;
  /** Camera: angoli in gradi, distanza in unità di scena. */
  camYaw: number;
  camPitch: number;
  camDist: number;
  /** Attenuazione generale della scena (0 = piena, 1 = spenta). */
  dim: number;
  /**
   * Fin dove è arrivato il campo, come frazione della regione disegnata
   * (0 = solo attorno alla carica, 1 = tutto lo spazio). Anima la "propagazione".
   */
  reach: number;
  /** Visibilità delle frecce delle forze (0 = nascoste, 1 = visibili). */
  forces: number;
  /**
   * Centro della camera: 0 = punto medio delle cariche (racconto),
   * 1 = origine fissa (laboratorio: la carica trascinata resta sotto il cursore).
   */
  centerLock: number;
  /** Punto (x, m) guardato dalla camera quando centerLock = 1. */
  centerX: number;
}

export type StatePatch = Partial<SceneState>;

export const INITIAL_STATE: SceneState = {
  q1: 1,
  q2: 0,
  x1: 0,
  x2: 0.2,
  q2Visible: 0,
  camYaw: 0,
  camPitch: 12,
  camDist: 9,
  dim: 0,
  reach: 0.12,
  forces: 0,
  centerLock: 0,
  centerX: 0,
};

/** Velocità di inseguimento per chiave (1/s): la propagazione del campo è più lenta. */
export const DAMP_RATES: Partial<Record<keyof SceneState, number>> = { reach: 1.6 };

const KEYS = Object.keys(INITIAL_STATE) as (keyof SceneState)[];

/**
 * Un keyframe: mentre la posizione di scroll va da `start` a `end` lo stato
 * passa dal precedente a quello con `patch` applicata; poi resta fermo.
 */
export interface Keyframe {
  start: number;
  end: number;
  patch: StatePatch;
}

const smoothstep = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

export function lerpState(a: SceneState, b: SceneState, t: number): SceneState {
  const out = { ...a };
  for (const k of KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

/** Stato bersaglio per la posizione di scroll `y` (keyframe ordinati per start). */
export function stateAt(base: SceneState, keys: readonly Keyframe[], y: number): SceneState {
  let current = base;
  for (const key of keys) {
    const next = { ...current, ...key.patch };
    if (y >= key.end) {
      current = next;
      continue;
    }
    if (y > key.start) {
      const span = key.end - key.start;
      const t = span > 0 ? smoothstep(clamp01((y - key.start) / span)) : 1;
      return lerpState(current, next, t);
    }
    return current;
  }
  return current;
}

/**
 * Insegue il bersaglio in modo indipendente dal frame rate:
 * frazione = 1 − e^(−rate·dt). Con rate = 6/s la costante di tempo è ~170 ms.
 */
export function dampState(
  current: SceneState,
  target: SceneState,
  dt: number,
  rate = 6,
  rates: Partial<Record<keyof SceneState, number>> = {},
): SceneState {
  const t = Math.max(0, dt);
  const out = { ...current };
  for (const k of KEYS) out[k] = current[k] + (target[k] - current[k]) * (1 - Math.exp(-(rates[k] ?? rate) * t));
  return out;
}

/** Differenza massima tra due stati (per capire se qualcosa è cambiato). */
export function stateDelta(a: SceneState, b: SceneState): number {
  let d = 0;
  for (const k of KEYS) d = Math.max(d, Math.abs(a[k] - b[k]));
  return d;
}
