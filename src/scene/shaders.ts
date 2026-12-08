/**
 * Shader dei punti luminosi. Ogni punto è un disco morbido (gaussiana) con
 * blending additivo: dove le particelle si addensano la luce si somma.
 * La dimensione è in unità di scena e diventa pixel con la prospettiva.
 * Tutta la luce è lineare (HDR): bloom, tone mapping ACES e conversione sRGB
 * li applica il passaggio finale (post.ts). Valori in look.ts, regole in DESIGN.md §4.
 */

/**
 * Profondità (tutti i punti): grandezza e luce ∝ (fuoco / distanza)^esponente,
 * e sfocatura dei punti lontani dal piano di fuoco (quello delle cariche):
 * il punto si allarga del cerchio di confusione e diventa più tenue e morbido.
 */
const depthUniforms = /* glsl */ `
  uniform float uFocus;        // distanza del piano di fuoco dalla camera (unità di scena)
  uniform float uDepthSize;    // esponente sulla grandezza
  uniform float uDepthBright;  // esponente sulla luce
  uniform float uDofRange;     // distanza dal fuoco a cui la sfocatura è piena
  uniform float uDofPx;        // diametro in più dei punti del tutto sfocati (px del buffer)
  uniform float uDofEnergy;    // quanto la luce si conserva sfocando (1 = tutta: punto più tenue)
  varying float vSoft;         // 0 = nitido, → 1 = sfocato
`;
/** Usa mv, px (grandezza in px) e a (luce); dopo, depthDof dà `width` e aggiorna a. */
const depthChunk = /* glsl */ `
  float vd = max(0.001, -mv.z);
  float ratio = clamp(uFocus / vd, 0.25, 4.0);
  px *= pow(ratio, uDepthSize);
  a *= pow(ratio, uDepthBright);
`;
const dofChunk = /* glsl */ `
  float coc = uDofPx * clamp(abs(vd - uFocus) / max(0.01, uDofRange), 0.0, 1.0);
  float width = px + coc;
  float keep = px / width;
  a *= mix(1.0, keep * keep, uDofEnergy);
  vSoft = coc / width;
`;
/** Disco morbido: gaussiana stretta (nitido) o larga (sfocato). */
const softDisk = /* glsl */ `
  float softDisk(float d) {
    return exp(-d * d * mix(4.5, 1.4, vSoft));
  }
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

/** Polvere, frecce, centri delle cariche. */
export const pointVertex = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  uniform float uMinSize;
  ${textDimUniforms}
  ${depthUniforms}
  varying float vAlpha;
  void main() {
    // Particelle spente: fuori dallo schermo, nessun pixel da disegnare.
    if (aAlpha < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_Position.y -= uShiftY / uViewport.y * 2.0 * gl_Position.w;
    ${textDimChunk}
    float a = aAlpha * textDim;
    float px = aSize * uScale / max(0.001, -mv.z);
    ${depthChunk}
    // Sotto la dimensione minima il punto non si rimpicciolisce: si attenua.
    a *= clamp(px / uMinSize, 0.15, 1.0);
    px = max(px, uMinSize) * mix(0.8, 1.0, textDim);
    ${dofChunk}
    vAlpha = a;
    gl_PointSize = width;
  }
`;

/**
 * Particelle del campo. aLogE = log10|E| (N/C) nel punto, aVel = velocità
 * (unità di scena/s). Luce e grandezza: t = ((log|E| − eMin)/(eMax − eMin))^curva,
 * da min a max (vicino alla carica il campo è fortissimo e si vede).
 * Scia a cometa: lo sprite si allarga per contenere un trattino dalla
 * particella (testa) all'indietro lungo la velocità sullo schermo, con
 * lunghezza ∝ v · (v / vMax)^(k − 1): lontano dalle cariche quasi un puntino.
 * Più la "sonda" del cursore: vicino al cursore i punti si illuminano e crescono.
 * Dentro le sferette (conduttori) non c'è campo: niente particelle né code lì.
 */
