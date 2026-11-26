import * as THREE from 'three';
import { COLORS } from '../theme';

/**
 * Frecce delle forze come strato a parte, SOPRA la scena finita: si disegnano
 * dopo bloom, tone mapping ACES e conversione sRGB (post.ts), con blending
 * normale (non additivo). Così il colore sullo schermo è esattamente quello di
 * theme.ts anche dove passano sopra il fascio luminoso del campo.
 *
 * Ogni freccia è un solo quadrilatero sullo schermo: il fragment shader misura
 * la distanza (px del buffer) dall'unione di asta e due tratti della punta, e
 * colora il tratto (larghezza fissa in px) con un bordo facoltativo del colore
 * di fondo (non un'ombra: un contorno pieno che stacca la freccia dal campo).
 * Bordi antialiasati (1 px), anche con il canvas senza MSAA.
 *
 * Sferetta opaca: lo strato non ha profondità. Se la coda sta sulla metà della
 * sferetta lontana dalla camera, la parte di freccia che cade dentro il disco
 * della sferetta sullo schermo è dietro la sfera e non si disegna.
 *
 * Altra sferetta: la parte di freccia che sta dietro di essa rispetto alla
 * camera non si disegna, con lo stesso test raggio–sfera dei punti delle
 * sferette (shellVertex). Ogni frammento prende il punto 3D corrispondente
 * lungo l'asta (la punta per i due tratti della punta) e controlla se il
 * segmento da lì alla camera passa dentro l'altra sferetta.
 */
export interface ArrowShape {
  /** Coda, punta e le due estremità della punta, in unità di scena (spazio del mondo). */
  tail: THREE.Vector3;
  tip: THREE.Vector3;
  wing1: THREE.Vector3;
  wing2: THREE.Vector3;
  /** Centro e raggio della sferetta da cui parte la freccia (spazio del mondo). */
  center: THREE.Vector3;
  radius: number;
  /** Centro e raggio della sfera opaca dell'altra carica (spazio del mondo); raggio 0 = non c'è. */
  other: THREE.Vector3;
  otherRadius: number;
}

export interface ArrowLayer {
  /** Freccia `i`: forma nel mondo, colore (THREE.Color, lineare come gli altri), opacità; null = nascosta. */
  set(i: number, shape: ArrowShape | null, color?: THREE.Color, opacity?: number): void;
  /** Larghezza del tratto e del bordo (px CSS). */
  setStyle(widthPx: number, borderPx: number): void;
  /** Disegna lo strato sullo schermo, sopra quello che c'è (chiamare dopo il post-processing). */
  render(renderer: THREE.WebGLRenderer, camera: THREE.Camera, dpr: number): void;
  dispose(): void;
}

const vertex = /* glsl */ `
  uniform vec4 uBox; // xMin, yMin, xMax, yMax in NDC
  void main() {
    vec2 t = position.xy * 0.5 + 0.5;
    gl_Position = vec4(mix(uBox.xy, uBox.zw, t), 0.0, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform vec2 uTail;
  uniform vec2 uTip;
  uniform vec2 uWing1;
  uniform vec2 uWing2;
  uniform float uHalf;    // mezza larghezza del tratto (px del buffer)
  uniform float uBorder;  // bordo del colore di fondo (px del buffer)
  uniform vec3 uColor;    // sRGB
  uniform vec3 uBg;       // sRGB
  uniform float uOpacity;
  uniform vec4 uOcc;      // disco della sferetta (centro, raggio in px del buffer), 4° = 1 se la coda è dietro
  uniform vec3 uTailV;    // coda e punta nello spazio della camera
  uniform vec3 uTipV;
  uniform vec4 uOther;    // altra sferetta nello spazio della camera: centro, raggio (0 = non c'è)
  float seg(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    return length(pa - ba * h);
  }
  float along(vec2 p, vec2 a, vec2 b) {
    vec2 ba = b - a;
    return clamp(dot(p - a, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  }
  void main() {
    vec2 p = gl_FragCoord.xy;
    float dShaft = seg(p, uTail, uTip);
    float d = min(dShaft, min(seg(p, uTip, uWing1), seg(p, uTip, uWing2)));
    float inner = 1.0 - smoothstep(uHalf - 0.5, uHalf + 0.5, d);
    float outer = 1.0 - smoothstep(uHalf + uBorder - 0.5, uHalf + uBorder + 0.5, d);
    outer = max(outer, inner);
    // Dietro la sferetta opaca: niente dentro il suo disco (bordo antialiasato).
    outer *= 1.0 - uOcc.w * (1.0 - smoothstep(uOcc.z - 0.5, uOcc.z + 0.5, distance(p, uOcc.xy)));
    // Dietro l'altra sferetta: il segmento dal punto della freccia alla camera passa dentro di essa?
    if (uOther.w > 0.0) {
      vec3 q = mix(uTailV, uTipV, dShaft <= d + 1e-3 ? along(p, uTail, uTip) : 1.0);
      float t = clamp(dot(uOther.xyz - q, -q) / max(1e-6, dot(q, q)), 0.0, 1.0);
      float miss = length(q * (1.0 - t) - uOther.xyz);
      outer *= t > 0.0 ? smoothstep(uOther.w * 0.97, uOther.w * 1.03, miss) : 1.0;
    }
    inner = min(inner, outer);
    if (outer < 0.002) discard;
    gl_FragColor = vec4(mix(uBg, uColor, inner / outer), outer * uOpacity);
  }
`;

/** Esadecimale → componenti sRGB 0–1 così come sono (niente conversione in lineare). */
const srgbOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

