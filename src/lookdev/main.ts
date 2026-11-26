/**
 * /lookdev.html — SOLO SVILUPPO (non entra nella build: vite.config.ts non la
 * elenca). Scena del capitolo 02 (+2/−2 µC a 20 cm) con un pannello di
 * cursori per scegliere dal vivo la grafica: intensità ∝ |E|, bloom,
 * profondità, scie, onda del campo quando una carica si sposta, tone mapping. "Copia valori" dà il JSON
 * da riportare nel sito. Il sito non usa niente di questa cartella.
 */
import '@fontsource/ibm-plex-mono/400.css';
import * as THREE from 'three';
import GUI from 'lil-gui';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  C_LIGHT,
  formatFixed,
  formatSci,
  fromMicroCoulomb,
  inductionCoefficient,
  kinematicsAt,
  maxSpeed,
  minMoveDuration,
  retardedFieldInto,
  waveEnd,
  type Move,
} from '../physics';
import { COLORS } from '../theme';
import { WORLD } from '../scene/fieldFlow';
import { pairMaxForSingle, CHARGE_RADIUS, HEAD_ANGLE, HEAD_LEN, arrowSpans, composition, fitCamera, type Rect, type View } from '../scene/framing';
import { INITIAL_STATE, type SceneState } from '../scene/state';
import { LookFlow } from './lookFlow';
import { arrowShape, createArrowLayer, newArrowShape } from '../scene/arrowLayer';
import { dotFragment, dotVertex, flowFragment, flowVertex, shellFragment, shellVertex } from './shaders';

// ── Configurazione ──────────────────────────────────────────────────────────

type Profile = 'desktop' | 'mobile';

/** Budget e conteggi del sito (src/scene/scene.ts): le scie non aggiungono punti. */
const PROFILES = {
  desktop: { shell: 3000, flow: { perLine: 34, copies: 8 }, dust: 320, dim: 0, budget: 20000 },
  mobile: { shell: 1000, flow: { perLine: 18, copies: 6 }, dust: 160, dim: 0.35, budget: 8000 },
} as const;
/** Telefono simulato: 390×844 px CSS, DPR 1,5 (il tetto del sito). */
const PHONE = { w: 390, h: 844 };
const DPR_MAX = 1.5;

interface BloomCfg {
  attivo: boolean;
  soglia: number;
  intensita: number;
  raggio: number;
  /** Risoluzione da cui parte il bloom, in frazione del canvas (0,5 = mezza). */
  risoluzione: number;
}

interface Config {
  intensita: { eMin: number; eMax: number; curva: number; luceMin: number; luceMax: number; grandMin: number; grandMax: number; maxPx: number };
  bloom: { desktop: BloomCfg; mobile: BloomCfg };
  profondita: { attiva: boolean; grandezza: number; luce: number; fuoco: number; ampiezza: number; sfocaturaPx: number; conservaLuce: number };
  scie: { attive: boolean; durata: number; maxPx: number; luce: number; caduta: number; larghezza: number; esponente: number };
  /** Onda del campo (cariche che si spostano): c′ in cm/s, durata dello spostamento in s, luce sulla piega. */
  onda: { attiva: boolean; velocita: number; durata: number; luce: number };
  uscita: { aces: boolean; esposizione: number; srgb: boolean };
  scena: { luceCariche: number; luceCampo: number; impulso: number };
  /**
   * Frecce: di punti additivi dal centro (come il sito fino a oggi) oppure
   * opache dalla superficie, strato sopra la scena fuori dal bloom (arrowLayer.ts).
   * Larghezza del tratto e bordo del colore di fondo in px CSS.
   */
  frecce: { opache: boolean; larghezza: number; bordo: number };
  /**
   * Sferetta opaca: una sfera che scrive solo la profondità e nasconde la metà
   * posteriore e il campo dietro. Aspetto della sferetta per profilo (scene.ts,
   * SHELL_LOOK): frazione e luce dei punti di metallo, grandezza dei punti.
   */
  sferetta: {
    opaca: boolean;
    desktop: { metallo: number; luceMetallo: number; grandezza: number };
    mobile: { metallo: number; luceMetallo: number; grandezza: number };
  };
}

/** Il sito com'è oggi: luce del campo 0,22 → 1 tra log|E| 4 e 7,5, grandezza fissa, nessun effetto. */
const SITE: Config = {
  intensita: { eMin: 4, eMax: 7.5, curva: 1, luceMin: 0.22, luceMax: 1, grandMin: 0.04, grandMax: 0.04, maxPx: 7 },
  bloom: {
    desktop: { attivo: false, soglia: 0.85, intensita: 0.6, raggio: 0.4, risoluzione: 0.5 },
    mobile: { attivo: false, soglia: 0.85, intensita: 0.5, raggio: 0.3, risoluzione: 0.25 },
  },
  profondita: { attiva: false, grandezza: 0, luce: 0, fuoco: 0, ampiezza: 3, sfocaturaPx: 0, conservaLuce: 0.6 },
  scie: { attive: false, durata: 0.12, maxPx: 22, luce: 0.5, caduta: 1.2, larghezza: 0.5, esponente: 1 },
  onda: { attiva: false, velocita: 35, durata: 0.5, luce: 2 },
  uscita: { aces: false, esposizione: 1, srgb: false },
  scena: { luceCariche: 1, luceCampo: 1, impulso: 1.5 },
  frecce: { opache: false, larghezza: 3, bordo: 1.5 },
  sferetta: { opaca: false, desktop: { metallo: 0.1, luceMetallo: 0.18, grandezza: 1 }, mobile: { metallo: 0.35, luceMetallo: 0.4, grandezza: 1.7 } },
};

/** Punto di partenza proposto: tutti gli effetti accesi, da regolare. */
/**
 * Valori scelti dall'utente (lookdev, conversione sRGB spenta) riportati con la
 * conversione ACCESA: luce minima all'equivalente lineare di 0,14 ed
 * esposizione più bassa, così lontano dalle cariche il campo resta tenue;
 * teste più piccole (le particelle sono comete, non girini).
 */
const PROPOSAL: Config = {
  intensita: { eMin: 4.2, eMax: 7.4, curva: 1.8, luceMin: 0.025, luceMax: 1.5, grandMin: 0.03, grandMax: 0.045, maxPx: 5 },
  bloom: {
    desktop: { attivo: true, soglia: 0.8, intensita: 0.7, raggio: 0.4, risoluzione: 0.5 },
    mobile: { attivo: true, soglia: 0.8, intensita: 0.55, raggio: 0.3, risoluzione: 0.25 },
  },
  profondita: { attiva: true, grandezza: 0.5, luce: 1, fuoco: 0, ampiezza: 3, sfocaturaPx: 5, conservaLuce: 0.6 },
  scie: { attive: true, durata: 0.12, maxPx: 22, luce: 0.5, caduta: 1.2, larghezza: 0.5, esponente: 3 },
  onda: { attiva: true, velocita: 35, durata: 1.05, luce: 2 },
  uscita: { aces: true, esposizione: 0.9, srgb: true },
  scena: { luceCariche: 2.2, luceCampo: 1, impulso: 0.7 },
  frecce: { opache: true, larghezza: 3, bordo: 0 },
  sferetta: { opaca: true, desktop: { metallo: 0.1, luceMetallo: 0.18, grandezza: 1 }, mobile: { metallo: 0.35, luceMetallo: 0.6, grandezza: 2.2 } },
};

