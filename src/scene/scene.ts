import * as THREE from 'three';
import { fromMicroCoulomb, vec, type Charge } from '../physics';
import { COLORS } from '../theme';
import { FieldFlow, WORLD } from './fieldFlow';
import { INITIAL_STATE, dampState, stateDelta, type SceneState } from './state';
import { pointFragment, pointVertex, shellVertex } from './shaders';
import { mountFallback2D } from './fallback2d';

export interface SceneHandle {
  /** Stato verso cui la scena si muove (dallo scroll o dall'interfaccia). */
  setTarget(s: SceneState): void;
  /** Stato mostrato in questo istante (quello da cui si calcolano le letture). */
  current(): SceneState;
  /** Raccolta delle particelle dell'intro nella carica (0 = sparse, 1 = carica). */
  setGather(v: number): void;
  /** Movimento ridotto: niente flusso né respiro, stato applicato subito. */
  setReduced(reduced: boolean): void;
  /** Chiamata a ogni frame in cui lo stato mostrato è cambiato. */
  onChange(cb: (s: SceneState) => void): void;
}

const MOBILE = 760;
const SHELL_POINTS = { desktop: 2600, mobile: 1300 };
const FLOW = {
  desktop: { perLine: 44, maxLines: 380, copies: 8 },
  mobile: { perLine: 26, maxLines: 220, copies: 6 },
};

const neutral = new THREE.Color(COLORS.neutral);
const warm = new THREE.Color(COLORS.positive);
const cold = new THREE.Color(COLORS.negative);

/** Colore della carica: caldo/freddo per segno, sfuma nel grigio vicino a zero. */
function chargeColor(out: THREE.Color, uC: number): THREE.Color {
  const t = Math.min(1, Math.abs(uC) / 0.4);
  return out.copy(neutral).lerp(uC >= 0 ? warm : cold, t);
}

/** Raggio del guscio in unità di scena: cresce come la radice cubica di |q|. */
const shellRadius = (uC: number): number => 0.16 + 0.15 * Math.cbrt(Math.abs(uC));

