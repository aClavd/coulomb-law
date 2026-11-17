/**
 * Shader dei punti luminosi. Ogni punto è un disco morbido (gaussiana) con
 * blending additivo: dove le particelle si addensano la luce si somma.
 * La dimensione è in unità di scena e diventa pixel con la prospettiva.
 */
const sizeChunk = /* glsl */ `
  float px = aSize * uScale / max(0.001, -mv.z);
  gl_PointSize = max(px, uMinSize);
  // Sotto la dimensione minima il punto non si rimpicciolisce: si attenua.
  vAlpha *= clamp(px / uMinSize, 0.15, 1.0);
`;

/**
 * "Sonda" del cursore (dopo aver calcolato gl_Position): i punti vicini al
 * cursore, misurati sullo schermo in pixel, si illuminano e vengono attirati
 * verso di esso di una frazione uPull della distanza. Solo effetto visivo.
 */
const probeUniforms = /* glsl */ `
  uniform vec2 uProbe;      // cursore in pixel del buffer (origine in basso a sinistra)
  uniform vec2 uViewport;   // dimensioni del buffer in pixel
  uniform float uProbeOn;   // 0 = spenta, 1 = accesa
  uniform float uProbeRadius;
  uniform float uPull;
  uniform float uMaxSize;
`;
const probeChunk = /* glsl */ `
  vec2 screen = (gl_Position.xy / gl_Position.w * 0.5 + 0.5) * uViewport;
  vec2 toProbe = uProbe - screen;
  float pd = length(toProbe) / uProbeRadius;
  float probe = uProbeOn * exp(-pd * pd);
  gl_Position.xy += toProbe * (uPull * probe) / uViewport * 2.0 * gl_Position.w;
`;

export const pointVertex = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  uniform float uMinSize;
  varying float vAlpha;
  void main() {
    // Particelle spente: fuori dallo schermo, nessun pixel da disegnare.
    if (aAlpha < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vAlpha = aAlpha;
    ${sizeChunk}
  }
`;

/**
 * Particelle del campo: come pointVertex, più la "sonda" del cursore.
 * Vicino al cursore (distanza sullo schermo, in pixel) i punti si illuminano
 * e crescono un po', come se lo strumento leggesse il campo in quel punto.
 */
export const flowVertex = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  uniform float uMinSize;
  ${probeUniforms}
  varying float vAlpha;
  void main() {
    if (aAlpha < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    ${probeChunk}
    vAlpha = aAlpha * (1.0 + 3.0 * probe);
    // Con la camera vicina (carica sola grande) le particelle che passano
    // accanto all'obiettivo diventerebbero macchie: sfumano sotto ~2 unità di
    // profondità e la loro dimensione sullo schermo ha un tetto.
    vAlpha *= smoothstep(0.7, 2.2, -mv.z);
    float px = aSize * (1.0 + 0.8 * probe) * uScale / max(0.001, -mv.z);
    gl_PointSize = clamp(px, uMinSize, uMaxSize);
    vAlpha *= clamp(px / uMinSize, 0.15, 1.0);
  }
`;

export const shellVertex = /* glsl */ `
  attribute vec3 aDir;
  attribute float aRad;
  attribute vec3 aScatter;
  attribute float aRand;
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  uniform float uMinSize;
  uniform float uTime;
  uniform float uGather;
  uniform vec3 uCenter;
  uniform float uRadius;
  ${probeUniforms}
  varying float vAlpha;
  void main() {
    // "Respiro": il raggio oscilla del ±3% con un periodo di 6 s, sfasato per direzione.
    float breath = 1.0 + 0.03 * sin(uTime * 1.0472 + dot(aDir, vec3(1.7, 2.3, 0.9)) * 3.0);
    vec3 shell = uCenter + aDir * aRad * uRadius * breath;
    // Intro: ogni punto parte da una posizione sparsa e converge con un ritardo suo.
    vec3 drift = 0.35 * vec3(sin(uTime * 0.21 + aRand * 6.28), cos(uTime * 0.17 + aRand * 9.1), sin(uTime * 0.13 + aRand * 3.7));
    float delay = aRand * 0.45;
    float g = smoothstep(delay, delay + 0.55, uGather);
    vec3 p = mix(aScatter + drift, shell, g);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    // La carica reagisce al cursore: i punti del guscio ne sono attirati,
    // con un tremolio proprio, e si accendono.
    ${probeChunk}
    vec2 jitter = vec2(sin(uTime * 7.0 + aRand * 40.0), cos(uTime * 6.0 + aRand * 31.0)) * 4.0 * probe * g;
    gl_Position.xy += jitter / uViewport * 2.0 * gl_Position.w;
    vAlpha = aAlpha * mix(0.55, 1.0, g) * (1.0 + 1.6 * probe * g);
    ${sizeChunk}
  }
`;

export const pointFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uDim;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = exp(-d * d * 4.5) * vAlpha * uOpacity * uDim;
    gl_FragColor = vec4(uColor, a);
  }
`;