const STORE = 'coulomb-lookdev-v10';
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/** Copia i valori di `src` su `dst` (solo le chiavi che `dst` conosce). */
function assign(dst: Record<string, unknown>, src: Record<string, unknown>): void {
  for (const k of Object.keys(dst)) {
    const s = src?.[k];
    if (s === undefined) continue;
    if (typeof dst[k] === 'object' && dst[k] !== null) assign(dst[k] as Record<string, unknown>, s as Record<string, unknown>);
    else if (typeof s === typeof dst[k]) dst[k] = s;
  }
}
const cfg: Config = clone(PROPOSAL);
try {
  const saved = localStorage.getItem(STORE);
  if (saved) assign(cfg as unknown as Record<string, unknown>, JSON.parse(saved));
} catch {
  /* niente memoria locale: si parte dai valori proposti */
}
const save = () => {
  try {
    localStorage.setItem(STORE, JSON.stringify(cfg));
  } catch {
    /* ignorato */
  }
};

const ui = {
  telefono: false,
  ridotto: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  q1: 2,
  q2: -2,
  /** q₂ avanti e indietro di 5 cm ogni 4 s. */
  spola: false,
};

// ── Renderer e post-processing ──────────────────────────────────────────────

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const hud = document.querySelector<HTMLElement>('#hud')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const gl = renderer.getContext();
const pointMax = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array)[1] ?? 64;
const gpuName = (() => {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
})();

const scene = new THREE.Scene();
const bg = new THREE.Color();
scene.background = bg;
const rig = new THREE.Group();
scene.add(rig);
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.4, 0.6);
// UnrealBloomPass parte già da metà della dimensione che riceve: per partire
// da una frazione f del canvas gli si passa 2f volte la dimensione.
const bloomSetSize = bloom.setSize.bind(bloom);
let bloomFraction = 0.5;
bloom.setSize = (w: number, h: number) => bloomSetSize(Math.max(2, Math.round(w * 2 * bloomFraction)), Math.max(2, Math.round(h * 2 * bloomFraction)));
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ── Uniform condivisi ───────────────────────────────────────────────────────

const U = {
  uScale: { value: 1 },
  uMinSize: { value: 1 },
  uViewport: { value: new THREE.Vector2(1, 1) },
  uDim: { value: 1 },
  uFocus: { value: 10 },
  uDepthSize: { value: 0 },
  uDepthBright: { value: 0 },
  uDofRange: { value: 3 },
  uDofPx: { value: 0 },
  uDofEnergy: { value: 0.6 },
};
const uFlowMax = { value: 7 };
const uDotMax = { value: 14 };

const warm = new THREE.Color(COLORS.positive);
const cold = new THREE.Color(COLORS.negative);
const neutral = new THREE.Color(COLORS.neutral);
const chargeColor = (out: THREE.Color, q: number) => out.copy(neutral).lerp(q >= 0 ? warm : cold, Math.min(1, Math.abs(q) / 0.4));

const pointsMaterial = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });

// ── Oggetti della scena (ricostruiti quando cambia il profilo) ──────────────

interface Built {
  flow: LookFlow;
  flowAttrs: THREE.BufferAttribute[];
  flowU: Record<string, THREE.IUniform>;
  shells: Record<string, THREE.IUniform>[];
  arrows: ReturnType<typeof makeArrow>[];
  /** Sfere che scrivono solo la profondità (sferetta opaca). */
  spheres: THREE.Mesh[];
  /** I punti usano il depth test (sferetta opaca)? */
  depthOn: boolean;
  counts: { shells: number; flow: number; dust: number; arrows: number };
}

const SHAFT = 72;
const HEAD = 12;
function makeArrow(n: number, size: number) {
  const pos = new Float32Array(n * 3);
  const alpha = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  const pAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const aAttr = new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pAttr);
  geo.setAttribute('aAlpha', aAttr);
  geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n).fill(size), 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  const uniforms = { ...U, uMaxSize: uDotMax, uGain: { value: 1 }, uColor: { value: new THREE.Color() }, uOpacity: { value: 1 } };
  rig.add(new THREE.Points(geo, pointsMaterial(dotVertex, dotFragment, uniforms)));
  return { pos, alpha, pAttr, aAttr, uniforms, n };
}

