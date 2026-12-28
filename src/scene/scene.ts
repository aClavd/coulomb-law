import * as THREE from 'three';
import { fromMicroCoulomb, inductionCoefficient, kinematicsAt, minMoveDuration, retardedFieldInto, waveEnd, type History, type Move } from '../physics';
import { COLORS } from '../theme';
import { FieldFlow, MAX_SPEED, WORLD } from './fieldFlow';
import {
  GHOST_HALF,
  HEAD_ANGLE,
  arrowPoints,
  arrowSpans,
  arrowVisibility,
  composition,
  fitCamera,
  forceMultiple,
  formatMultiple,
  screenBox,
  CHARGE_RADIUS,
  chargeRadii,
  toScreen,
  type Fit,
  type Rect,
  type View,
} from './framing';
import { DAMP_RATES, INITIAL_STATE, dampState, stateDelta, type SceneState } from './state';
import { probeAt as probeMeasure, type ProbeResult } from './probe';
import { flowFragment, flowVertex, pointFragment, pointVertex, shellFragment, shellVertex } from './shaders';
import { createPost } from './post';
import { arrowShape, createArrowLayer, newArrowShape } from './arrowLayer';
import { LOOK } from './look';
import { ARROW, DUST_POINTS, FLOW, SHELL_POINTS } from './budget';
import { mountFallback2D } from './fallback2d';
import { LANG } from '../i18n';

/** Etichetta di una freccia sullo schermo (px CSS). */
export interface ArrowLabel {
  /** Punta della freccia. */
  x: number;
  y: number;
  /** Bordo superiore della sferetta sullo schermo (y): l'etichetta sta sopra. */
  top: number;
  /** Verso della freccia sullo schermo: l'etichetta sta oltre la punta. */
  dir: number;
  text: string;
  /** Carica su cui agisce la freccia (µC): l'etichetta ne prende il colore. */
  q: number;
  alpha: number;
}

/** Onda del laboratorio, come la passa lab.ts a ogni frame. */
export interface LabWaveInput {
  trajs: readonly [History, History];
  /** Orologio del laboratorio (s di tempo mostrato). */
  t: number;
  /** c′ efficace (m/s) e c′ del laboratorio. */
  c: number;
  c0: number;
  /** Onda visibile (movimenti nella storia, c′ efficace non troppo grande). */
  active: boolean;
  /** Forze sulle due cariche (N, componente x): quelle che muovono le cariche. */
  f: readonly [number, number];
}

export interface SceneHandle {
  /** Stato verso cui la scena si muove; con `snap` lo applica subito (trascinamento, moto libero). */
  setTarget(s: SceneState, snap?: boolean): void;
  /** Stato mostrato in questo istante (quello da cui si calcolano le letture). */
  current(): SceneState;
  /** Raccolta delle particelle dell'intro nella carica (0 = sparse, 1 = carica). */
  setGather(v: number): void;
  /** Movimento ridotto: niente flusso né respiro, stato applicato subito. */
  setReduced(reduced: boolean): void;
  /** Chiamata a ogni frame in cui lo stato mostrato è cambiato. */
  onChange(cb: (s: SceneState) => void): void;
  /** Chiamata dopo ogni frame disegnato con le etichette delle frecce da mostrare (px CSS). */
  onFrame(cb: (labels: ArrowLabel[]) => void): void;
  /** Chiamata quando l'onda del campo comincia (c′ della sezione, m/s) e quando finisce (null). */
  onWave(cb: (c: number | null) => void): void;
  /**
   * Laboratorio: onda del campo dalle storie del laboratorio (lab/wave.ts), che
   * tiene anche orologio, c′ efficace e forze (quelle della dinamica); null fuori.
   */
  setLabWave(w: LabWaveInput | null): void;
  /** Fin dove (m) il fronte dell'onda si vede ancora nell'inquadratura attuale. */
  waveReach(): number;
  /** Laboratorio: la camera non segue più il cursore (il mouse serve a trascinare). */
  setInteractive(on: boolean): void;
  /** Punto dell'asse delle cariche (x in metri) più vicino al cursore, o null. */
  axisFromScreen(clientX: number, clientY: number): number | null;
  /** Dove compare sullo schermo il punto x (m) dell'asse, e il raggio in px di una carica q (µC) lì. */
  screenOf(which: 1 | 2): { x: number; y: number; radius: number };
  /** Spazio libero (px CSS) in cui inquadrare cariche e frecce: tra testo e pannello letture. */
  setFrame(frame: Rect): void;
  /** Zona del testo (px CSS): dietro di essa le particelle si attenuano. */
  setTextArea(area: Rect): void;
  /** Sonda luminosa del cursore "carica di prova": punto (px CSS) e accesa/spenta. */
  setProbe(clientX: number, clientY: number, on: boolean): void;
  /** Campo E nel punto (px CSS) dello schermo, con lo stato e l'inquadratura mostrati. */
  probeAt(clientX: number, clientY: number): ProbeResult | null;
  /** Parallax della polvere di fondo: spostamento verticale in px CSS (0 con movimento ridotto). */
  setDustOffset(px: number): void;
  /** Ferma (true) o riprende il disegno: il laboratorio da solo quando il suo iframe non si vede. */
  setPaused(paused: boolean): void;
}

const MOBILE = 760;
// Punti: budget.ts (≤ 20k desktop, ≤ 8k mobile, frecce comprese; test in fieldFlow.test.ts).
/** Frazione dei punti accesa per µC (densità media): a 5 µC il 60% dei punti di carica. */
const SURFACE_DENSITY = 0.12;
/** Punti che disegnano sempre la sferetta di metallo (grigi, tenui), anche scarica. */
const METAL_FRACTION = 0.1;
/**
 * Su mobile la sferetta è piccola e la scena attenuata (dim 0,35): con pochi
 * punti di metallo a luce 0,18 a +1 µC si vedevano solo puntini arancioni
 * sparsi, non una superficie. Lì più metallo (35%), più luce e punti più
 * grandi. Con la sferetta opaca (metà dei punti nascosta) luce 0,6 e ×2,2
 * (erano 0,4 e ×1,7; provato nel lookdev). Non più metallo: i punti di carica
 * si scelgono tra i non-metallo, e |q| si legge dalla loro densità.
 */
