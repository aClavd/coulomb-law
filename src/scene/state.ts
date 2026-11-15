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
};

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
export function dampState(current: SceneState, target: SceneState, dt: number, rate = 6): SceneState {
  return lerpState(current, target, 1 - Math.exp(-rate * Math.max(0, dt)));
}

/** Differenza massima tra due stati (per capire se qualcosa è cambiato). */
export function stateDelta(a: SceneState, b: SceneState): number {
  let d = 0;
  for (const k of KEYS) d = Math.max(d, Math.abs(a[k] - b[k]));
  return d;
}
