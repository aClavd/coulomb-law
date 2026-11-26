/**
 * SOLO PER /lookdev.html. Shader di prova per la grafica della scena:
 * intensità ∝ log|E|, profondità (grandezza, luce, sfocatura fuori fuoco),
 * scie nello shader (un trattino per particella, nessun punto in più) e
 * fronte d'onda. Le parti che verranno scelte andranno in src/scene/shaders.ts.
 */

/** Profondità e sfocatura: uniform comuni a tutti i punti. */
const depthUniforms = /* glsl */ `
  uniform float uScale;
  uniform float uMinSize;
  uniform float uMaxSize;
  uniform vec2 uViewport;
  uniform float uDim;
  // Profondità: uFocus = distanza del piano di fuoco dalla camera (unità di scena).
  uniform float uFocus;
  uniform float uDepthSize;    // esponente in più sulla grandezza: (fuoco / distanza)^k
  uniform float uDepthBright;  // esponente sulla luce: (fuoco / distanza)^k
  uniform float uDofRange;     // distanza dal piano di fuoco a cui la sfocatura è piena
  uniform float uDofPx;        // diametro in più (px del buffer) dei punti del tutto sfocati
  uniform float uDofEnergy;    // 0 = la luce non cambia, 1 = luce conservata (un punto sfocato è più tenue)
  varying float vAlpha;
  varying float vSoft;
`;

/**
 * Dopo aver calcolato mv, alpha (variabile a) e la grandezza in px (variabile
 * px, già con la prospettiva): applica profondità e sfocatura.
 * Lascia in `width` il diametro finale in px e aggiorna `a`.
 */
const depthChunk = /* glsl */ `
  float vd = max(0.001, -mv.z);
  float ratio = clamp(uFocus / vd, 0.25, 4.0);
  px *= pow(ratio, uDepthSize);
  a *= pow(ratio, uDepthBright);
  // Sotto la dimensione minima il punto non si rimpicciolisce: si attenua (come nel sito).
  a *= clamp(px / uMinSize, 0.15, 1.0);
  px = clamp(px, uMinSize, uMaxSize);
  // Sfocatura: il punto si allarga (cerchio di confusione) e si attenua.
  float coc = uDofPx * clamp(abs(vd - uFocus) / max(0.01, uDofRange), 0.0, 1.0);
  float width = px + coc;
  float keep = px / width;
  a *= mix(1.0, keep * keep, uDofEnergy);
  vSoft = coc / width;
  a *= uDim;
`;

/** Disco morbido: nitido (gaussiana stretta) o sfocato (larga). */
const softDisk = /* glsl */ `
  float softDisk(float d) {
    return exp(-d * d * mix(4.5, 1.4, vSoft));
  }
`;

/**
 * Particelle del campo. aLogE = log10|E| (N/C) nel punto, aVel = velocità
 * (unità di scena/s). Intensità: t = ((log|E| − eMin)/(eMax − eMin))^curva,
 * luce e grandezza da min a max. Scia: lo sprite si allarga per contenere un
 * trattino dalla particella (testa) all'indietro lungo la velocità sullo schermo.
 */
export const flowVertex = /* glsl */ `
  attribute float aAlpha;
  attribute float aLogE;
  attribute vec3 aVel;
  attribute float aKink;     // |E_radiazione| / |E|: quanto la linea lì sta piegando (onda)
  ${depthUniforms}
  uniform float uKinkGain;
  uniform float uEMin;
  uniform float uEMax;
  uniform float uCurve;
  uniform float uBMin;
  uniform float uBMax;
  uniform float uSMin;
  uniform float uSMax;
  uniform float uGain;
  uniform float uNear;
  uniform float uTrailT;     // durata della scia (s): lunghezza = velocità × durata
  uniform float uTrailMax;   // lunghezza massima sullo schermo (px del buffer)
  uniform float uTrailExp;   // esponente della velocità nella lunghezza (1 = proporzionale)
  uniform float uTrailVRef;  // velocità massima di scorrimento (unità di scena/s)
  uniform float uPointMax;   // gl_PointSize massimo della GPU
  varying vec2 vTrail;       // dalla testa alla coda, px del buffer (y in alto)
  varying float vWidth;      // diametro della testa (px)
  varying float vSprite;     // lato dello sprite (px)
  void main() {
    if (aAlpha < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec4 clip = projectionMatrix * mv;
    float t = clamp((aLogE - uEMin) / max(0.01, uEMax - uEMin), 0.0, 1.0);
    t = pow(t, uCurve);
    float a = aAlpha * mix(uBMin, uBMax, t) * uGain;
    float px = mix(uSMin, uSMax, t) * uScale / max(0.001, -mv.z);
    // Onda: più luce (e un po' più grandi) dove le linee piegano.
    a += aAlpha * uKinkGain * aKink;
    px *= 1.0 + 0.4 * min(1.0, aKink * uKinkGain);
    // Vicino all'obiettivo le particelle sfumano (come nel sito).
    a *= smoothstep(0.3 * uNear, 0.75 * uNear, -mv.z);
    ${depthChunk}
    // Scia: proiezione della posizione di uTrailT secondi fa.
    vec2 trail = vec2(0.0);
    if (uTrailT > 0.0) {
      // Lunghezza legata alla velocità più che in proporzione: (v / vMax)^(k − 1) in più.
      // Vicino alla carica (v ≈ vMax) non cambia; lontano (v lenta) la scia diventa un puntino.
      float vs = pow(clamp(length(aVel) / uTrailVRef, 0.0, 1.0), uTrailExp - 1.0);
      vec4 tc = projectionMatrix * modelViewMatrix * vec4(position - aVel * uTrailT * vs, 1.0);
      if (tc.w > 0.001 && clip.w > 0.001) {
        trail = (tc.xy / tc.w - clip.xy / clip.w) * 0.5 * uViewport;
        float L = length(trail);
        float maxL = min(uTrailMax, uPointMax - width - 2.0);
        if (L > maxL) trail *= max(0.0, maxL) / L;
      }
    }
    vTrail = trail;
    vWidth = width;
    vSprite = width + length(trail) + 2.0;
    vAlpha = a;
    gl_Position = clip;
    // Il centro dello sprite sta a metà della scia: la testa resta sulla particella.
    gl_Position.xy += trail / uViewport * clip.w;
    gl_PointSize = vSprite;
  }
`;