const SHELL_LOOK = {
  desktop: { metalFraction: METAL_FRACTION, metalLight: 0.18, size: 1 },
  mobile: { metalFraction: 0.35, metalLight: 0.6, size: 2.2 },
};
/** Raggio del fronte del campo (unità di scena) per reach = 0 e reach = 1. */
const REACH_MIN = 0.4;
const REACH_SPAN = 8;
/** Cursore: rotazione massima della camera (gradi) e raggio della sonda (px CSS). */
/**
 * Cursore: la camera gira attorno alle cariche (che restano ferme al centro
 * dell'inquadratura). Mouse a sinistra → si guarda da sinistra; in alto → dall'alto.
 */
const ORBIT_YAW = 25; // gradi
const ORBIT_PITCH = 15; // gradi
const PROBE_RADIUS = 110;
const SHELL_PROBE = 1.5;
/** Sferetta opaca: raggio della sfera che scrive la profondità, in frazione del guscio. */
const OCCLUDER_RADIUS = 0.985;

const neutral = new THREE.Color(COLORS.neutral);
const warm = new THREE.Color(COLORS.positive);
const cold = new THREE.Color(COLORS.negative);

/** Colore della carica: caldo/freddo per segno, sfuma nel grigio vicino a zero. */
function chargeColor(out: THREE.Color, uC: number): THREE.Color {
  const t = Math.min(1, Math.abs(uC) / 0.4);
  return out.copy(neutral).lerp(uC >= 0 ? warm : cold, t);
}