function build(p: Profile): Built {
  for (const o of [...rig.children]) {
    rig.remove(o);
    if (o instanceof THREE.Points || o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  }
  const P = PROFILES[p];

  // Sferette (come il sito: punti sulla superficie, spirale di Fibonacci).
  const shells = [0, 1].map(() => {
    const n = P.shell;
    const dir = new Float32Array(n * 3);
    const pick = new Float32Array(n);
    const size = new Float32Array(n);
    const alpha = new Float32Array(n);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - y * y);
      dir.set([Math.cos(golden * i) * r, y, Math.sin(golden * i) * r], i * 3);
      pick[i] = Math.random();
      size[i] = 0.011 + Math.random() * 0.011;
      alpha[i] = 0.35 + Math.random() * 0.4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    geo.setAttribute('aPick', new THREE.BufferAttribute(pick, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
    const uniforms = {
      ...U,
      uMaxSize: uDotMax,
      uCenter: { value: new THREE.Vector3() },
      uRadius: { value: CHARGE_RADIUS },
      uCharge: { value: 0 },
      uInduction: { value: 0 },
      uOtherDir: { value: 0 },
      uDensity: { value: 0.12 },
      uMetalFrac: { value: 0.1 },
      uMetalLight: { value: 0.18 },
      uSizeMul: { value: 1 },
      uGain: { value: 1 },
      uColorPos: { value: warm.clone() },
      uColorNeg: { value: cold.clone() },
      uColorMetal: { value: neutral.clone() },
      uOpacity: { value: 1 },
    };
    rig.add(new THREE.Points(geo, pointsMaterial(shellVertex, shellFragment, uniforms)));
    return uniforms as Record<string, THREE.IUniform>;
  });

  // Particelle del campo.
  const flow = new LookFlow(P.flow);
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(flow.positions, 3).setUsage(THREE.DynamicDrawUsage);
  const alpha = new THREE.BufferAttribute(flow.alphas, 1).setUsage(THREE.DynamicDrawUsage);
  const logE = new THREE.BufferAttribute(flow.logE, 1).setUsage(THREE.DynamicDrawUsage);
  const vel = new THREE.BufferAttribute(flow.vel, 3).setUsage(THREE.DynamicDrawUsage);
  const kink = new THREE.BufferAttribute(flow.kink, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('aAlpha', alpha);
  geo.setAttribute('aLogE', logE);
  geo.setAttribute('aVel', vel);
  geo.setAttribute('aKink', kink);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  const flowU = {
    ...U,
    uMaxSize: uFlowMax,
    uKinkGain: { value: 0 },
    uEMin: { value: 4 },
    uEMax: { value: 7.5 },
    uCurve: { value: 1 },
    uBMin: { value: 0.22 },
    uBMax: { value: 1 },
    uSMin: { value: 0.04 },
    uSMax: { value: 0.04 },
    uGain: { value: 1 },
    uNear: { value: 10 },
    uTrailT: { value: 0 },
    uTrailMax: { value: 20 },
    uPointMax: { value: pointMax },
    uTrailGain: { value: 0.5 },
    uTrailFall: { value: 1.4 },
    uTrailWidth: { value: 0.5 },
    uTrailExp: { value: 1 },
    // Velocità massima di scorrimento: 0,25 + 0,22 · 4,5 unità/s (speedAt in lookFlow.ts).
    uTrailVRef: { value: 0.25 + 0.22 * 4.5 },
    uColor: { value: new THREE.Color(COLORS.particle) },
  };
  rig.add(new THREE.Points(geo, pointsMaterial(flowVertex, flowFragment, flowU)));

  // Frecce delle forze e punti al centro delle cariche.
  const arrows = [makeArrow(SHAFT + 2 * HEAD, 0.036), makeArrow(SHAFT + 2 * HEAD, 0.036)];

  // Sferetta opaca (prova): sfera appena più piccola del guscio (i punti della
  // metà davanti restano visibili) che scrive solo la profondità; disegnata
  // per prima, nasconde ciò che sta dietro quando i punti usano il depth test.
  const spheres = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(CHARGE_RADIUS * 0.985, 48, 32), new THREE.MeshBasicMaterial({ colorWrite: false }));
    m.renderOrder = -1;
    m.visible = false;
    rig.add(m);
    return m;
  });

  // Polvere di fondo (lontana, ferma).
  {
    const n = P.dust;
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const alpha = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = Math.acos(2 * Math.random() - 1);
      const ph = Math.random() * Math.PI * 2;
      const r = 9 + Math.random() * 16;
      pos.set([r * Math.sin(t) * Math.cos(ph), r * Math.cos(t) * 0.6, r * Math.sin(t) * Math.sin(ph)], i * 3);
      const bright = Math.random() < 0.03;
      size[i] = bright ? 0.22 : 0.05 + Math.random() * 0.07;
      alpha[i] = bright ? 0.9 : 0.15 + Math.random() * 0.3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    const uniforms = { ...U, uMaxSize: uDotMax, uGain: { value: 1 }, uColor: { value: new THREE.Color(COLORS.particle) }, uOpacity: { value: 1 } };
    // Polvere fuori dal gruppo come nel sito (stesso sistema di riferimento: il gruppo è nell'origine).
    rig.add(new THREE.Points(g, pointsMaterial(dotVertex, dotFragment, uniforms)));
  }

  return {
    flow,
    flowAttrs: [pos, alpha, logE, vel, kink],
    flowU,
    shells,
    arrows,
    spheres,
    depthOn: false,
    counts: { shells: 2 * P.shell, flow: flow.count, dust: P.dust, arrows: 2 * (SHAFT + 2 * HEAD) },
  };
}

let profile: Profile = 'desktop';
let built = build(profile);

// ── Stato: capitolo 02, secondo blocco (+2 / −2 µC a 20 cm) ─────────────────

const target: SceneState = { ...INITIAL_STATE, q1: 2, q2: -2, q2Visible: 1, x1: -0.1, x2: 0.1, forces: 1, reach: 1, camYaw: -8, camPitch: 18, frameRef: 0.2, pairMax: 0.45 };
const shown: SceneState = { ...target };
const orbit = { yaw: 0, pitch: 0 };

// ── Storia delle posizioni e onda del campo ────────────────────────────────
//
// Ogni carica tiene la storia dei suoi spostamenti (physics/retarded.ts).
// Finché il fronte di uno spostamento è nella scena le linee si tracciano
// nel campo con il ritardo (Liénard–Wiechert) a ogni frame; poi la storia si
// richiude nella posizione finale e il campo torna statico.

/** Oltre questa distanza (m) dalle cariche la scena non si vede più: lì l'onda è finita. */
const WAVE_REACH = 1.2;
/** Spostamento dei pulsanti (m) e limiti della distanza tra le cariche (m). */
const STEP = 0.05;
const R_LIMITS = [0.05, 0.4] as const;

let time = 0;
const trajs: [{ x0: number; moves: Move[] }, { x0: number; moves: Move[] }] = [
  { x0: -0.1, moves: [] },
  { x0: 0.1, moves: [] },
];
const cPrime = () => cfg.onda.velocita / 100; // m/s
const waveOn = () => cfg.onda.attiva && !ui.ridotto;
let pingT0 = 0;
let spolaT = 0;
let spolaDir = -1;

/** q₂ si sposta lungo l'asse di `dx` metri (negativo = verso q₁). */
function moveQ2(dx: number): boolean {
  const tr = trajs[1];
  const now = kinematicsAt(tr, time).x;
  if (moving() || ch03Start >= 0) return false; // sta già andando
  const to = now + dx;
  const r = to - kinematicsAt(trajs[0], time).x;
  if (r < R_LIMITS[0] - 1e-9 || r > R_LIMITS[1] + 1e-9) return false;
  if (!waveOn()) {
    // Senza onda (o con riduci movimento): cambio immediato.
    trajs[1] = { x0: to, moves: [] };
  } else {
    const T = Math.max(cfg.onda.durata, minMoveDuration(dx, cPrime()));
    tr.moves.push({ t0: time, t1: time + T, from: now, to });
  }
  target.x2 = to;
  return true;
}

/** Una delle due cariche si sta ancora spostando? */
const moving = () => trajs.some((tr) => {
  const last = tr.moves.at(-1);
  return !!last && time < last.t1;
});