export const flowVertex = /* glsl */ `
  attribute float aAlpha;
  attribute float aLogE;
  attribute vec3 aVel;
  attribute float aKink;     // |E_radiazione| / |E|: dove la linea piega durante l'onda
  uniform float uScale;
  uniform float uMinSize;
  uniform float uKinkGain;
  ${probeUniforms}
  uniform vec4 uTextRect;
  uniform float uTextFade;
  ${depthUniforms}
  uniform float uEMin;
  uniform float uEMax;
  uniform float uCurve;
  uniform float uBMin;
  uniform float uBMax;
  uniform float uSMin;
  uniform float uSMax;
  uniform float uGain;
  uniform float uTrailT;     // durata della scia (s); 0 = niente scie
  uniform float uTrailMax;   // lunghezza massima sullo schermo (px del buffer)
  uniform float uTrailExp;   // esponente della velocità nella lunghezza
  uniform float uTrailVRef;  // velocità massima di scorrimento (unità di scena/s)
  uniform float uPointMax;   // gl_PointSize massimo della GPU
  // Sferette (conduttori: dentro E = 0): centri e raggio in unità di scena; uShell2 = 0 se q₂ non c'è.
  uniform vec3 uShellC1;
  uniform vec3 uShellC2;
  uniform float uShellR;
  uniform float uShell2;
  varying float vAlpha;
  varying vec2 vTrail;       // dalla testa alla coda, px del buffer (y in alto)
  varying float vWidth;      // diametro della testa (px)
  varying float vSprite;     // lato dello sprite (px)
  /** Frazione s ∈ (0, 1] del tratto da p a p − w prima di entrare nella sfera (c, R); 1 se non ci entra. */
  float clipToShell(vec3 p, vec3 w, vec3 c) {
    vec3 d = p - c;
    float ww = dot(w, w);
    if (ww < 1e-12) return 1.0;
    float dw = dot(d, w);
    float disc = dw * dw - ww * (dot(d, d) - uShellR * uShellR);
    if (disc <= 0.0) return 1.0;
    float s = (dw - sqrt(disc)) / ww;
    return s > 0.0 && s < 1.0 ? s : 1.0;
  }
  void main() {
    bool inShell = distance(position, uShellC1) < uShellR || (uShell2 > 0.5 && distance(position, uShellC2) < uShellR);
    if (aAlpha < 0.001 || inShell) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec4 clip = projectionMatrix * mv;
    gl_Position = clip;
    ${textDimChunk}
    ${probeChunk}
    // codice:inizio luce (mostrato nella Taratura, voce «Il codice»: al massimo 20 righe)
    // probe: la sonda del cursore; textDim: più scuro sotto il testo.
    float t = pow(clamp((aLogE - uEMin) / max(0.01, uEMax - uEMin), 0.0, 1.0), uCurve);
    float a = aAlpha * mix(uBMin, uBMax, t) * uGain * (1.0 + 3.0 * probe) * textDim;
    // Onda: più luce dove le linee piegano (la radiazione), non un guscio separato.
    a += aAlpha * uKinkGain * aKink * textDim;
    // codice:fine luce
    // Con la camera vicina (carica sola grande) le particelle che passano
    // accanto all'obiettivo diventerebbero macchie: sfumano quando sono molto
    // più vicine della carica inquadrata (uNear = distanza della camera dalla mira).
    a *= smoothstep(0.3 * uNear, 0.75 * uNear, -mv.z);
    float px = mix(uSMin, uSMax, t) * (1.0 + 0.8 * probe) * (1.0 + 0.4 * min(1.0, aKink * uKinkGain)) * uScale / max(0.001, -mv.z);
    ${depthChunk}
    a *= clamp(px / uMinSize, 0.15, 1.0);
    px = clamp(px, uMinSize, uMaxSize) * mix(0.8, 1.0, textDim);
    ${dofChunk}
    // Scia: proiezione della posizione di qualche istante fa (senza la sonda).
    vec2 trail = vec2(0.0);
    if (uTrailT > 0.0) {
      float vs = pow(clamp(length(aVel) / uTrailVRef, 0.0, 1.0), uTrailExp - 1.0);
      vec3 w = aVel * uTrailT * vs;
      // La coda non entra in una sferetta: si ferma sulla superficie.
      w *= clipToShell(position, w, uShellC1);
      if (uShell2 > 0.5) w *= clipToShell(position, w, uShellC2);
      vec4 tc = projectionMatrix * modelViewMatrix * vec4(position - w, 1.0);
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
    // Il centro dello sprite sta a metà della scia: la testa resta sulla particella.
    gl_Position.xy += trail / uViewport * gl_Position.w;
    gl_PointSize = vSprite;
  }
`;