export function mountScene(canvas: HTMLCanvasElement): SceneHandle {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return mountFallback2D(canvas);
  }
  renderer.setClearColor(0x000000, 0);
  if (import.meta.env.DEV) {
    // Per le prove su browser diversi (Safari): quale GPU e quale contesto.
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    console.info(`[scena] ${gl instanceof WebGL2RenderingContext ? 'WebGL2' : 'WebGL1'} · ${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)} · DPR ${window.devicePixelRatio}`);
  }

  const mobile = window.innerWidth < MOBILE;
  const scene = new THREE.Scene();
  // Cariche, linee di campo e frecce; la polvere resta fuori, più lontana.
  const rig = new THREE.Group();
  scene.add(rig);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  // Bloom, tone mapping ACES, conversione sRGB e fondo (post.ts).
  const post = createPost(renderer, scene, camera, mobile);
  const gl = renderer.getContext();
  const pointMax = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array)[1] ?? 64;

  // Profondità e sfocatura (look.ts): fuoco sul piano delle cariche, aggiornato a ogni frame.
  const depthU = {
    uFocus: { value: 10 },
    uDepthSize: { value: LOOK.depth.size },
    uDepthBright: { value: LOOK.depth.light },
    uDofRange: { value: LOOK.depth.range },
    uDofPx: { value: LOOK.depth.blurPx },
    uDofEnergy: { value: LOOK.depth.keepLight },
  };
  const uScale = { value: 1 };
  const uMinSize = { value: 1 };
  const uTime = { value: 0 };
  const uGather = { value: 0 };
  const uDim = { value: 1 };

  const uProbe = { value: new THREE.Vector2(-1e4, -1e4) };
  const uViewport = { value: new THREE.Vector2(1, 1) };
  const uProbeOn = { value: 0 };
  // Raggio della sonda in pixel del buffer: per i gusci è più ampio, così la
  // carica "sente" il cursore già quando ci si avvicina.
  const uProbeRadius = { value: PROBE_RADIUS };
  /** Dimensione massima delle particelle del campo sullo schermo (px del buffer). */
  const uMaxSize = { value: 7 };
  const uShellMaxSize = { value: 14 };
  const uShellProbeRadius = { value: PROBE_RADIUS * SHELL_PROBE };
  /** Scala della nuvola dell'intro: distanza della camera / 9 (la nuvola è pensata per 9 unità). */
  const uScatterScale = { value: 1 };
  /** Zona del testo in pixel del buffer (sinistra, destra, basso, alto) e larghezza del bordo sfumato. */
  const uTextRect = { value: new THREE.Vector4(-1e6, -1e6, -1e6, -1e6) };
  const uTextFade = { value: 30 };
  /** Spostamento verticale della polvere (px del buffer). Frecce e centri non si spostano. */
  const uDustShift = { value: 0 };
  const uNoShift = { value: 0 };
  let dustOffsetCss = 0;
  let textAreaCss: Rect | null = null;
  const updateTextRect = () => {
    if (!textAreaCss) return;
    const d = bufferDpr;
    uTextRect.value.set(textAreaCss.left * d, textAreaCss.right * d, (height - textAreaCss.bottom) * d, (height - textAreaCss.top) * d);
    uTextFade.value = 30 * d;
  };

  // ── Sferette conduttrici delle due cariche ──────────────────────────────
  // Punti solo sulla superficie (spirale di Fibonacci). Il valore di |q| si
  // legge dalla densità dei punti accesi (shellVertex), il raggio è fisso.
  const shellLook = mobile ? SHELL_LOOK.mobile : SHELL_LOOK.desktop;
  const makeShell = (n: number) => {
    const dir = new Float32Array(n * 3);
    const scatter = new Float32Array(n * 3);
    const rand = new Float32Array(n);
    const pick = new Float32Array(n);
    const size = new Float32Array(n);
    const alpha = new Float32Array(n);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - y * y);
      dir.set([Math.cos(golden * i) * r, y, Math.sin(golden * i) * r], i * 3);
      scatter.set([(Math.random() - 0.5) * 16, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10 - 2], i * 3);
      rand[i] = Math.random();
      pick[i] = Math.random();
      size[i] = (0.011 + Math.random() * 0.011) * shellLook.size;
      alpha[i] = 0.35 + Math.random() * 0.4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    geo.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
    geo.setAttribute('aPick', new THREE.BufferAttribute(pick, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
    const mat = new THREE.ShaderMaterial({
      vertexShader: shellVertex,
      fragmentShader: shellFragment,
      uniforms: {
        uScale, uMinSize, uTime, uGather, uDim, uProbe, uViewport, uProbeOn,
        uProbeRadius: uShellProbeRadius,
        // Dimensione massima dei punti (px CSS × densità): la nuvola dell'intro può passare vicino all'obiettivo.
        uMaxSize: uShellMaxSize,
        uPull: { value: 0 },
        uNear: { value: 1 },
        uCenter: { value: new THREE.Vector3() },
        uRadius: { value: CHARGE_RADIUS },
        uCharge: { value: 0 },
        uInduction: { value: 0 },
        uOtherDir: { value: 0 },
        uScatterScale,
        uDensity: { value: SURFACE_DENSITY },
        uMetalFrac: { value: shellLook.metalFraction },
        uMetalLight: { value: shellLook.metalLight },
        uGain: { value: LOOK.scene.chargeLight },
        ...depthU,
        uColorPos: { value: warm.clone() },
        uColorNeg: { value: cold.clone() },
        uColorMetal: { value: neutral.clone() },
        uOpacity: { value: 1 },
        uOtherCenter: { value: new THREE.Vector3() },
        uOtherOcc: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      // Niente depth test: la metà posteriore e i punti dietro l'altra sferetta
      // si nascondono nel vertex shader (shellVertex), senza tagliare gli sprite.
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    rig.add(pts);
    return mat.uniforms;
  };
  // Sferetta opaca: una sfera appena più piccola del guscio (0,985 R) che
  // scrive solo la profondità e si disegna per prima. Campo e polvere usano il
  // depth test, quindi dietro la sferetta non si vedono; i punti della sferetta
  // no (tagliava gli sprite): la loro metà posteriore la nasconde shellVertex.
  const occluderGeo = new THREE.SphereGeometry(CHARGE_RADIUS * OCCLUDER_RADIUS, 48, 32);
  const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  const occluders = [0, 1].map(() => {
    const m = new THREE.Mesh(occluderGeo, occluderMat);
    m.renderOrder = -1;
    m.visible = false;
    rig.add(m);
    return m;
  });
  const nShell = mobile ? SHELL_POINTS.mobile : SHELL_POINTS.desktop;
  const shell1 = makeShell(nShell);
  const shell2 = makeShell(nShell);

  // ── Particelle sulle linee di campo ─────────────────────────────────────
  const flow = new FieldFlow(mobile ? FLOW.mobile : FLOW.desktop);
  /** Proiezione × vista × modello: dalle coordinate delle particelle allo spazio di clip. */
  const flowView = new THREE.Matrix4();
  const flowGeo = new THREE.BufferGeometry();
  const flowPos = new THREE.BufferAttribute(flow.positions, 3).setUsage(THREE.DynamicDrawUsage);
  const flowAlpha = new THREE.BufferAttribute(flow.alphas, 1).setUsage(THREE.DynamicDrawUsage);
  flowGeo.setAttribute('position', flowPos);
  flowGeo.setAttribute('aAlpha', flowAlpha);
  const flowLogE = new THREE.BufferAttribute(flow.logE, 1).setUsage(THREE.DynamicDrawUsage);
  const flowVel = new THREE.BufferAttribute(flow.vel, 3).setUsage(THREE.DynamicDrawUsage);
  flowGeo.setAttribute('aLogE', flowLogE);
  flowGeo.setAttribute('aVel', flowVel);
  const flowKink = new THREE.BufferAttribute(flow.kink, 1).setUsage(THREE.DynamicDrawUsage);
  flowGeo.setAttribute('aKink', flowKink);
  flowGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  flowGeo.setDrawRange(0, flow.count);
  const flowUniforms = {
    uScale, uMinSize, uDim, uProbe, uViewport, uProbeOn, uProbeRadius, uMaxSize,
    uNear: { value: 10 },
    uTextRect,
    uTextFade,
    uPull: { value: 0.12 },
    uColor: { value: new THREE.Color(COLORS.particle) },
    uOpacity: { value: 0 },
    // Luce e grandezza ∝ log|E| (look.ts).
    uEMin: { value: LOOK.intensity.eMin },
    uEMax: { value: LOOK.intensity.eMax },
    uCurve: { value: LOOK.intensity.curve },
    uBMin: { value: LOOK.intensity.lightMin },
    uBMax: { value: LOOK.intensity.lightMax },
    uSMin: { value: LOOK.intensity.sizeMin },
    uSMax: { value: LOOK.intensity.sizeMax },
    uGain: { value: LOOK.scene.fieldLight },
    // Scie a cometa: durata aggiornata a ogni frame (0 con movimento ridotto).
    uTrailT: { value: 0 },
    uTrailMax: { value: LOOK.trails.maxPx },
    uTrailExp: { value: LOOK.trails.speedExp },
    uTrailVRef: { value: MAX_SPEED },
    uPointMax: { value: pointMax },
    uTrailGain: { value: LOOK.trails.tailLight },
    uTrailFall: { value: LOOK.trails.falloff },
    uTrailWidth: { value: LOOK.trails.width },
    uShellC1: { value: new THREE.Vector3() },
    uShellC2: { value: new THREE.Vector3() },
    uShellR: { value: CHARGE_RADIUS },
    uShell2: { value: 0 },
    // Onda: luce in più dove le linee piegano.
    uKinkGain: { value: LOOK.wave.kinkLight },
    ...depthU,
  };
  rig.add(
    new THREE.Points(
      flowGeo,
      new THREE.ShaderMaterial({
        vertexShader: flowVertex,
        fragmentShader: flowFragment,
        uniforms: flowUniforms,
        transparent: true,
        depthWrite: false,
        depthTest: true, // sferetta opaca: ciò che sta dietro non si vede
        blending: THREE.AdditiveBlending,
      }),
    ),
  );

  // ── Frecce delle forze (dal capitolo 02) ────────────────────────────────
  // Partono dalla superficie della carica su cui agiscono e puntano nel verso
  // della forza (geometria in framing.ts). Sono uno strato a parte, opaco,
  // disegnato dopo il post-processing (arrowLayer.ts): fuori dal bloom, sopra
  // il campo, nel colore esatto di theme.ts. Di punti restano solo il segno
  // fantasma e il punto al centro della carica.
  const GHOST_N = ARROW.ghost;
  const arrowLayer = createArrowLayer(2);
  arrowLayer.setStyle(LOOK.arrows.widthPx, LOOK.arrows.borderPx);
  const arrowShapes = [newArrowShape(), newArrowShape()];
  const arrowColor = new THREE.Color();
  const makeArrow = (n: number, size: number) => {
    const pos = new Float32Array(n * 3);
    const alpha = new Float32Array(n);
    const geo = new THREE.BufferGeometry();
    const pAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    const aAttr = new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pAttr);
    geo.setAttribute('aAlpha', aAttr);
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n).fill(size), 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
    const uniforms = { uScale, uMinSize, uDim, uViewport, uTextRect, uTextFade, uShiftY: uNoShift, ...depthU, uColor: { value: new THREE.Color() }, uOpacity: { value: 0 } };
    rig.add(
      new THREE.Points(
        geo,
        new THREE.ShaderMaterial({
          vertexShader: pointVertex,
          fragmentShader: pointFragment,
          uniforms,
          transparent: true,
          depthWrite: false,
          depthTest: true, // sferetta opaca: ciò che sta dietro non si vede
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
    return { pos, alpha, pAttr, aAttr, uniforms };
  };
  // Segni fantasma (scala lineare, cap. 03): lunghezza della freccia a 30 cm, in grigio.
  const ghosts = [makeArrow(GHOST_N, 0.03), makeArrow(GHOST_N, 0.03)] as const;
  for (const g of ghosts) g.uniforms.uColor.value.set(COLORS.particle);

  /** Segno fantasma: trattino perpendicolare all'asse in x, rivolto alla camera (sy, sz). */
  const drawGhost = (g: ReturnType<typeof makeArrow>, x: number, sy: number, sz: number) => {
    for (let i = 0; i < GHOST_N; i++) {
      const w = ((i / (GHOST_N - 1)) * 2 - 1) * GHOST_HALF;
      g.pos.set([x, w * sy, w * sz], i * 3);
      g.alpha[i] = 0.55;
    }
    g.pAttr.needsUpdate = true;
    g.aAttr.needsUpdate = true;
  };

  // ── Polvere: punti lontani e fermi che danno profondità ─────────────────
  {
    const n = mobile ? DUST_POINTS.mobile : DUST_POINTS.desktop;
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const alpha = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = Math.acos(2 * Math.random() - 1);
      const p = Math.random() * Math.PI * 2;
      const r = 9 + Math.random() * 16;
      pos.set([r * Math.sin(t) * Math.cos(p), r * Math.cos(t) * 0.6, r * Math.sin(t) * Math.sin(p)], i * 3);
      const bright = Math.random() < 0.03;
      size[i] = bright ? 0.22 : 0.05 + Math.random() * 0.07;
      alpha[i] = bright ? 0.9 : 0.15 + Math.random() * 0.3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    scene.add(
      new THREE.Points(
        geo,
        new THREE.ShaderMaterial({
          vertexShader: pointVertex,
          fragmentShader: pointFragment,
          uniforms: { uScale, uMinSize, uDim, uViewport, uTextRect, uTextFade, uShiftY: uDustShift, ...depthU, uColor: { value: new THREE.Color(COLORS.particle) }, uOpacity: { value: 1 } },
          transparent: true,
          depthWrite: false,
          depthTest: true, // sferetta opaca: ciò che sta dietro non si vede
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
  }

  // ── Dimensioni e camera ─────────────────────────────────────────────────
  let width = 0;
  let height = 0;
  let bufferDpr = 1;
  const resize = () => {
    // Dimensioni del canvas (fixed, inset 0), non della finestra: con una barra di
    // scorrimento classica il canvas è più stretto di innerWidth, e il buffer
    // deve avere le sue proporzioni (altrimenti immagine schiacciata e DPR > 1,5).
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    // Sul telefono la barra degli indirizzi cambia l'altezza di continuo:
    // ridimensioniamo solo se cambia la larghezza o se l'altezza cresce molto.
    if (w === width && Math.abs(h - height) < 120) return;
    width = w;
    height = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    post.setSize(w, h, dpr);
    camera.aspect = w / h;
    // Lo spostamento dell'immagine (setViewOffset) lo decide l'inquadratura a ogni frame.
    camera.updateProjectionMatrix();
    if (!frameSet) freeArea = freeAreaTarget = defaultFrame(w, h);
    uScale.value = (h * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    uMinSize.value = 1.2 * dpr;
    uMaxSize.value = LOOK.intensity.maxPx * dpr;
    flowUniforms.uTrailMax.value = LOOK.trails.maxPx * dpr;
    depthU.uDofPx.value = LOOK.depth.blurPx * dpr;
    uShellMaxSize.value = 14 * dpr;
    uViewport.value.set(w * dpr, h * dpr);
    uProbeRadius.value = PROBE_RADIUS * dpr;
    uShellProbeRadius.value = PROBE_RADIUS * SHELL_PROBE * dpr;
    bufferDpr = dpr;
    updateTextRect();
    uDustShift.value = reduced ? 0 : dustOffsetCss * dpr;
    bufferDpr = dpr;
    dirty = true;
  };

  // ── Inquadratura: cariche e frecce nello spazio libero ────────────────────
  /** Prima che la pagina misuri il frame: la metà destra (desktop) o la parte alta (mobile). */
  const defaultFrame = (w: number, h: number): Rect =>
    w >= MOBILE ? { left: w * 0.42, right: w * 0.78, top: 64, bottom: h - 24 } : { left: 16, right: w - 16, top: 60, bottom: h * 0.44 - 16 };
  let freeArea: Rect = defaultFrame(window.innerWidth, window.innerHeight);
  /** Il frame cambia (laboratorio, resize): la camera lo insegue smorzata invece di saltare. */
  let freeAreaTarget: Rect = { ...freeArea };
  let frameSet = false;
  let lastFit: Fit | null = null;
  let lastView: View | null = null;

  // ── Stato e loop ────────────────────────────────────────────────────────
  let target: SceneState = { ...INITIAL_STATE };
  let shown: SceneState = { ...INITIAL_STATE };
  let reduced = false;
  let dirty = true;
  let gatherTarget = 0;
  let interactive = false;
  const listeners: ((s: SceneState) => void)[] = [];
  const frameListeners: ((labels: ArrowLabel[]) => void)[] = [];

  /**
   * Etichette ×1/×4/×16 delle frecce (solo scala lineare): punta sullo schermo,
   * verso (±1 in x), testo e opacità. Il testo dipende dallo stato mostrato,
   * quindi cambia solo quando cambia lo stato (nei vuoti tra i blocchi).
   */
  const arrowLabels = (s: SceneState): ArrowLabel[] => {
    if (!lastFit || !lastView) return [];
    const spans = arrowSpans(s, Math.min(1, arrowVisibility(s, uGather.value)));
    const text = formatMultiple(LANG, forceMultiple(s));
    return spans.map((a) => {
      const tip = toScreen([a.tip, 0, 0], lastFit!, lastView!) ?? [0, 0];
      const center = toScreen([a.center, 0, 0], lastFit!, lastView!) ?? [0, 0];
      // Bordo superiore della sferetta: il punto più alto tra quelli della sfera proiettata.
      const up = lastFit && lastView ? screenBox([[a.center, a.r, 0], [a.center, 0, a.r], [a.center, 0, -a.r]], lastFit, lastView) : null;
      const top = Math.min(up?.top ?? center[1], tip[1]);
      return { x: tip[0], y: tip[1], top, dir: Math.sign(tip[0] - center[0]) || 1, text, q: a.q, alpha: a.ghostAlpha };
    });
  };

  // ── Cursore: la camera gira attorno alle cariche, sonda luminosa sulle particelle ──
  // Solo con mouse/trackpad (hover + puntatore fine), da tablet in su e con
  // il movimento consentito. Non tocca lo stato: le letture restano quelle vere.
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const pointer = { x: 0, y: 0, on: 0 }; // bersaglio: x, y in [−1, 1]
  const look = { x: 0, y: 0, on: 0 }; // valori smorzati
  // La sonda luminosa la comanda il cursore "carica di prova" (src/ui/cursor.ts):
  // stesso strumento, stesso punto, accesa solo quando misura.
  let probeX = -1e4;
  let probeY = -1e4;
  let probeTarget = 0;
  const pointerAllowed = () => !reduced && finePointer.matches && width >= MOBILE;
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || !pointerAllowed()) return;
      pointer.x = (e.clientX / width) * 2 - 1;
      pointer.y = (e.clientY / height) * 2 - 1;
      pointer.on = 1;
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    pointer.on = 0;
  });
  window.addEventListener('blur', () => {
    pointer.on = 0;
  });

  const apply = (s: SceneState) => {
    // La seconda carica conta con il suo peso di presenza (0 = assente).
    flow.setCharges(s.q1, s.x1, s.q2Visible > 0.02 ? s.q2 * s.q2Visible : 0, s.x2, waveActive ? { trajs: waveTrajs, t: waveT, c: waveC } : undefined);
    shell1.uCenter!.value.set(s.x1 * WORLD, 0, 0);
    // Sferette: raggio fisso, densità di superficie ∝ |q| con l'induzione.
    const q2eff = s.q2Visible > 0.02 ? s.q2 * s.q2Visible : 0;
    const rM = Math.abs(s.x2 - s.x1);
    shell1.uCharge!.value = s.q1;
    shell1.uInduction!.value = inductionCoefficient(fromMicroCoulomb(s.q1), fromMicroCoulomb(q2eff), rM);
    shell1.uOtherDir!.value = q2eff !== 0 ? Math.sign(s.x2 - s.x1) : 0;
    shell2.uCharge!.value = s.q2;
    shell2.uInduction!.value = inductionCoefficient(fromMicroCoulomb(s.q2), fromMicroCoulomb(s.q1), rM);
    shell2.uOtherDir!.value = Math.sign(s.x1 - s.x2);

    shell2.uCenter!.value.set(s.x2 * WORLD, 0, 0);
    flowUniforms.uShellC1.value.set(s.x1 * WORLD, 0, 0);
    flowUniforms.uShellC2.value.set(s.x2 * WORLD, 0, 0);
    flowUniforms.uShell2.value = q2eff !== 0 ? 1 : 0;
    shell2.uOpacity!.value = s.q2Visible;
    // Sferette opache: la sfera che scrive la profondità cresce alla fine della
    // raccolta dell'intro e con la comparsa della seconda carica (niente scatti,
    // e nessun buco nel campo dove la seconda carica non c'è ancora).
    const smooth = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const occ1 = smooth(0.9, 1, uGather.value);
    const occ2 = occ1 * smooth(0.3, 1, s.q2Visible);
    [occ1, occ2].forEach((k, i) => {
      const m = occluders[i]!;
      m.visible = k > 0.001;
      m.scale.setScalar(Math.max(1e-3, k));
      m.position.set((i ? s.x2 : s.x1) * WORLD, 0, 0);
    });
    // Ogni sferetta nasconde i punti dell'altra che stanno dietro di essa.
    shell1.uOtherCenter!.value.set(s.x2 * WORLD, 0, 0);
    shell1.uOtherOcc!.value = occ2 > 0.001 ? CHARGE_RADIUS * OCCLUDER_RADIUS * occ2 : 0;
    shell2.uOtherCenter!.value.set(s.x1 * WORLD, 0, 0);
    shell2.uOtherOcc!.value = occ1 > 0.001 ? CHARGE_RADIUS * OCCLUDER_RADIUS * occ1 : 0;
    const qMax = Math.max(Math.abs(s.q1), Math.abs(s.q2 * s.q2Visible));
    flowUniforms.uOpacity.value = Math.min(1, qMax / 0.3) * Math.max(0, (uGather.value - 0.5) * 2);
    uDim.value = 1 - s.dim;

    // Forze: frecce calcolate dal modulo di fisica sullo stato mostrato (framing.ts).
    const showF = arrowVisibility(s, uGather.value);
    const spans = arrowSpans(s, Math.min(1, showF));
    // Direzione perpendicolare all'asse x e alla linea di vista: (0, −cos p·cos y, sin p).
    const yawDeg = s.camYaw + look.x * ORBIT_YAW;
    const pitchDeg = THREE.MathUtils.clamp(s.camPitch - look.y * ORBIT_PITCH, -40, 80);
    const yaw = THREE.MathUtils.degToRad(yawDeg);
    const pitch = THREE.MathUtils.degToRad(pitchDeg);
    let hy = Math.cos(pitch) * Math.cos(yaw);
    let hz = -Math.sin(pitch);
    const hn = Math.hypot(hy, hz) || 1;
    hy /= hn;
    hz /= hn;
    ghosts.forEach((g, i) => {
      const span = spans[i];
      if (!span || Math.abs(span.tip - span.tail) < 1e-4) {
        arrowLayer.set(i, null);
        g.uniforms.uOpacity.value = 0;
        return;
      }
      arrowShape(arrowShapes[i]!, span.tail, span.tip, span.head, HEAD_ANGLE, hy, hz, rig.position, span.center, span.r);
      // L'altra sferetta nasconde la parte di freccia che sta dietro di essa (arrowLayer.ts).
      const mine = Math.abs(span.center - s.x1 * WORLD) < Math.abs(span.center - s.x2 * WORLD) ? 0 : 1;
      const occOther = mine ? occ1 : occ2;
      arrowShapes[i]!.other.set((mine ? s.x1 : s.x2) * WORLD, 0, 0).add(rig.position);
      arrowShapes[i]!.otherRadius = occOther > 0.001 ? CHARGE_RADIUS * OCCLUDER_RADIUS * occOther : 0;
      // Come il resto della scena, attenuata dove la scena è attenuata (dim).
      arrowLayer.set(i, arrowShapes[i]!, chargeColor(arrowColor, span.q), Math.min(1, showF) * uDim.value);
      if (span.ghostAlpha > 0.01) drawGhost(g, span.ghost, hy, hz);
      g.uniforms.uOpacity.value = span.ghostAlpha > 0.01 ? span.ghostAlpha : 0;
    });

    // Camera: inquadratura automatica nello spazio libero tra testo e pannello.
    const view: View = { yaw: yawDeg, pitch: pitchDeg, fov: camera.fov, width, height };
    const fit = fitCamera(composition(s, uGather.value), view, freeArea, s.pairMax);
    lastFit = fit;
    lastView = view;
    camera.position.set(
      fit.cx + fit.dist * Math.cos(pitch) * Math.sin(yaw),
      fit.dist * Math.sin(pitch),
      fit.dist * Math.cos(pitch) * Math.cos(yaw),
    );
    camera.lookAt(fit.cx, 0, 0);
    camera.setViewOffset(width, height, fit.offX, fit.offY, width, height);
    flowUniforms.uNear.value = fit.dist;
    depthU.uFocus.value = fit.dist + LOOK.depth.focus;
    // Scie: dove la scena è ingrandita più del riferimento (cap. 02 a 1440×900) la
    // durata si accorcia più che in proporzione (look.ts), così nel cap. 01 non arrivano tutte al tetto.
    const pxPerUnit = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / fit.dist;
    flowUniforms.uTrailT.value = reduced ? 0 : LOOK.trails.duration * Math.min(1, LOOK.trails.pxPerUnitRef / pxPerUnit) ** LOOK.trails.zoomExp;
    uScatterScale.value = fit.dist / 9;
    camera.updateProjectionMatrix();
  };

  // ── Onda del campo (cariche che si spostano, physics/retarded.ts) ─────────
  // Dove lo stato ha waveC > 0 (passaggi del cap. 03) le posizioni non seguono
  // lo scroll: un cambio di destinazione fa partire uno spostamento a tempo
  // fisso, e le linee si tracciano nel campo di Liénard–Wiechert finché il
  // fronte è nella scena. Le forze sulle cariche (frecce, pannello, grafico)
  // vengono dallo stesso campo, nel punto in cui ciascuna si trova.
  let waveClock = 0;
  let waveActive = false;
  const waveListeners: ((c: number | null) => void)[] = [];
  let waveC = LOOK.wave.ch03.c;
  const trajs: [{ x0: number; moves: Move[] }, { x0: number; moves: Move[] }] = [
    { x0: INITIAL_STATE.x1, moves: [] },
    { x0: INITIAL_STATE.x2, moves: [] },
  ];
  const fieldBuf = new Float64Array(6);
  /** Storie, orologio (s) usati per linee e forze: quelle del cap. 03 o quelle del laboratorio. */
  let waveTrajs: readonly [History, History] = trajs;
  let waveT = 0;
  let labWave: LabWaveInput | null = null;
  /** c′ annunciato alla nota "luce rallentata" (null = nota spenta). */
  let noteC: number | null = null;
  const announce = (c: number | null) => {
    if (c === noteC) return;
    noteC = c;
    for (const cb of waveListeners) cb(c);
  };
  const endOf = (tr: { x0: number; moves: Move[] }) => tr.moves.at(-1)?.to ?? tr.x0;
  const moving = () => trajs.some((tr) => waveClock < (tr.moves.at(-1)?.t1 ?? -Infinity));
  /**
   * Fin dove (m) il fronte si vede ancora: metà diagonale dell'inquadratura sul
   * piano delle cariche, con margine ×1,5 (l'immagine è spostata verso lo spazio
   * libero); al massimo LOOK.wave.reach. Oltre, l'onda è finita.
   */
  const waveReach = () => {
    if (!lastFit) return LOOK.wave.reach;
    const halfH = lastFit.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return Math.min(LOOK.wave.reach, (1.5 * Math.hypot(halfH, halfH * camera.aspect)) / WORLD);
  };
  const updateWave = (s: SceneState) => {
    if (labWave) {
      // Laboratorio: storie, orologio, c′ efficace e forze li tiene lab.ts (lab/wave.ts).
      waveActive = !reduced && labWave.active;
      waveC = labWave.c;
      waveTrajs = labWave.trajs;
      waveT = labWave.t;
      s.f1 = labWave.f[0];
      s.f2 = labWave.f[1];
      // La nota dice il c′ del laboratorio; durante la dissolvenza (troppo veloce) si spegne.
      announce(waveActive && labWave.c < 1.5 * labWave.c0 ? labWave.c0 : null);
      return;
    }
    waveTrajs = trajs;
    waveT = waveClock;
    // Spostamenti a tempo fisso solo se le cariche non stanno cambiando valore
    // (un'onda per un cambio di valore non si può disegnare: violerebbe Gauss).
    const timed =
      !reduced && target.waveC > 0 && s.q2Visible > 0.99 && Math.abs(target.q1 - s.q1) < 0.01 && Math.abs(target.q2 - s.q2) < 0.01;
    if (timed) {
      waveC = target.waveC;
      if (!moving()) {
        const goals = [target.x1, target.x2];
        trajs.forEach((tr, i) => {
          const goal = goals[i]!;
          if (Math.abs(goal - endOf(tr)) < 1e-6) return;
          const from = kinematicsAt(tr, waveClock).x;
          const T = Math.max(LOOK.wave.ch03.duration, minMoveDuration(goal - from, waveC));
          tr.moves.push({ t0: waveClock, t1: waveClock + T, from, to: goal });
        });
      }
      s.x1 = kinematicsAt(trajs[0], waveClock).x;
      s.x2 = kinematicsAt(trajs[1], waveClock).x;
    }
    // Finita l'onda (o fuori dalle sezioni con l'onda) la storia si richiude nella posizione attuale.
    trajs.forEach((tr, i) => {
      if (!timed) trajs[i] = { x0: i ? s.x2 : s.x1, moves: [] };
      else if (tr.moves.length && waveClock >= waveEnd(tr, waveReach(), waveC)) trajs[i] = { x0: kinematicsAt(tr, waveClock).x, moves: [] };
    });
    waveActive = timed && trajs.some((tr) => tr.moves.length > 0);
    announce(waveActive ? waveC : null);
    // Forza su ciascuna carica dal campo dell'altra, con il ritardo (senza onda: Coulomb esatto).
    if (s.q2Visible > 0.02) {
      retardedFieldInto([{ q: fromMicroCoulomb(s.q2), traj: trajs[1] }], s.x1, 0, 0, waveClock, waveC, fieldBuf);
      s.f1 = fromMicroCoulomb(s.q1) * fieldBuf[0]!;
      retardedFieldInto([{ q: fromMicroCoulomb(s.q1), traj: trajs[0] }], s.x2, 0, 0, waveClock, waveC, fieldBuf);
      s.f2 = fromMicroCoulomb(s.q2) * fieldBuf[0]!;
    } else {
      s.f1 = s.f2 = 0;
    }
  };

  let last = performance.now();
  let paused = false;
  let rafId = 0;
  const frame = (now: number) => {
    if (paused) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(frame);
    // Il timestamp di rAF può precedere il performance.now() letto al montaggio:
    // il primo dt può essere negativo (anche di secondi). Va limitato a [0, 50 ms].
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;

    const next = reduced ? target : dampState(shown, target, dt, 6, DAMP_RATES);
    waveClock += dt;
    updateWave(next);
    const changed =
      stateDelta(next, shown) > 1e-6 ||
      Math.abs((next.f1 ?? 0) - (shown.f1 ?? 0)) > 1e-6 * (1 + Math.abs(next.f1 ?? 0)) ||
      Math.abs((next.f2 ?? 0) - (shown.f2 ?? 0)) > 1e-6 * (1 + Math.abs(next.f2 ?? 0));
    shown = next;

    if (reduced) uGather.value = gatherTarget;
    else uTime.value += dt;

    // Frame smorzato come lo stato (τ ≈ 170 ms); con movimento ridotto salta subito.
    let frameMoving = false;
    for (const k of ['left', 'right', 'top', 'bottom'] as const) {
      const d = freeAreaTarget[k] - freeArea[k];
      if (Math.abs(d) < 0.25) freeArea[k] = freeAreaTarget[k];
      else {
        freeArea[k] = reduced ? freeAreaTarget[k] : freeArea[k] + d * (1 - Math.exp(-6 * dt));
        frameMoving = true;
      }
    }
    if (frameMoving) dirty = true;

    // Cursore smorzato (più lento dello stato: la camera "galleggia").
    const allowed = pointerAllowed();
    const k = 1 - Math.exp(-3 * dt);
    const orbit = allowed && !interactive ? pointer.on : 0;
    look.x += (pointer.x * orbit - look.x) * k;
    look.y += (pointer.y * orbit - look.y) * k;
    look.on += ((allowed ? pointer.on * probeTarget : 0) - look.on) * (1 - Math.exp(-6 * dt));
    if (!allowed) look.on = look.x = look.y = 0;
    uProbe.value.set(probeX, probeY);
    uProbeOn.value = look.on;

    if (changed || dirty || !reduced) {
      apply(shown);
      // Particelle solo sui tratti inquadrati: la camera di questo frame (flowWindow.ts).
      camera.updateMatrixWorld();
      rig.updateMatrixWorld();
      flowView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(rig.matrixWorld);
      flow.setView(flowView.elements);
      flow.advance({
        dt: reduced ? 0 : dt,
        time: uTime.value,
        reach: REACH_MIN + REACH_SPAN * shown.reach,
        ping: reduced ? 0 : LOOK.scene.pulse,
        snap: reduced,
        section: shown.section,
      });
      flowPos.needsUpdate = true;
      flowAlpha.needsUpdate = true;
      flowLogE.needsUpdate = true;
      flowVel.needsUpdate = true;
      flowKink.needsUpdate = true;
      post.render();
      arrowLayer.render(renderer, camera, bufferDpr);
      if (frameListeners.length) {
        const labels = arrowLabels(shown);
        for (const cb of frameListeners) cb(labels);
      }
      dirty = false;
    }
    if (changed) for (const cb of listeners) cb(shown);
  };

  if (import.meta.env.DEV) {
    // Solo in sviluppo, per le verifiche automatiche: dove stanno sullo schermo
    // cariche e frecce (px CSS) con lo stato mostrato e l'inquadratura attuale.
    const geometryFor = (s: SceneState, fit: Fit, view: View, gather: number) => {
      const radii = chargeRadii(s);
      const sphereBox = (x: number, r: number) => {
        const pts: [number, number, number][] = [];
        for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const)
          pts.push([x * WORLD + d[0] * r, d[1] * r, d[2] * r]);
        return screenBox(pts, fit, view)!;
      };
      const charges = [sphereBox(s.x1, radii[0])];
      if (s.q2Visible > 0.5) charges.push(sphereBox(s.x2, radii[1]));
      const spans = arrowSpans(s, Math.min(1, arrowVisibility(s, gather)));
      const arrowBoxes = spans.map((a) => screenBox(arrowPoints(a), fit, view)!);
      const pairW = Math.max(...charges.map((c) => c.right)) - Math.min(...charges.map((c) => c.left));
      // Per le verifiche delle frecce: centro della carica, coda, punta e fantasma sullo schermo.
      const arrowScreen = spans.map((a) => ({
        center: toScreen([a.center, 0, 0], fit, view),
        tail: toScreen([a.tail, 0, 0], fit, view),
        tip: toScreen([a.tip, 0, 0], fit, view),
        ghost: a.ghostAlpha > 0.01 ? toScreen([a.ghost, 0, 0], fit, view) : null,
        tipX: a.tip,
        tailX: a.tail,
        centerX: a.center,
        r: a.r,
        head: a.head,
      }));
      return { charges, arrows: arrowBoxes, arrowScreen, frame: freeArea, pairFraction: pairW / view.width, dist: fit.dist, offX: fit.offX };
    };
    Object.assign(window, {
      /** Stato mostrato e inquadratura attuale (cursore compreso). */
      /** Parallax della polvere: spostamento richiesto (px CSS) e applicato (px del buffer). */
      /** Stato mostrato in questo istante. */
      __sceneShown: () => ({ ...shown }),
      __sceneDust: () => ({ css: dustOffsetCss, applied: uDustShift.value }),
      /** Raccolta delle particelle dell'intro nella carica (1 = finita): segnale "intro finita" per le verifiche. */
      __sceneGather: () => uGather.value,
      /** Onda del campo: attiva, orologio (s), c′ (m/s), ultimo ritracciamento (ms, linee), posizioni finali. */
      __sceneWave: () => ({ active: waveActive, clock: waveClock, c: waveC, trace: { ...flow.lastTrace }, ends: trajs.map(endOf), moving: moving() }),
      __sceneGeometry: () => (lastFit && lastView ? geometryFor(shown, lastFit, lastView, uGather.value) : null),
      /**
       * Particelle del campo: accese (come lo shader: fuori dalle sferette) e, di
       * queste, nell'inquadratura vera; ms e slot dell'ultimo ricalcolo delle finestre.
       */
      __sceneFlowStats: () => {
        const e = flowView.elements;
        const c1 = flowUniforms.uShellC1.value;
        const c2 = flowUniforms.uShellC2.value;
        const R = flowUniforms.uShellR.value;
        let active = 0;
        let visible = 0;
        for (let i = 0; i < flow.count; i++) {
          if (flow.alphas[i]! < 0.003) continue;
          const x = flow.positions[i * 3]!;
          const y = flow.positions[i * 3 + 1]!;
          const z = flow.positions[i * 3 + 2]!;
          if (Math.hypot(x - c1.x, y - c1.y, z - c1.z) < R || (flowUniforms.uShell2.value > 0.5 && Math.hypot(x - c2.x, y - c2.y, z - c2.z) < R)) continue;
          active++;
          const w = e[3]! * x + e[7]! * y + e[11]! * z + e[15]!;
          if (w <= 0) continue;
          const nx = (e[0]! * x + e[4]! * y + e[8]! * z + e[12]!) / w;
          const ny = (e[1]! * x + e[5]! * y + e[9]! * z + e[13]!) / w;
          if (Math.abs(nx) <= 1 && Math.abs(ny) <= 1) visible++;
        }
        return { active, visible, windows: flow.windows, lastWindows: { ...flow.lastWindows } };
      },
      /** Finestre accese o spente (spente = particelle su tutta la linea, come prima). */
      __sceneFlowWindows: (on: boolean) => {
        flow.setWindows(on);
        dirty = true;
      },
      /** Uno stato qualsiasi con l'inquadratura che avrebbe a riposo (cursore fermo al centro). */
      __sceneGeometryFor: (s: SceneState) => {
        const view: View = { yaw: s.camYaw, pitch: s.camPitch, fov: camera.fov, width, height };
        return geometryFor(s, fitCamera(composition(s, 1), view, freeArea, s.pairMax), view, 1);
      },
    });
  }

  window.addEventListener('resize', resize);
  // La barra di scorrimento che compare a fine intro cambia la larghezza senza un evento resize.
  new ResizeObserver(resize).observe(canvas);
  resize();
  apply(shown);
  rafId = requestAnimationFrame(frame);

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();

  return {
    setTarget(s, snap = false) {
      target = { ...s };
      if (snap) {
        // Cariche e posizioni subito; la camera continua a muoversi morbida.
        shown = { ...shown, q1: s.q1, q2: s.q2, x1: s.x1, x2: s.x2, q2Visible: s.q2Visible };
        dirty = true;
        for (const cb of listeners) cb(shown);
      }
    },
    setInteractive(on) {
      interactive = on;
    },
    setDustOffset(px) {
      dustOffsetCss = px;
      const v = reduced ? 0 : px * bufferDpr;
      if (v !== uDustShift.value) {
        uDustShift.value = v;
        dirty = true;
      }
    },
    setProbe(x, y, on) {
      probeX = x * bufferDpr;
      probeY = (height - y) * bufferDpr;
      probeTarget = on ? 1 : 0;
    },
    probeAt(x, y) {
      return lastFit && lastView ? probeMeasure(shown, lastFit, lastView, x, y) : null;
    },
    setTextArea(r) {
      textAreaCss = { ...r };
      updateTextRect();
      dirty = true;
    },
    setPaused(p) {
      if (p === paused) return;
      paused = p;
      if (!p && !rafId) {
        last = performance.now();
        rafId = requestAnimationFrame(frame);
      }
    },
    setFrame(r) {
      freeAreaTarget = { ...r };
      // La prima misura vale subito (niente animazione all'avvio).
      if (!frameSet) freeArea = { ...r };
      frameSet = true;
      dirty = true;
    },
    axisFromScreen(clientX, clientY) {
      ndc.set((clientX / width) * 2 - 1, -(clientY / height) * 2 + 1);
      camera.updateMatrixWorld();
      raycaster.setFromCamera(ndc, camera);
      const { origin: o, direction: d } = raycaster.ray;
      // Punto dell'asse x (in coordinate del gruppo) più vicino al raggio.
      const w = tmp.copy(o).sub(rig.position);
      const denom = 1 - d.x * d.x;
      if (denom < 1e-4) return null;
      const sx = (w.x - d.x * d.dot(w)) / denom;
      return sx / WORLD;
    },
    screenOf(which) {
      const x = which === 1 ? shown.x1 : shown.x2;
      const r = chargeRadii(shown)[which - 1]!;
      camera.updateMatrixWorld();
      const p = tmp.set(x * WORLD, 0, 0).add(rig.position).project(camera);
      const sx = ((p.x + 1) / 2) * width;
      const sy = ((1 - p.y) / 2) * height;
      // Raggio: proietta un punto spostato del raggio del guscio lungo l'alto della camera.
      tmp2.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(r);
      const e = tmp2.add(tmp.set(x * WORLD, 0, 0).add(rig.position)).project(camera);
      return { x: sx, y: sy, radius: Math.hypot(((e.x + 1) / 2) * width - sx, ((1 - e.y) / 2) * height - sy) };
    },
    current: () => shown,
    setGather(v) {
      gatherTarget = v;
      uGather.value = v;
      dirty = true;
    },
    setReduced(r) {
      reduced = r;
      uDustShift.value = r ? 0 : dustOffsetCss * bufferDpr;
      dirty = true;
    },
    onFrame(cb) {
      frameListeners.push(cb);
    },
    onWave(cb) {
      waveListeners.push(cb);
      cb(noteC);
    },
    setLabWave(w) {
      // Uscendo dal laboratorio la storia del cap. 03 riparte dalle posizioni attuali.
      if (!w && labWave) trajs.forEach((_, i) => (trajs[i] = { x0: i ? shown.x2 : shown.x1, moves: [] }));
      labWave = w;
      dirty = true;
    },
    waveReach: () => waveReach(),
    onChange(cb) {
      listeners.push(cb);
      cb(shown);
    },
  };
}
