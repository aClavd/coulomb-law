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
  uniform float uNear;
`;
const probeChunk = /* glsl */ `
  vec2 screen = (gl_Position.xy / gl_Position.w * 0.5 + 0.5) * uViewport;
  vec2 toProbe = uProbe - screen;
  float pd = length(toProbe) / uProbeRadius;
  float probe = uProbeOn * exp(-pd * pd);
  gl_Position.xy += toProbe * (uPull * probe) / uViewport * 2.0 * gl_Position.w;
`;

/**
 * Dietro il testo le particelle si attenuano (30% di luce, 80% di dimensione),
 * con un bordo sfumato: il testo resta leggibile. uTextRect = (sinistra,
 * destra, basso, alto) in pixel del buffer, con l'origine in basso a sinistra.
 */
const textDimUniforms = /* glsl */ `
  uniform vec2 uViewport;
  uniform vec4 uTextRect;
  uniform float uTextFade;
  uniform float uShiftY;   // parallax della polvere (px del buffer, positivo = in basso); 0 per gli altri
`;
const textDimChunk = /* glsl */ `
  vec2 sp = (gl_Position.xy / gl_Position.w * 0.5 + 0.5) * uViewport;
  float inText =
    (smoothstep(uTextRect.x - uTextFade, uTextRect.x + uTextFade, sp.x) - smoothstep(uTextRect.y - uTextFade, uTextRect.y + uTextFade, sp.x)) *
    (smoothstep(uTextRect.z - uTextFade, uTextRect.z + uTextFade, sp.y) - smoothstep(uTextRect.w - uTextFade, uTextRect.w + uTextFade, sp.y));
  float textDim = 1.0 - 0.7 * clamp(inText, 0.0, 1.0);
`;

export const pointVertex = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  uniform float uMinSize;
  ${textDimUniforms}
  varying float vAlpha;
  void main() {
    // Particelle spente: fuori dallo schermo, nessun pixel da disegnare.
    if (aAlpha < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_Position.y -= uShiftY / uViewport.y * 2.0 * gl_Position.w;
    ${textDimChunk}
    vAlpha = aAlpha * textDim;
    ${sizeChunk}
    gl_PointSize *= mix(0.8, 1.0, textDim);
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
  uniform vec4 uTextRect;
  uniform float uTextFade;
  varying float vAlpha;
  void main() {
    if (aAlpha < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    ${textDimChunk}
    ${probeChunk}
    vAlpha = aAlpha * (1.0 + 3.0 * probe) * textDim;
    // Con la camera vicina (carica sola grande) le particelle che passano
    // accanto all'obiettivo diventerebbero macchie: sfumano quando sono molto
    // più vicine della carica inquadrata (uNear = distanza della camera dalla
    // mira) e la loro dimensione sullo schermo ha un tetto.
    vAlpha *= smoothstep(0.3 * uNear, 0.75 * uNear, -mv.z);
    float px = aSize * (1.0 + 0.8 * probe) * uScale / max(0.001, -mv.z);
    gl_PointSize = clamp(px, uMinSize, uMaxSize) * mix(0.8, 1.0, textDim);
    vAlpha *= clamp(px / uMinSize, 0.15, 1.0);
  }
`;

/**
 * Sferetta conduttrice: tutti i punti stanno sulla superficie (niente nucleo,
 * niente "respiro"). Una piccola parte (uMetalFrac) disegna sempre il metallo
 * in grigio tenue; gli altri sono la carica: si accendono nel colore del segno
 * quando la densità locale supera la loro soglia casuale (aPick). La densità
 * è uDensity·|q|·(1 + a·cos θ): il numero di punti accesi, e quindi la luce,
 * è proporzionale a |q|, e l'induzione la sposta verso l'altra carica
 * (a > 0) o lontano da essa (a < 0). θ: angolo con la direzione dell'altra
 * carica (uOtherDir = ±1 sull'asse x, 0 se non c'è). Ogni punto si accende in
 * dissolvenza, così cambiando q niente scatta.
 */
export const shellVertex = /* glsl */ `
  attribute vec3 aDir;
  attribute vec3 aScatter;
  attribute float aRand;
  attribute float aPick;
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  uniform float uMinSize;
  uniform float uTime;
  uniform float uGather;
  uniform vec3 uCenter;
  uniform float uRadius;
  uniform float uCharge;
  uniform float uInduction;
  uniform float uOtherDir;
  uniform float uScatterScale;
  uniform float uDensity;
  uniform float uMetalFrac;
  uniform vec3 uColorPos;
  uniform vec3 uColorNeg;
  uniform vec3 uColorMetal;
  ${probeUniforms}
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec3 shell = uCenter + aDir * uRadius;
    // Intro: ogni punto parte da una posizione sparsa e converge con un ritardo suo.
    vec3 drift = 0.35 * vec3(sin(uTime * 0.21 + aRand * 6.28), cos(uTime * 0.17 + aRand * 9.1), sin(uTime * 0.13 + aRand * 3.7));
    float delay = aRand * 0.45;
    float g = smoothstep(delay, delay + 0.55, uGather);
    // La nuvola dell'intro è disegnata per una camera a 9 unità: si scala con la
    // distanza vera, così resta attorno alla carica e dentro lo schermo.
    vec3 p = mix(uCenter + (aScatter + drift) * uScatterScale, shell, g);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    // La carica reagisce al cursore: i punti si accendono, con un tremolio proprio.
    ${probeChunk}
    vec2 jitter = vec2(sin(uTime * 7.0 + aRand * 40.0), cos(uTime * 6.0 + aRand * 31.0)) * 4.0 * probe * g;
    gl_Position.xy += jitter / uViewport * 2.0 * gl_Position.w;

    bool metal = aPick < uMetalFrac;
    float pick = (aPick - uMetalFrac) / (1.0 - uMetalFrac);
    float cosT = aDir.x * uOtherDir;
    float local = uDensity * abs(uCharge) * (1.0 + uInduction * cosT);
    float lit = smoothstep(pick - 0.02, pick + 0.02, local);
    float shellAlpha = metal ? 0.18 : lit;
    vec3 shellColor = metal ? uColorMetal : (uCharge >= 0.0 ? uColorPos : uColorNeg);
    vColor = mix(uColorMetal, shellColor, g);
    // Prima della raccolta (intro) la nuvola è a piena luminosità: si vede dietro le frasi.
    vAlpha = aAlpha * mix(1.0, shellAlpha, g) * (1.0 + 1.6 * probe * g);
    ${sizeChunk}
    // Nell'intro i punti sparsi sono più grandi (×2): la nuvola si vede anche con la camera lontana (mobile).
    gl_PointSize = min(gl_PointSize * mix(2.0, 1.0, g), uMaxSize);
  }
`;

/** Come pointFragment, ma con il colore per punto (vColor) della sferetta. */
export const shellFragment = /* glsl */ `
  uniform float uOpacity;
  uniform float uDim;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = exp(-d * d * 4.5) * vAlpha * uOpacity * uDim;
    gl_FragColor = vec4(vColor, a);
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