export const flowFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTrailGain;  // luce alla fine della coda rispetto alla testa (prima della caduta)
  uniform float uTrailFall;  // quanto rapidamente si spegne la coda
  uniform float uTrailWidth; // larghezza alla fine della coda rispetto alla testa
  varying float vAlpha;
  varying float vSoft;
  varying vec2 vTrail;
  varying float vWidth;
  varying float vSprite;
  ${softDisk}
  void main() {
    // px dal centro dello sprite, y in alto (gl_PointCoord ha l'origine in alto a sinistra).
    vec2 p = (vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) - 0.5) * vSprite;
    vec2 head = -0.5 * vTrail;
    float r = 0.5 * vWidth;
    // Cometa: un'unica forma che parte dalla testa con la sua larghezza e la sua
    // luce e si assottiglia e sfuma verso la coda (nessun pallino separato).
    // Senza scia (L = 0) h = 0 ed è il disco di sempre.
    float L2 = dot(vTrail, vTrail);
    float h = L2 > 1.0 ? clamp(dot(p - head, vTrail) / L2, 0.0, 1.0) : 0.0;
    float d = length(p - head - vTrail * h) / (r * mix(1.0, uTrailWidth, h));
    float a = d < 1.0 ? softDisk(d) * mix(1.0, uTrailGain, h) * pow(1.0 - h, uTrailFall) : 0.0;
    if (a < 0.002) discard;
    gl_FragColor = vec4(uColor, a * vAlpha);
  }
`;

/**
 * Sferetta conduttrice (come shellVertex del sito, senza intro né sonda):
 * densità superficiale ∝ |q|·(1 + a·cos θ), punti di metallo con la loro luce.
 * Niente depth test: la metà posteriore si nasconde qui, con la stessa
 * dissolvenza al bordo del sito (l'altra sferetta non la copre: nella lookdev
 * la camera resta vicina alla vista del capitolo 02).
 */
export const shellVertex = /* glsl */ `
  attribute vec3 aDir;
  attribute float aPick;
  attribute float aSize;
  attribute float aAlpha;
  ${depthUniforms}
  uniform vec3 uCenter;
  uniform float uRadius;
  uniform float uCharge;
  uniform float uInduction;
  uniform float uOtherDir;
  uniform float uDensity;
  uniform float uMetalFrac;
  uniform float uMetalLight; // luce dei punti di metallo (come il sito: 0,18 desktop, 0,6 mobile)
  uniform float uSizeMul;    // grandezza dei punti (come il sito: ×1 desktop, ×2,2 mobile)
  uniform float uGain;
  uniform vec3 uColorPos;
  uniform vec3 uColorNeg;
  uniform vec3 uColorMetal;
  varying vec3 vColor;
  void main() {
    vec3 wp = uCenter + aDir * uRadius;
    vec4 mv = modelViewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mv;
    bool metal = aPick < uMetalFrac;
    float pick = (aPick - uMetalFrac) / (1.0 - uMetalFrac);
    float local = uDensity * abs(uCharge) * (1.0 + uInduction * aDir.x * uOtherDir);
    float lit = smoothstep(pick - 0.02, pick + 0.02, local);
    vColor = metal ? uColorMetal : (uCharge >= 0.0 ? uColorPos : uColorNeg);
    float facing = dot(normalize(mat3(modelViewMatrix) * aDir), normalize(-mv.xyz));
    float a = aAlpha * (metal ? uMetalLight : lit * uGain) * smoothstep(-0.12, 0.06, facing);
    float px = aSize * uSizeMul * uScale / max(0.001, -mv.z);
    ${depthChunk}
    vAlpha = a;
    gl_PointSize = width;
  }
`;

export const shellFragment = /* glsl */ `
  uniform float uOpacity;
  varying float vAlpha;
  varying float vSoft;
  varying vec3 vColor;
  ${softDisk}
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    gl_FragColor = vec4(vColor, softDisk(d) * vAlpha * uOpacity);
  }
`;

/** Punti semplici: la polvere di fondo. */
export const dotVertex = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  ${depthUniforms}
  uniform float uGain;
  void main() {
    if (aAlpha < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float a = aAlpha * uGain;
    float px = aSize * uScale / max(0.001, -mv.z);
    ${depthChunk}
    vAlpha = a;
    gl_PointSize = width;
  }
`;

export const dotFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  varying float vSoft;
  ${softDisk}
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    gl_FragColor = vec4(uColor, softDisk(d) * vAlpha * uOpacity);
  }
`;