/** Capitolo 02, secondo blocco: +2 / −2 µC a 20 cm, frecce in scala logaritmica. */
const CH02 = { q1: 2, q2: -2, q2Visible: 1, x1: -0.1, x2: 0.1, camYaw: -8, camPitch: 18, frameRef: 0.2, pairMax: 0.45, arrowLinear: 0 };
/** Capitolo 03: +2 / +2 µC, posizioni ±r/2 (si spostano tutte e due), frecce lineari, riferimento 0,355 m. */
const CH03 = { q1: 2, q2: 2, q2Visible: 1, x1: -0.15, x2: 0.15, camYaw: 0, camPitch: 12, frameRef: 0.355, pairMax: 0.45, arrowLinear: 1 };
/** Capitolo 01, secondo blocco: carica sola a +4 µC, inquadrata al 24% della larghezza. */
const CH01 = { q1: 4, q2: 0, q2Visible: 0, x1: 0, x2: 0.2, camYaw: 16, camPitch: 12, frameRef: 0, pairMax: pairMaxForSingle(0.24), arrowLinear: 0 };
/** Mette subito la scena in una configurazione (nessuna onda: la storia riparte da qui). */
function placeAt(c: typeof CH02) {
  Object.assign(target, c);
  Object.assign(shown, c);
  ui.q1 = c.q1;
  ui.q2 = c.q2;
  trajs[0] = { x0: c.x1, moves: [] };
  trajs[1] = { x0: c.x2, moves: [] };
  ch03Start = -1;
  gui.controllersRecursive().forEach((ctrl) => ctrl.updateDisplay());
}
/** Istante in cui parte lo spostamento 30 → 15 cm del capitolo 03 (−1: nessuno in attesa). */
let ch03Start = -1;
/** Capitolo 03: da 30 a 15 cm. Le cariche vanno a 30 cm, aspettano 1 s, poi si avvicinano di 7,5 cm ciascuna. */
function ch03Move() {
  ui.spola = false;
  placeAt(CH03);
  ch03Start = ui.ridotto ? 0 : time + 1;
  if (ui.ridotto) startCh03();
}
function startCh03() {
  ch03Start = -1;
  const to = [-0.075, 0.075];
  if (!waveOn()) {
    trajs[0] = { x0: to[0]!, moves: [] };
    trajs[1] = { x0: to[1]!, moves: [] };
  } else {
    const T = Math.max(cfg.onda.durata, minMoveDuration(0.075, cPrime()));
    trajs.forEach((tr, i) => tr.moves.push({ t0: time, t1: time + T, from: kinematicsAt(tr, time).x, to: to[i]! }));
  }
  target.x1 = to[0]!;
  target.x2 = to[1]!;
}

/** Cambio di valore: nessuna onda (non si può disegnare onestamente), cambio immediato + impulso. */
function setCharge(which: 1 | 2, q: number) {
  const key = which === 1 ? 'q1' : 'q2';
  if (Math.abs(target[key] - q) < 1e-6) return;
  target[key] = q;
  ui[key] = q;
  pingT0 = time;
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
}

/** L'onda è ancora nella scena? Se no, la storia si richiude nella posizione attuale. */
function waveActive(): boolean {
  let active = false;
  for (const [i, tr] of trajs.entries()) {
    if (!tr.moves.length) continue;
    if (waveOn() && time < waveEnd(tr, WAVE_REACH, cPrime())) active = true;
    else trajs[i] = { x0: kinematicsAt(tr, time).x, moves: [] };
  }
  return active;
}

// ── Dimensioni e inquadratura ───────────────────────────────────────────────

let W = 1;
let H = 1;
let dpr = 1;
let frame: Rect = { left: 0, right: 1, top: 0, bottom: 1 };
const GUI_W = 300;

function resize() {
  if (profile === 'mobile') {
    W = PHONE.w;
    H = PHONE.h;
    dpr = DPR_MAX;
    const s = Math.min(1, (window.innerHeight - 24) / PHONE.h, (window.innerWidth - GUI_W - 24) / PHONE.w);
    canvas.style.width = `${PHONE.w * s}px`;
    canvas.style.height = `${PHONE.h * s}px`;
    canvas.style.setProperty('--w', `${PHONE.w * s}px`);
    canvas.classList.add('phone');
    // Come il sito su mobile: cariche nella parte alta, sopra il testo.
    frame = { left: 16, right: W - 16, top: 60, bottom: H * 0.44 - 16 };
  } else {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    canvas.classList.remove('phone');
    frame = { left: W * 0.06, right: W - GUI_W - 24, top: 64, bottom: H - 32 };
  }
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  composer.setPixelRatio(dpr);
  composer.setSize(W, H);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  U.uScale.value = (H * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  U.uMinSize.value = 1.2 * dpr;
  U.uViewport.value.set(W * dpr, H * dpr);
}
window.addEventListener('resize', resize);

// Trascinando si gira attorno alle cariche (solo per guardare la profondità).
let drag: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  orbit.yaw = THREE.MathUtils.clamp(orbit.yaw - (e.clientX - drag.x) * 0.3, -80, 80);
  orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + (e.clientY - drag.y) * 0.3, -50, 60);
  drag = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', () => (drag = null));
canvas.addEventListener('dblclick', () => (orbit.yaw = orbit.pitch = 0));

// ── Un frame ────────────────────────────────────────────────────────────────


function applyConfig() {
  const c = cfg;
  const b = built.flowU;
  b.uEMin!.value = c.intensita.eMin;
  b.uEMax!.value = c.intensita.eMax;
  b.uCurve!.value = c.intensita.curva;
  b.uBMin!.value = c.intensita.luceMin;
  b.uBMax!.value = c.intensita.luceMax;
  b.uSMin!.value = c.intensita.grandMin;
  b.uSMax!.value = c.intensita.grandMax;
  b.uGain!.value = c.scena.luceCampo;
  uFlowMax.value = c.intensita.maxPx * dpr;
  uDotMax.value = 14 * dpr;
  const sl = c.sferetta[profile];
  for (const s of built.shells) {
    s.uGain!.value = c.scena.luceCariche;
    s.uMetalFrac!.value = sl.metallo;
    s.uMetalLight!.value = sl.luceMetallo;
    s.uSizeMul!.value = sl.grandezza;
  }

  const d = c.profondita;
  U.uDepthSize.value = d.attiva ? d.grandezza : 0;
  U.uDepthBright.value = d.attiva ? d.luce : 0;
  U.uDofPx.value = d.attiva ? d.sfocaturaPx * dpr : 0;
  U.uDofRange.value = d.ampiezza;
  U.uDofEnergy.value = d.conservaLuce;

  const trails = c.scie.attive && !ui.ridotto;
  b.uTrailT!.value = trails ? c.scie.durata : 0;
  b.uTrailMax!.value = c.scie.maxPx * dpr;
  b.uTrailGain!.value = c.scie.luce;
  b.uTrailFall!.value = c.scie.caduta;
  b.uTrailWidth!.value = c.scie.larghezza;
  b.uTrailExp!.value = c.scie.esponente;


  const bc = c.bloom[profile];
  bloom.enabled = bc.attivo;
  bloom.threshold = bc.soglia;
  bloom.strength = bc.intensita;
  bloom.radius = bc.raggio;
  if (bc.risoluzione !== bloomFraction) {
    bloomFraction = bc.risoluzione;
    composer.setSize(W, H);
  }

  renderer.toneMapping = c.uscita.aces ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = c.uscita.esposizione;
  // Il sito scrive i colori lineari direttamente nel canvas, senza conversione sRGB.
  renderer.outputColorSpace = c.uscita.srgb ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace;
  // Fondo #050913 come appare nella pagina, in entrambi i casi.
  if (c.uscita.srgb) bg.set(COLORS.bg);
  else bg.setRGB(0x05 / 255, 0x09 / 255, 0x13 / 255, THREE.LinearSRGBColorSpace);
}