export function createArrowLayer(count = 2): ArrowLayer {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geo = new THREE.PlaneGeometry(2, 2);
  const style = { width: 3, border: 0 };
  const items = Array.from({ length: count }, () => {
    const uniforms = {
      uBox: { value: new THREE.Vector4() },
      uTail: { value: new THREE.Vector2() },
      uTip: { value: new THREE.Vector2() },
      uWing1: { value: new THREE.Vector2() },
      uWing2: { value: new THREE.Vector2() },
      uHalf: { value: 1.5 },
      uBorder: { value: 0 },
      uColor: { value: new THREE.Vector3(1, 1, 1) },
      uBg: { value: srgbOf(COLORS.bg) },
      uOpacity: { value: 0 },
      uOcc: { value: new THREE.Vector4() },
      uTailV: { value: new THREE.Vector3() },
      uTipV: { value: new THREE.Vector3() },
      uOther: { value: new THREE.Vector4() },
    };
    const mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    );
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, uniforms, shape: null as ArrowShape | null };
  });
  const v = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const right = new THREE.Vector3();
  const size = new THREE.Vector2();
  const srgb = new THREE.Color();

  return {
    set(i, shape, color, opacity = 1) {
      const it = items[i];
      if (!it) return;
      it.shape = shape;
      it.uniforms.uOpacity.value = shape ? opacity : 0;
      if (color) {
        color.getRGB(srgb, THREE.SRGBColorSpace);
        it.uniforms.uColor.value.set(srgb.r, srgb.g, srgb.b);
      }
    },
    setStyle(widthPx, borderPx) {
      style.width = widthPx;
      style.border = borderPx;
    },
    render(renderer, cam, dpr) {
      renderer.getDrawingBufferSize(size);
      cam.updateMatrixWorld();
      let any = false;
      for (const it of items) {
        const u = it.uniforms;
        it.mesh.visible = !!it.shape && u.uOpacity.value > 0.002;
        if (!it.mesh.visible || !it.shape) continue;
        any = true;
        const half = (style.width / 2) * dpr;
        const border = style.border * dpr;
        u.uHalf.value = half;
        u.uBorder.value = border;
        // Punti sullo schermo (px del buffer, origine in basso a sinistra come gl_FragCoord).
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        const pts = [it.shape.tail, it.shape.tip, it.shape.wing1, it.shape.wing2] as const;
        const outs = [u.uTail.value, u.uTip.value, u.uWing1.value, u.uWing2.value] as const;
        pts.forEach((p, k) => {
          v.copy(p).project(cam);
          const x = (v.x * 0.5 + 0.5) * size.x;
          const y = (v.y * 0.5 + 0.5) * size.y;
          outs[k]!.set(x, y);
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        });
        // Riquadro della freccia con il margine del tratto, del bordo e dell'antialiasing.
        // Disco della sferetta sullo schermo e coda dietro di essa (rispetto alla camera).
        const sh = it.shape;
        cam.getWorldPosition(camPos);
        const behind = v.copy(sh.tail).sub(sh.center).dot(right.copy(camPos).sub(sh.center)) < 0;
        v.copy(sh.center).project(cam);
        const cx = (v.x * 0.5 + 0.5) * size.x;
        const cy = (v.y * 0.5 + 0.5) * size.y;
        right.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(sh.radius).add(sh.center).project(cam);
        const rpx = Math.hypot((right.x * 0.5 + 0.5) * size.x - cx, (right.y * 0.5 + 0.5) * size.y - cy);
        u.uOcc.value.set(cx, cy, rpx, behind ? 1 : 0);
        // Altra sferetta: coda, punta e centro nello spazio della camera.
        u.uTailV.value.copy(sh.tail).applyMatrix4(cam.matrixWorldInverse);
        u.uTipV.value.copy(sh.tip).applyMatrix4(cam.matrixWorldInverse);
        v.copy(sh.other).applyMatrix4(cam.matrixWorldInverse);
        u.uOther.value.set(v.x, v.y, v.z, sh.otherRadius);
        const m = half + border + 2;
        u.uBox.value.set(((minX - m) / size.x) * 2 - 1, ((minY - m) / size.y) * 2 - 1, ((maxX + m) / size.x) * 2 - 1, ((maxY + m) / size.y) * 2 - 1);
      }
      if (!any) return;
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      renderer.autoClear = autoClear;
    },
    dispose() {
      geo.dispose();
      for (const it of items) (it.mesh.material as THREE.Material).dispose();
    },
  };
}

/**
 * Forma di una freccia sull'asse x: da `tail` a `tip` (unità di scena), punta a
 * V lunga headLen con semiapertura headAngle, nel piano che contiene l'asse ed
 * è rivolto alla camera (direzione (0, sy, sz)), spostata di `offset`.
 */
export function arrowShape(
  out: ArrowShape,
  tail: number,
  tip: number,
  headLen: number,
  headAngle: number,
  sy: number,
  sz: number,
  offset: THREE.Vector3,
  center: number,
  radius: number,
): ArrowShape {
  const dir = Math.sign(tip - center) || 1;
  const back = tip - dir * headLen * Math.cos(headAngle);
  const w = headLen * Math.sin(headAngle);
  out.tail.set(tail, 0, 0).add(offset);
  out.tip.set(tip, 0, 0).add(offset);
  out.wing1.set(back, w * sy, w * sz).add(offset);
  out.wing2.set(back, -w * sy, -w * sz).add(offset);
  out.center.set(center, 0, 0).add(offset);
  out.radius = radius;
  return out;
}

export const newArrowShape = (): ArrowShape => ({
  tail: new THREE.Vector3(),
  tip: new THREE.Vector3(),
  wing1: new THREE.Vector3(),
  wing2: new THREE.Vector3(),
  center: new THREE.Vector3(),
  radius: 0,
  other: new THREE.Vector3(),
  otherRadius: 0,
});