/** Cometa: un'unica forma che parte dalla testa e si assottiglia e sfuma verso la coda. */
export const flowFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uDim;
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
    // Senza scia (L = 0) h = 0 ed è il disco di sempre.
    float L2 = dot(vTrail, vTrail);
    float h = L2 > 1.0 ? clamp(dot(p - head, vTrail) / L2, 0.0, 1.0) : 0.0;
    float d = length(p - head - vTrail * h) / (r * mix(1.0, uTrailWidth, h));
    float a = d < 1.0 ? softDisk(d) * mix(1.0, uTrailGain, h) * pow(1.0 - h, uTrailFall) : 0.0;
    if (a < 0.002) discard;
    gl_FragColor = vec4(uColor, a * vAlpha * uOpacity * uDim);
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
 * dissolvenza, così cambiando q niente scatta. I punti di carica hanno luce
 * ×uGain (HDR: il bloom li fa brillare nel colore del segno).
 *
 * Sferetta opaca senza depth test sui suoi punti: il depth test per frammento
 * tagliava ogni sprite lungo la superficie curva della sfera di profondità
 * (mezzelune allineate in anelli, bordo scalettato). Qui la metà rivolta
 * dall'altra parte si nasconde punto per punto, con una dissolvenza al bordo
 * (FACE_FADE), e i punti dietro l'altra sferetta (uOtherCenter, raggio
 * uOtherOcc, 0 = non c'è) si nascondono con un test raggio–sfera. Campo e
 * polvere restano nascosti dalla sfera di profondità come prima.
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
  uniform float uMetalLight; // luce dei punti di metallo (superficie sempre visibile)
  uniform float uGain;
  uniform vec3 uOtherCenter;
  uniform float uOtherOcc;
  uniform vec3 uColorPos;
  uniform vec3 uColorNeg;
  uniform vec3 uColorMetal;
  ${probeUniforms}
  ${depthUniforms}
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
    // Metà posteriore: la normale (aDir) guarda lontano dalla camera. Dissolvenza
    // attorno al bordo: la sfera di profondità (0,985 R) lascerebbe vedere i punti
    // fino a cos = −0,17 oltre il contorno, qui sfumano tra −0,12 e +0,06.
    vec3 nView = normalize(mat3(modelViewMatrix) * aDir);
    float facing = dot(nView, normalize(-mv.xyz));
    float front = smoothstep(-0.12, 0.06, facing);
    // Dietro l'altra sferetta: il segmento dal punto alla camera passa dentro di essa?
    if (uOtherOcc > 0.0) {
      vec3 oc = (modelViewMatrix * vec4(uOtherCenter, 1.0)).xyz;
      float t = clamp(dot(oc - mv.xyz, -mv.xyz) / max(1e-6, dot(mv.xyz, mv.xyz)), 0.0, 1.0);
      float miss = length(mv.xyz * (1.0 - t) - oc);
      front *= t > 0.0 ? smoothstep(uOtherOcc * 0.97, uOtherOcc * 1.03, miss) : 1.0;
    }
    // Nell'intro (nuvola sparsa) niente sferetta da nascondere.
    front = mix(1.0, front, g);
    // La carica reagisce al cursore: i punti si accendono, con un tremolio proprio.
    ${probeChunk}
    vec2 jitter = vec2(sin(uTime * 7.0 + aRand * 40.0), cos(uTime * 6.0 + aRand * 31.0)) * 4.0 * probe * g;
    gl_Position.xy += jitter / uViewport * 2.0 * gl_Position.w;

    bool metal = aPick < uMetalFrac;
    float pick = (aPick - uMetalFrac) / (1.0 - uMetalFrac);
    float cosT = aDir.x * uOtherDir;
    float local = uDensity * abs(uCharge) * (1.0 + uInduction * cosT);
    float lit = smoothstep(pick - 0.02, pick + 0.02, local);
    float shellAlpha = metal ? uMetalLight : lit * uGain;
    vec3 shellColor = metal ? uColorMetal : (uCharge >= 0.0 ? uColorPos : uColorNeg);
    vColor = mix(uColorMetal, shellColor, g);
    // Prima della raccolta (intro) la nuvola è a piena luminosità: si vede dietro le frasi.
    float a = aAlpha * mix(1.0, shellAlpha, g) * (1.0 + 1.6 * probe * g) * front;
    float px = aSize * uScale / max(0.001, -mv.z);
    // Profondità e sfocatura solo sulla sferetta raccolta (g = 1), non sulla nuvola dell'intro.
    float vd = max(0.001, -mv.z);
    float ratio = clamp(uFocus / vd, 0.25, 4.0);
    px *= pow(ratio, uDepthSize * g);
    a *= pow(ratio, uDepthBright * g);
    a *= clamp(px / uMinSize, 0.15, 1.0);
    // Nell'intro i punti sparsi sono più grandi (×2): la nuvola si vede anche con la camera lontana (mobile).
    px = min(max(px, uMinSize) * mix(2.0, 1.0, g), uMaxSize);
    float coc = uDofPx * g * clamp(abs(vd - uFocus) / max(0.01, uDofRange), 0.0, 1.0);
    float width = px + coc;
    float keep = px / width;
    a *= mix(1.0, keep * keep, uDofEnergy);
    vSoft = coc / width;
    vAlpha = a;
    gl_PointSize = width;
  }
`;

export const shellFragment = /* glsl */ `
  uniform float uOpacity;
  uniform float uDim;
  varying float vAlpha;
  varying float vSoft;
  varying vec3 vColor;
  ${softDisk}
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    gl_FragColor = vec4(vColor, softDisk(d) * vAlpha * uOpacity * uDim);
  }
`;

export const pointFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uDim;
  varying float vAlpha;
  varying float vSoft;
  ${softDisk}
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    gl_FragColor = vec4(uColor, softDisk(d) * vAlpha * uOpacity * uDim);
  }
`;