function drawArrow(a: ReturnType<typeof makeArrow>, tail: number, tip: number, r: number, sy: number, sz: number) {
  const dir = Math.sign(tip - tail) || 1;
  for (let i = 0; i < SHAFT; i++) {
    const t = i / (SHAFT - 1);
    const x = tail + (tip - tail) * t;
    a.pos.set([x, 0, 0], i * 3);
    const glow = 0.4 + 0.35 * (0.5 + 0.5 * Math.cos((t - ((time * 0.6) % 1)) * Math.PI * 2));
    a.alpha[i] = Math.abs(x - tail) < r ? glow * 0.3 : glow;
  }
  for (let h = 0; h < HEAD; h++) {
    const back = (HEAD_LEN * (h + 1)) / HEAD;
    for (const side of [0, 1]) {
      const o = SHAFT + side * HEAD + h;
      const w = (side ? 1 : -1) * back * Math.sin(HEAD_ANGLE);
      a.pos.set([tip - dir * back * Math.cos(HEAD_ANGLE), w * sy, w * sz], o * 3);
      a.alpha[o] = 0.85;
    }
  }
  a.pAttr.needsUpdate = true;
  a.aAttr.needsUpdate = true;
}

const fbuf = new Float64Array(6);
/** Componente x (N/C) del campo della carica `i` (con il ritardo) nel punto x dell'asse. */
function fieldOfOther(i: 0 | 1, x: number): number {
  const q = fromMicroCoulomb(i === 0 ? shown.q1 : shown.q2);
  retardedFieldInto([{ q, traj: trajs[i] }], x, 0, 0, time, cPrime(), fbuf);
  return fbuf[0]!;
}
const forces = { f1: 0, f2: 0 };
const arrowLayer = createArrowLayer(2);
const arrowShapes = [newArrowShape(), newArrowShape()];
const arrowColor = new THREE.Color();

