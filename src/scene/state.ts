import { pairMaxForSingle } from './framing';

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
  /** Camera: angoli in gradi. La distanza la calcola l'inquadratura (framing.ts). */
  camYaw: number;
  camPitch: number;
  /** Attenuazione generale della scena (0 = piena, 1 = spenta). */
  dim: number;
  /**
   * Fin dove è arrivato il campo, come frazione della regione disegnata
   * (0 = solo attorno alla carica, 1 = tutto lo spazio). Anima la "propagazione".
   */
  reach: number;
  /** Visibilità delle frecce delle forze (0 = nascoste, 1 = visibili). */
  forces: number;
  /** Scala delle frecce: 0 = logaritmica, 1 = lineare con segno fantasma a 30 cm (capitolo 03). */
  arrowLinear: number;
  /**
   * Larghezza (m, da centro a centro) della coppia di riferimento per
   * l'inquadratura: le cariche più vicine di così non fanno zoomare la camera.
   */
  frameRef: number;
  /** Larghezza massima della coppia, in frazione della larghezza della finestra. */
  pairMax: number;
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
  dim: 0,
  reach: 0.12,
  forces: 0,
  arrowLinear: 0,
  // Titolo e capitolo 01: carica sola, inquadrata grande (22,5% della larghezza).
  frameRef: 0,
  pairMax: pairMaxForSingle(1, 0.225),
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

/** Un blocco di testo sulla pagina: bordi del suo contenuto (px del documento) e stato che descrive. */
export interface BlockSpan {
  top: number;
  bottom: number;
  patch: StatePatch;
}

/**
 * Banda di lettura: un blocco "si sta leggendo" finché il suo contenuto tocca
 * la fascia tra `leave` e `enter` dell'altezza della finestra (30%–70%).
 */
export const PLATEAU = {
  enter: 0.7,
  leave: 0.3,
  /** Durata della transizione verso il primo blocco, in altezze di finestra. */
  lead: 0.4,
  /** Transizione minima se due blocchi sono troppo vicini, in altezze di finestra. */
  minSpan: 0.1,
} as const;

/**
 * Keyframe con plateau: lo stato di un blocco resta fermo da quando il suo
 * bordo superiore arriva al 70% della finestra a quando il bordo inferiore
 * supera il 30%. La transizione verso il blocco successivo avviene solo nello
 * spazio tra i due, cioè mentre nessuno dei due è nella banda di lettura.
 * Se i blocchi sono troppo vicini perché quello spazio esista, la transizione
 * (di durata minima) viene centrata a metà strada.
 */
export function plateauKeyframes(blocks: readonly BlockSpan[], vh: number): Keyframe[] {
  const sorted = [...blocks].sort((a, b) => a.top - b.top);
  const keys: Keyframe[] = [];
  let prevEnd = -Infinity;
  sorted.forEach((b, i) => {
    let end = b.top - PLATEAU.enter * vh;
    let start = i === 0 ? end - PLATEAU.lead * vh : sorted[i - 1]!.bottom - PLATEAU.leave * vh;
    const min = PLATEAU.minSpan * vh;
    if (end - start < min) {
      const mid = (start + end) / 2;
      start = mid - min / 2;
      end = mid + min / 2;
    }
    start = Math.max(start, prevEnd);
    end = Math.max(end, start);
    keys.push({ start, end, patch: b.patch });
    prevEnd = end;
  });
  return keys;
}

/** Sotto questo spazio (px) tra due testi la transizione è troppo corta: in sviluppo il director avvisa. */
export const PLATEAU_MIN_SPACE = 200;

/**
 * Spazio disponibile (px di scroll) per la transizione tra ogni coppia di
 * blocchi consecutivi: da quando il testo precedente esce dalla banda di
 * lettura a quando entra il successivo. Negativo = i due testi stanno nella
 * banda nello stesso momento. `index` è la posizione del blocco successivo
 * nell'array ricevuto.
 */
export function plateauSpaces(blocks: readonly BlockSpan[], vh: number): { prev: number; next: number; space: number }[] {
  const order = blocks.map((b, i) => ({ b, i })).sort((a, c) => a.b.top - c.b.top);
  const out: { prev: number; next: number; space: number }[] = [];
  for (let k = 1; k < order.length; k++) {
    const p = order[k - 1]!;
    const n = order[k]!;
    out.push({ prev: p.i, next: n.i, space: n.b.top - p.b.bottom - (PLATEAU.enter - PLATEAU.leave) * vh });
  }
  return out;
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