export function mountScene(canvas: HTMLCanvasElement): SceneHandle {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return mountFallback2D(canvas);
  }
  renderer.setClearColor(0x000000, 0);

  const mobile = window.innerWidth < MOBILE;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);

  const uScale = { value: 1 };
  const uMinSize = { value: 1 };
  const uTime = { value: 0 };
  const uGather = { value: 0 };
  const uDim = { value: 1 };

  // ── Gusci delle due cariche ──────────────────────────────────────────────
  const makeShell = (n: number) => {
    const dir = new Float32Array(n * 3);
    const rad = new Float32Array(n);
    const scatter = new Float32Array(n * 3);
    const rand = new Float32Array(n);
    const size = new Float32Array(n);
    const alpha = new Float32Array(n);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      // 86% sulla superficie (spirale di Fibonacci), il resto nel nucleo.
      const surface = i < n * 0.86;
      let x: number, y: number, z: number;
      if (surface) {
        y = 1 - (2 * (i + 0.5)) / (n * 0.86);
        const r = Math.sqrt(1 - y * y);
        x = Math.cos(golden * i) * r;
        z = Math.sin(golden * i) * r;
      } else {
        const t = Math.acos(2 * Math.random() - 1);
        const p = Math.random() * Math.PI * 2;
        x = Math.sin(t) * Math.cos(p);
        y = Math.cos(t);
        z = Math.sin(t) * Math.sin(p);
      }
      dir.set([x, y, z], i * 3);
      rad[i] = surface ? 1 + (Math.random() - 0.5) * 0.1 : Math.random() ** 2 * 0.8;
      scatter.set([(Math.random() - 0.5) * 16, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10 - 2], i * 3);
      rand[i] = Math.random();
      size[i] = surface ? 0.018 + Math.random() * 0.018 : 0.03 + Math.random() * 0.02;
      alpha[i] = surface ? 0.16 + Math.random() * 0.34 : 0.1 + Math.random() * 0.15;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    geo.setAttribute('aRad', new THREE.BufferAttribute(rad, 1));
    geo.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
    const mat = new THREE.ShaderMaterial({
      vertexShader: shellVertex,
      fragmentShader: pointFragment,
      uniforms: {
        uScale, uMinSize, uTime, uGather, uDim,
        uCenter: { value: new THREE.Vector3() },
        uRadius: { value: 0.3 },
        uColor: { value: new THREE.Color() },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    return mat.uniforms;
  };
  const nShell = mobile ? SHELL_POINTS.mobile : SHELL_POINTS.desktop;
  const shell1 = makeShell(nShell);
  const shell2 = makeShell(nShell);

  // ── Particelle sulle linee di campo ─────────────────────────────────────
  const flow = new FieldFlow(mobile ? FLOW.mobile : FLOW.desktop);
  const flowGeo = new THREE.BufferGeometry();
  const flowPos = new THREE.BufferAttribute(flow.positions, 3).setUsage(THREE.DynamicDrawUsage);
  const flowAlpha = new THREE.BufferAttribute(flow.alphas, 1).setUsage(THREE.DynamicDrawUsage);
  flowGeo.setAttribute('position', flowPos);
  flowGeo.setAttribute('aAlpha', flowAlpha);
  flowGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(flow.alphas.length).fill(0.04), 1));
  flowGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  const flowUniforms = {
    uScale, uMinSize, uDim,
    uColor: { value: new THREE.Color(COLORS.particle) },
    uOpacity: { value: 0 },
  };
  scene.add(
    new THREE.Points(
      flowGeo,
      new THREE.ShaderMaterial({
        vertexShader: pointVertex,
        fragmentShader: pointFragment,
        uniforms: flowUniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );

  // ── Polvere: punti lontani e fermi che danno profondità ─────────────────
  {
    const n = mobile ? 160 : 320;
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
          uniforms: { uScale, uMinSize, uDim, uColor: { value: new THREE.Color(COLORS.particle) }, uOpacity: { value: 1 } },
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
  }

  // ── Dimensioni e camera ─────────────────────────────────────────────────
  let width = 0;
  let height = 0;
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Sul telefono la barra degli indirizzi cambia l'altezza di continuo:
    // ridimensioniamo solo se cambia la larghezza o se l'altezza cresce molto.
    if (w === width && Math.abs(h - height) < 120) return;
    width = w;
    height = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Le cariche non stanno al centro: a destra su desktop, in alto su mobile,
    // così non finiscono sotto la colonna di testo.
    if (w >= 900) camera.setViewOffset(w, h, -0.12 * w, 0, w, h);
    else if (w >= MOBILE) camera.setViewOffset(w, h, -0.06 * w, 0, w, h);
    else camera.setViewOffset(w, h, 0, 0.16 * h, w, h);
    camera.updateProjectionMatrix();
    uScale.value = (h * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    uMinSize.value = 1.2 * dpr;
    dirty = true;
  };

  // ── Stato e loop ────────────────────────────────────────────────────────
  let target: SceneState = { ...INITIAL_STATE };
  let shown: SceneState = { ...INITIAL_STATE };
  let built: SceneState | null = null;
  let reduced = false;
  let dirty = true;
  let gatherTarget = 0;
  const listeners: ((s: SceneState) => void)[] = [];

  const charges = (s: SceneState): Charge[] => {
    const list: Charge[] = [{ q: fromMicroCoulomb(s.q1), pos: vec(s.x1, 0) }];
    if (s.q2Visible > 0.02) list.push({ q: fromMicroCoulomb(s.q2 * s.q2Visible), pos: vec(s.x2, 0) });
    return list;
  };

  const needsRebuild = (s: SceneState): boolean =>
    !built ||
    Math.abs(s.q1 - built.q1) > 0.01 ||
    Math.abs(s.q2 * s.q2Visible - built.q2 * built.q2Visible) > 0.01 ||
    Math.abs(s.x1 - built.x1) > 0.0005 ||
    Math.abs(s.x2 - built.x2) > 0.0005;

  const apply = (s: SceneState) => {
    if (needsRebuild(s)) {
      flow.rebuild(charges(s));
      built = { ...s };
      flowGeo.setDrawRange(0, flow.count);
    }
    shell1.uCenter!.value.set(s.x1 * WORLD, 0, 0);
    shell1.uRadius!.value = shellRadius(s.q1);
    chargeColor(shell1.uColor!.value, s.q1);
    shell1.uOpacity!.value = 0.35 + 0.65 * Math.min(1, Math.abs(s.q1) / 0.4);
    shell2.uCenter!.value.set(s.x2 * WORLD, 0, 0);
    shell2.uRadius!.value = shellRadius(s.q2);
    chargeColor(shell2.uColor!.value, s.q2);
    shell2.uOpacity!.value = s.q2Visible * (0.35 + 0.65 * Math.min(1, Math.abs(s.q2) / 0.4));
    const qMax = Math.max(Math.abs(s.q1), Math.abs(s.q2 * s.q2Visible));
    flowUniforms.uOpacity.value = Math.min(1, qMax / 0.3) * Math.max(0, (uGather.value - 0.5) * 2);
    uDim.value = 1 - s.dim;

    // Camera in coordinate sferiche attorno al centro delle cariche presenti.
    const cx = (s.x1 + ((s.x2 - s.x1) / 2) * s.q2Visible) * WORLD;
    const yaw = THREE.MathUtils.degToRad(s.camYaw);
    const pitch = THREE.MathUtils.degToRad(s.camPitch);
    const dist = s.camDist * (width < MOBILE ? 1.35 : 1);
    camera.position.set(cx + dist * Math.cos(pitch) * Math.sin(yaw), dist * Math.sin(pitch), dist * Math.cos(pitch) * Math.cos(yaw));
    camera.lookAt(cx, 0, 0);
  };

  let last = performance.now();
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    const next = reduced ? target : dampState(shown, target, dt);
    const changed = stateDelta(next, shown) > 1e-6;
    shown = next;

    if (reduced) {
      uGather.value = gatherTarget;
    } else {
      uTime.value += dt;
      flow.advance(dt);
      flowPos.needsUpdate = true;
      flowAlpha.needsUpdate = true;
    }

    if (changed || dirty || !reduced) {
      apply(shown);
      if (reduced) {
        flowPos.needsUpdate = true;
        flowAlpha.needsUpdate = true;
      }
      renderer.render(scene, camera);
      dirty = false;
    }
    if (changed) for (const cb of listeners) cb(shown);
  };

  window.addEventListener('resize', resize);
  resize();
  apply(shown);
  requestAnimationFrame(frame);

  return {
    setTarget(s) {
      target = { ...s };
    },
    current: () => shown,
    setGather(v) {
      gatherTarget = v;
      uGather.value = v;
      dirty = true;
    },
    setReduced(r) {
      reduced = r;
      dirty = true;
    },
    onChange(cb) {
      listeners.push(cb);
      cb(shown);
    },
  };
}