/** Pannello letture: valori veri dell'istante (non animati). F₁ e F₂ dal campo con il ritardo. */
const panel = document.querySelector<HTMLElement>('#panel')!;
let panelText = '';
function drawPanel(s: SceneState, f1: number, f2: number) {
  const arrow = (f: number) => (f > 0 ? '→' : f < 0 ? '←' : ' ');
  const sum = f1 + f2;
  const transit = Math.abs(sum) > 1e-3 * Math.max(Math.abs(f1), Math.abs(f2));
  const t = [
    `LETTURE${waveStats.active ? ' · onda in corso' : ''}`,
    `q₁  ${formatFixed(s.q1, 2, true)} µC`,
    `q₂  ${formatFixed(s.q2, 2, true)} µC`,
    `r   ${formatFixed(Math.abs(s.x2 - s.x1) * 100, 1)} cm`,
    `F₁  ${formatSci(Math.abs(f1), 'N')} ${arrow(f1)}`,
    `F₂  ${formatSci(Math.abs(f2), 'N')} ${arrow(f2)}`,
    transit ? `in transito: F₁ + F₂ = ${formatSci(sum, 'N')}\nla quantità di moto mancante è nel campo` : `F₁ = −F₂ (terza legge)`,
    // Durante l'onda: quanto varrebbe Coulomb istantaneo con la distanza attuale (la forza vera è in ritardo).
    waveStats.active ? `Coulomb con r attuale: ${formatSci(Math.abs((8.9875e9 * fromMicroCoulomb(s.q1) * fromMicroCoulomb(s.q2)) / (s.x2 - s.x1) ** 2), 'N')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  if (t !== panelText) panel.textContent = panelText = t;
}

/** Avanza di dt secondi e disegna. Restituisce i ms di JavaScript del flusso. */
function step(dt: number): number {
  const reduced = ui.ridotto;
  if (!reduced) time += dt;
  applyConfig();

  if (ch03Start >= 0 && time >= ch03Start) startCh03();
  if (ui.spola) {
    spolaT += dt;
    if (spolaT > 4) {
      spolaT = 0;
      // Avvicina, allontana, avvicina…; al limite della distanza inverte prima.
      if (!moveQ2(spolaDir * STEP)) {
        spolaDir = -spolaDir;
        moveQ2(spolaDir * STEP);
      }
      spolaDir = -spolaDir;
    }
  }

  // Le cariche inseguono il bersaglio come nel sito (smorzamento esponenziale, 6/s).
  const k = reduced ? 1 : 1 - Math.exp(-6 * dt);
  shown.q1 += (target.q1 - shown.q1) * k;
  shown.q2 += (target.q2 - shown.q2) * k;
  const s = shown;
  shown.dim = PROFILES[profile].dim;
  const wave = waveActive();
  shown.x1 = kinematicsAt(trajs[0], time).x;
  shown.x2 = kinematicsAt(trajs[1], time).x;

  const t0 = performance.now();
  built.flow.setCharges(s.q1, s.x1, s.q2 * (s.q2Visible > 0.02 ? s.q2Visible : 0), s.x2, wave ? { trajs, t: time, c: cPrime() } : undefined);
  waveStats.active = wave;
  if (wave) waveStats.trace.push(built.flow.lastTrace.ms), (waveStats.lines = built.flow.lastTrace.lines);
  if (waveStats.trace.length > 60) waveStats.trace.shift();
  built.flowU.uKinkGain!.value = cfg.onda.luce;
  built.flow.advance({ dt: reduced ? 0 : dt, time, reach: 99, ping: reduced ? 0 : cfg.scena.impulso, pingT0, snap: reduced, section: 0 });
  for (const a of built.flowAttrs) a.needsUpdate = true;
  const flowMs = performance.now() - t0;

  // Sferette e induzione (come apply() del sito).
  const rM = Math.abs(s.x2 - s.x1);
  const [sh1, sh2] = built.shells as [Record<string, THREE.IUniform>, Record<string, THREE.IUniform>];
  sh1.uCenter!.value.set(s.x1 * WORLD, 0, 0);
  sh2.uCenter!.value.set(s.x2 * WORLD, 0, 0);
  sh1.uCharge!.value = s.q1;
  sh2.uCharge!.value = s.q2;
  sh2.uOpacity!.value = s.q2Visible;
  sh1.uInduction!.value = inductionCoefficient(fromMicroCoulomb(s.q1), fromMicroCoulomb(s.q2), rM);
  sh2.uInduction!.value = inductionCoefficient(fromMicroCoulomb(s.q2), fromMicroCoulomb(s.q1), rM);
  sh1.uOtherDir!.value = Math.sign(s.x2 - s.x1);
  sh2.uOtherDir!.value = Math.sign(s.x1 - s.x2);
  U.uDim.value = 1 - s.dim;

  // Camera: inquadratura del sito (framing.ts), più l'orbita del trascinamento.
  const yawDeg = s.camYaw + orbit.yaw;
  const pitchDeg = THREE.MathUtils.clamp(s.camPitch + orbit.pitch, -60, 80);
  const view: View = { yaw: yawDeg, pitch: pitchDeg, fov: camera.fov, width: W, height: H };
  const fit = fitCamera(composition(s, 1), view, frame, s.pairMax);
  const yaw = THREE.MathUtils.degToRad(yawDeg);
  const pitch = THREE.MathUtils.degToRad(pitchDeg);
  camera.position.set(fit.cx + fit.dist * Math.cos(pitch) * Math.sin(yaw), fit.dist * Math.sin(pitch), fit.dist * Math.cos(pitch) * Math.cos(yaw));
  camera.lookAt(fit.cx, 0, 0);
  camera.setViewOffset(W, H, fit.offX, fit.offY, W, H);
  camera.updateProjectionMatrix();
  built.flowU.uNear!.value = fit.dist;
  U.uFocus.value = fit.dist + cfg.profondita.fuoco;
  // Scie: dove la scena è ingrandita più del capitolo 02 (px CSS per unità di scena
  // sopra il riferimento, come nel cap. 01) la durata si accorcia in proporzione, così
  // le scie non arrivano tutte al tetto; dove è più piccola resta com'è.
  lastDist = fit.dist;
  const pxPerUnit = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / fit.dist;
  built.flowU.uTrailT!.value = cfg.scie.attive && !ui.ridotto ? cfg.scie.durata * Math.min(1, TRAIL_PX_PER_UNIT / pxPerUnit) ** 1.5 : 0;

  // Frecce (scala logaritmica, come nel capitolo 02).
  let hy = Math.cos(pitch) * Math.cos(yaw);
  let hz = -Math.sin(pitch);
  const hn = Math.hypot(hy, hz) || 1;
  hy /= hn;
  hz /= hn;
  // Forze: su ogni carica, dal campo di Liénard–Wiechert dell'altra nel punto
  // in cui si trova adesso. Cambiano solo quando il fronte la raggiunge.
  const f1 = fromMicroCoulomb(s.q1) * fieldOfOther(1, s.x1);
  const f2 = fromMicroCoulomb(s.q2) * fieldOfOther(0, s.x2) * (s.q2Visible > 0.5 ? 1 : 0);
  forces.f1 = f1;
  forces.f2 = f2;
  // Come il sito (framing.ts): una forza per carica, durante l'onda F₁ ≠ −F₂.
  const spans = arrowSpans({ ...s, f1, f2 }, 1);
  drawPanel(s, f1, f2);
  arrowLayer.setStyle(cfg.frecce.larghezza, cfg.frecce.bordo);
  built.arrows.forEach((a, i) => {
    const span = spans[i];
    if (!span || s.forces <= 0) {
      arrowLayer.set(i, null);
      return void (a.uniforms.uOpacity.value = 0);
    }
    if (cfg.frecce.opache) {
      a.uniforms.uOpacity.value = 0;
      arrowShape(arrowShapes[i]!, span.tail, span.tip, span.head, HEAD_ANGLE, hy, hz, rig.position, span.center, span.r);
      arrowLayer.set(i, arrowShapes[i]!, chargeColor(arrowColor, span.q), U.uDim.value);
    } else {
      arrowLayer.set(i, null);
      // Come prima: punti additivi dal centro.
      drawArrow(a, span.center, span.tip, span.r, hy, hz);
      chargeColor(a.uniforms.uColor.value, span.q);
      a.uniforms.uOpacity.value = 1;
    }
  });
  // Sferetta opaca: le sfere scrivono la profondità e tutti i punti la rispettano.
  const opaque = cfg.sferetta.opaca;
  built.spheres.forEach((m, i) => {
    m.visible = opaque && (i === 0 || s.q2Visible > 0.5);
    m.position.set((i ? s.x2 : s.x1) * WORLD, 0, 0);
  });
  if (opaque !== built.depthOn) {
    built.depthOn = opaque;
    rig.traverse((o) => {
      if (o instanceof THREE.Points) (o.material as THREE.Material).depthTest = opaque;
    });
  }

  // Larghezza della scena visibile (m) all'altezza delle cariche, per "attraversa la scena in … s".
  sceneWidth = (2 * fit.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect) / WORLD;

  composer.render(dt);
  arrowLayer.render(renderer, camera, dpr);
  return flowMs;
}

// ── Misure ──────────────────────────────────────────────────────────────────

const waveStats = { active: false, trace: [] as number[], lines: 0 };
let lastDist = 0;
/** px CSS per unità di scena nell'inquadratura del capitolo 02 a 1440×900 (misurato: 1427 / 5,16). */
const TRAIL_PX_PER_UNIT = 277;
let sceneWidth = 0.5;

const live = { frames: [] as number[], js: [] as number[], flow: [] as number[] };
let bench = '';
const nf = (v: number, d = 1) => v.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const pct = (a: number[], p: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : 0;
};

/**
 * Misura i ms per frame senza il limite del vsync: disegna `n` frame di fila
 * e dopo ognuno legge un pixel, che obbliga ad aspettare la fine del lavoro
 * della GPU. Il risultato comprende JavaScript, invio dei comandi e GPU.
 */
function measure(n = 120): { frame: number; p95: number; js: number; flow: number; trace: number; lines: number; waveFrames: number } {
  const px = new Uint8Array(4);
  const read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let i = 0; i < 10; i++) {
    step(1 / 60);
    read();
  }
  const frames: number[] = [];
  let js = 0;
  let flow = 0;
  const trace: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = performance.now();
    flow += step(1 / 60);
    js += performance.now() - a;
    read();
    frames.push(performance.now() - a);
    if (waveStats.active) trace.push(built.flow.lastTrace.ms);
  }
  return { frame: avg(frames), p95: pct(frames, 0.95), js: js / n, flow: flow / n, trace: avg(trace), lines: waveStats.lines, waveFrames: trace.length };
}

function runMeasure() {
  const r = measure();
  bench = `misura (${profile}, senza vsync): ${nf(r.frame, 2)} ms/frame, p95 ${nf(r.p95, 2)} · JS ${nf(r.js, 2)} ms (flusso ${nf(r.flow, 2)})${r.waveFrames ? ` · onda in ${r.waveFrames} frame: ritraccia ${nf(r.trace, 2)} ms` : ''}`;
  console.info(`[lookdev] ${bench}`);
  return r;
}

const slow = document.querySelector<HTMLElement>('#slow')!;
function drawHud() {
  // Scritta nell'angolo della scena: il fattore vero, da c′ (m/s).
  slow.hidden = !waveOn();
  slow.textContent = `luce rallentata di circa ${formatSci(C_LIGHT / cPrime(), '', 1)} volte`;
  const rc = canvas.getBoundingClientRect();
  // Angolo in alto a destra della scena (desktop, a sinistra del pannello); in basso nello schermo del telefono.
  slow.style.right = `${window.innerWidth - (profile === 'mobile' ? rc.right - 12 : rc.right - GUI_W - 40)}px`;
  slow.style.top = `${profile === 'mobile' ? rc.bottom - 32 : rc.top + 40}px`;
  const c = built.counts;
  // Il conto del budget del sito (CLAUDE.md, scene.ts) è sferette + campo + polvere; le frecce a parte.
  const total = c.shells + c.flow + c.dust;
  const budget = PROFILES[profile].budget;
  const fr = avg(live.frames);
  hud.textContent = [
    `${profile === 'mobile' ? `TELEFONO ${PHONE.w}×${PHONE.h}` : `DESKTOP ${W}×${H}`} · DPR ${nf(dpr, 2)} · buffer ${Math.round(W * dpr)}×${Math.round(H * dpr)} · ${gpuName}`,
    `particelle ${total.toLocaleString('it-IT')} / ${budget.toLocaleString('it-IT')} ${total <= budget ? '✓' : '✗ OLTRE IL BUDGET'} (sferette ${c.shells.toLocaleString('it-IT')} · campo ${c.flow.toLocaleString('it-IT')} · polvere ${c.dust}) + ${c.arrows} delle frecce · scie: 0 punti in più`,
    `frame ${nf(fr)} ms (${nf(fr ? 1000 / fr : 0, 0)} fps) · JS ${nf(avg(live.js), 2)} ms (flusso ${nf(avg(live.flow), 2)})${ui.ridotto ? ' · RIDUCI MOVIMENTO' : ''}`,
    waveOn()
      ? `onda: c′ = ${nf(cfg.onda.velocita, 0)} cm/s, attraversa la scena (${nf(sceneWidth * 100, 0)} cm) in ${nf(sceneWidth / cPrime(), 1)} s · β max ${nf(maxSpeed(trajs[1]) / cPrime(), 2)}${waveStats.active ? ` · IN CORSO: ritraccia ${nf(avg(waveStats.trace), 2)} ms (${waveStats.lines} linee)` : ''}`
      : '',
    bench,
  ]
    .filter(Boolean)
    .join('\n');
}

let last = performance.now();
let hudT = 0;
function loop(now: number) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  live.frames.push(now - last);
  last = now;
  const a = performance.now();
  live.flow.push(step(dt));
  live.js.push(performance.now() - a);
  for (const l of Object.values(live)) if (l.length > 90) l.shift();
  if ((hudT += dt) > 0.25) {
    hudT = 0;
    drawHud();
  }
}

// ── Pannello ────────────────────────────────────────────────────────────────

const gui = new GUI({ title: 'Lookdev · capitolo 02', width: GUI_W });
const onChange = () => save();

const fScene = gui.addFolder('Scena');
fScene
  .add(ui, 'telefono')
  .name('anteprima telefono (390×844)')
  .onChange((v: boolean) => {
    profile = v ? 'mobile' : 'desktop';
    built = build(profile);
    resize();
    bloomTitles();
    bench = '';
  });
fScene.add(ui, 'ridotto').name('riduci movimento');
fScene.add(ui, 'q1', -5, 5, 0.1).name('q₁ (µC)').onFinishChange((v: number) => setCharge(1, v));
fScene.add(ui, 'q2', -5, 5, 0.1).name('q₂ (µC)').onFinishChange((v: number) => setCharge(2, v));
fScene.add({ cambia: () => setCharge(1, Math.abs(target.q1 - 2) < 0.01 ? 4 : 2) }, 'cambia').name('q₁ +2 ↔ +4 (senza onda, impulso)');
fScene.add(cfg.scena, 'luceCariche', 0, 4, 0.05).name('luce delle cariche').onChange(onChange);
fScene.add(cfg.scena, 'luceCampo', 0, 4, 0.05).name('luce del campo').onChange(onChange);
fScene.add(cfg.scena, 'impulso', 0, 4, 0.05).name('impulso ogni 6 s').onChange(onChange);

const fInt = gui.addFolder('1 · Intensità ∝ |E|');
fInt.add(cfg.intensita, 'eMin', 2, 8, 0.05).name('log|E| min (N/C)').onChange(onChange);
fInt.add(cfg.intensita, 'eMax', 3, 9, 0.05).name('log|E| max (N/C)').onChange(onChange);
fInt.add(cfg.intensita, 'curva', 0.2, 4, 0.05).name('curva (esponente)').onChange(onChange);
fInt.add(cfg.intensita, 'luceMin', 0, 1, 0.01).name('luce al minimo').onChange(onChange);
fInt.add(cfg.intensita, 'luceMax', 0, 6, 0.05).name('luce al massimo').onChange(onChange);
fInt.add(cfg.intensita, 'grandMin', 0.005, 0.15, 0.001).name('grandezza min (u)').onChange(onChange);
fInt.add(cfg.intensita, 'grandMax', 0.005, 0.2, 0.001).name('grandezza max (u)').onChange(onChange);
fInt.add(cfg.intensita, 'maxPx', 2, 24, 0.5).name('tetto (px CSS)').onChange(onChange);

const bloomFolders = (['desktop', 'mobile'] as const).map((p) => {
  const f = gui.addFolder(`2 · Bloom ${p}`);
  const b = cfg.bloom[p];
  f.add(b, 'attivo').onChange(onChange);
  f.add(b, 'soglia', 0, 2, 0.01).onChange(onChange);
  f.add(b, 'intensita', 0, 3, 0.01).name('intensità').onChange(onChange);
  f.add(b, 'raggio', 0, 1, 0.01).onChange(onChange);
  f.add(b, 'risoluzione', 0.125, 1, 0.125).name('risoluzione (× canvas)').onChange(onChange);
  return { f, p };
});
function bloomTitles() {
  for (const { f, p } of bloomFolders) {
    f.title(`2 · Bloom ${p}${p === profile ? ' (in uso)' : ''}`);
    if (p === profile) f.open();
    else f.close();
  }
}
bloomTitles();

const fDepth = gui.addFolder('3 · Profondità');
fDepth.add(cfg.profondita, 'attiva').onChange(onChange);
fDepth.add(cfg.profondita, 'grandezza', 0, 3, 0.05).name('grandezza (esponente)').onChange(onChange);
fDepth.add(cfg.profondita, 'luce', 0, 4, 0.05).name('luce (esponente)').onChange(onChange);
fDepth.add(cfg.profondita, 'fuoco', -4, 4, 0.05).name('piano di fuoco (u)').onChange(onChange);
fDepth.add(cfg.profondita, 'ampiezza', 0.2, 10, 0.1).name('sfocatura piena a (u)').onChange(onChange);
fDepth.add(cfg.profondita, 'sfocaturaPx', 0, 20, 0.5).name('sfocatura max (px CSS)').onChange(onChange);
fDepth.add(cfg.profondita, 'conservaLuce', 0, 1, 0.05).name('sfocato = più tenue').onChange(onChange);

const fTrail = gui.addFolder('4 · Scie');
fTrail.add(cfg.scie, 'attive').onChange(onChange);
fTrail.add(cfg.scie, 'durata', 0, 0.6, 0.005).name('lunghezza (s di moto)').onChange(onChange);
fTrail.add(cfg.scie, 'maxPx', 0, 60, 1).name('tetto (px CSS)').onChange(onChange);
fTrail.add(cfg.scie, 'luce', 0, 1.5, 0.01).name('luce della coda').onChange(onChange);
fTrail.add(cfg.scie, 'caduta', 0.2, 5, 0.05).name('caduta della coda').onChange(onChange);
fTrail.add(cfg.scie, 'larghezza', 0.1, 1, 0.05).name('larghezza della coda').onChange(onChange);
fTrail.add(cfg.scie, 'esponente', 1, 5, 0.1).name('lunghezza ∝ velocità^k').onChange(onChange);

const fWave = gui.addFolder('5 · Onda (cariche che si spostano)');
fWave.add(cfg.onda, 'attiva').onChange(onChange);
fWave.add({ vicino: () => moveQ2(-STEP) }, 'vicino').name('q₂ si avvicina di 5 cm');
fWave.add({ lontano: () => moveQ2(STEP) }, 'lontano').name('q₂ si allontana di 5 cm');
fWave.add({ ch03: () => ch03Move() }, 'ch03').name('cap. 03: r da 30 a 15 cm (+2/+2, si spostano tutte e due)');
fWave.add({ ch02: () => placeAt(CH02) }, 'ch02').name('torna al cap. 02 (+2/−2, 20 cm)');
fWave.add({ ch01: () => placeAt(CH01) }, 'ch01').name('cap. 01 (carica sola, +4 µC)');
fWave
  .add(ui, 'spola')
  .name('avanti e indietro ogni 4 s')
  .onChange((v: boolean) => (spolaT = v ? 4 : 0));
fWave.add(cfg.onda, 'velocita', 5, 150, 1).name('c′, luce rallentata (cm/s)').onChange(onChange);
fWave.add(cfg.onda, 'durata', 0.1, 2, 0.05).name('durata spostamento (s)').onChange(onChange);
fWave.add(cfg.onda, 'luce', 0, 8, 0.05).name('luce sulla piega').onChange(onChange);

const fArrow = gui.addFolder('7 · Frecce e sferetta');
fArrow.add(cfg.frecce, 'opache').name('frecce opache sopra (dalla superficie)').onChange(onChange);
fArrow.add(cfg.frecce, 'larghezza', 1, 8, 0.5).name('larghezza (px CSS)').onChange(onChange);
fArrow.add(cfg.frecce, 'bordo', 0, 4, 0.5).name('bordo del colore di fondo (px)').onChange(onChange);
fArrow.add(cfg.sferetta, 'opaca').name('sferetta opaca').onChange(onChange);
for (const p of ['desktop', 'mobile'] as const) {
  fArrow.add(cfg.sferetta[p], 'metallo', 0, 1, 0.05).name(`${p}: punti di metallo`).onChange(onChange);
  fArrow.add(cfg.sferetta[p], 'luceMetallo', 0, 1.5, 0.05).name(`${p}: luce del metallo`).onChange(onChange);
  fArrow.add(cfg.sferetta[p], 'grandezza', 0.5, 3, 0.1).name(`${p}: grandezza dei punti`).onChange(onChange);
}
fArrow.add({ giro: () => ((orbit.yaw = 50), (orbit.pitch = 10)) }, 'giro').name('guarda di lato (50°)');

const fOut = gui.addFolder('6 · Uscita');
fOut.add(cfg.uscita, 'aces').name('tone mapping ACES').onChange(onChange);
fOut.add(cfg.uscita, 'esposizione', 0.2, 3, 0.01).onChange(onChange);
fOut.add(cfg.uscita, 'srgb').name('conversione sRGB').onChange(onChange);

const loadPreset = (p: Config) => {
  assign(cfg as unknown as Record<string, unknown>, clone(p) as unknown as Record<string, unknown>);
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
  save();
};
const actions = {
  copia: () => {
    const json = JSON.stringify(cfg, null, 2);
    console.info('[lookdev] valori\n' + json);
    const out = document.querySelector<HTMLDialogElement>('#out')!;
    out.querySelector('pre')!.textContent = json;
    navigator.clipboard?.writeText(json).then(
      () => (out.querySelector('p')!.textContent = 'Copiati negli appunti (anche in console).'),
      () => (out.querySelector('p')!.textContent = 'Appunti non disponibili: selezionali qui sotto (sono anche in console).'),
    );
    out.showModal();
  },
  misura: () => runMeasure(),
  proposta: () => loadPreset(PROPOSAL),
  sito: () => {
    ui.spola = false;
    loadPreset(SITE);
  },
  tutto: () => {
    cfg.bloom.desktop.attivo = cfg.bloom.mobile.attivo = true;
    cfg.profondita.attiva = cfg.scie.attive = cfg.onda.attiva = true;
    ui.spola = true;
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    save();
  },
};
gui.add(actions, 'copia').name('copia valori (JSON)');
gui.add(actions, 'misura').name('misura ms per frame');
gui.add(actions, 'tutto').name('tutto acceso');
gui.add(actions, 'proposta').name('valori proposti');
gui.add(actions, 'sito').name('come il sito oggi');
fScene.close();

document.querySelector('#out button')!.addEventListener('click', () => document.querySelector<HTMLDialogElement>('#out')!.close());

// Per lo script di verifica (scripts/verify/lookdev.mjs).
Object.assign(window, {
  __lookdev: {
    measure: runMeasure,
    preset: (name: 'sito' | 'proposta' | 'tutto') => actions[name](),
    setProfile: (p: Profile) => {
      ui.telefono = p === 'mobile';
      profile = p;
      built = build(profile);
      resize();
      bloomTitles();
      gui.controllersRecursive().forEach((c) => c.updateDisplay());
    },
    setReduced: (r: boolean) => {
      ui.ridotto = r;
      gui.controllersRecursive().forEach((c) => c.updateDisplay());
    },
    move: (dx: number) => moveQ2(dx),
    ch03: () => ch03Move(),
    ch02: () => placeAt(CH02),
    ch01: () => placeAt(CH01),
    setSrgb: (on: boolean) => {
      cfg.uscita.srgb = on;
      gui.controllersRecursive().forEach((c) => c.updateDisplay());
    },
    setConfig: (c: Config) => loadPreset(c),
    forces: () => ({ ...forces, x1: shown.x1, x2: shown.x2, wave: waveStats.active }),
    panel: () => panel.textContent,
    setQ1: (q: number) => setCharge(1, q),
    spola: (on: boolean) => ((ui.spola = on), (spolaT = 0)),
    waveActive: () => waveStats.active,
    x2: () => shown.x2,
    dist: () => lastDist,
    counts: () => ({ ...built.counts, pointMax }),
    config: () => clone(cfg),
    setArrows: (opache: boolean, larghezza = 3, bordo = 1.5) => {
      Object.assign(cfg.frecce, { opache, larghezza, bordo });
      gui.controllersRecursive().forEach((c) => c.updateDisplay());
    },
    setSphere: (opaca: boolean, mobile?: { metallo: number; luceMetallo: number; grandezza: number }) => {
      cfg.sferetta.opaca = opaca;
      if (mobile) Object.assign(cfg.sferetta.mobile, mobile);
      gui.controllersRecursive().forEach((c) => c.updateDisplay());
    },
    setOrbit: (yaw: number, pitch: number) => Object.assign(orbit, { yaw, pitch }),
  },
});

console.info(`[lookdev] ${gl instanceof WebGL2RenderingContext ? 'WebGL2' : 'WebGL1'} · ${gpuName} · gl_PointSize max ${pointMax}`);
resize();
requestAnimationFrame(loop);
