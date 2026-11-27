import {
  SPHERE_RADIUS,
  fieldMagnitudeXY,
  retardedFieldInto,
  traceFieldLines,
  vec,
  type Charge,
  type FieldLine,
  type FieldLineOptions,
  type MovingCharge,
  type PlaneField,
  type History,
  type Vec3,
} from '../physics';
import { WINDOW_MARGIN, WINDOW_RATE, dampEdge, dvOf, stepV, uOf, windowFade, windowOf } from './flowWindow';

/** Unità di scena per metro: 1 unità = 10 cm. */
export const WORLD = 10;

/**
 * Semi (linee nel piano) per carica, all'angolo (k + ½)·360°/SEEDS. Si
 * accendono a GRUPPI di quattro, simmetrici rispetto all'asse e alla verticale
 * della carica: α, 180° − α, −α, α − 180° (GROUP_ORDER). In 3D si usano solo i
 * primi SEEDS_3D semi per rango (con le loro copie attorno all'asse); gli
 * altri hanno solo la copia nel piano e servono alla vista sezione, dove la
 * densità è ×SECTION_DENSITY: così il numero di linee resta proporzionale a
 * |q| fino a 5 µC (5 · 5 · 2,5 = 62,5 ≤ 64).
 */
const SEEDS = 64;
const SEEDS_3D = 32;
/**
 * Ordine in cui si accendono i gruppi (q del primo quadrante). I primi 8 sono
 * quelli del 3D (q pari: 2,8°…81,6° e speculari, nessun anello a 87–93° che di
 * lato si vede di taglio come una colonna), in un ordine scelto perché ogni
 * prefisso, visto di lato con le copie, copra già tutte le direzioni: 47,8°
 * (la X), 81,6°, 25,3°, 70,3°, 14,1°, 59,1°, 36,6° e per ultimo 2,8° (sull'asse,
 * una copia sola). Poi i q dispari, solo in sezione, dal centro verso i bordi.
 */
const GROUP_ORDER = [8, 14, 4, 12, 2, 10, 6, 0, 7, 15, 3, 11, 1, 9, 5, 13] as const;
/** Gruppo (q, 0…15) del seme k: i quattro semi speculari hanno lo stesso q. */
const groupOf = (k: number): number => {
  const h = k < SEEDS / 2 ? k : SEEDS - 1 - k; // speculare rispetto all'asse
  return Math.min(h, SEEDS / 2 - 1 - h); // speculare rispetto alla verticale
};
/** Sfasamento aureo delle copie attorno all'asse (frazione del passo tra due copie), seme fisso. */
const GOLDEN = (Math.sqrt(5) - 1) / 2;
/** Densità delle linee in vista sezione, uguale per tutte le cariche. */
export const SECTION_DENSITY = 2.5;
/**
 * Densità visibile: linee nel piano per µC, esattamente proporzionali a |q|
 * (niente minimo: da +1 a +4 µC le linee diventano proprio 4 volte tante).
 * 5 µC → 25 linee in 3D (≤ SEEDS_3D) e 62,5 in sezione (≤ SEEDS).
 */
const PER_MICRO_C = 5;
const MIN_LINES = 1;

const TRACE: FieldLineOptions = {
  bounds: { minX: -0.65, maxX: 0.65, minY: -0.65, maxY: 0.65 },
  step: 0.004,
  // Passo adattivo (fino a 2 cm lontano dalle cariche): da 2 a 4 volte meno
  // lavoro per ritracciare, linee entro 1,5 mm da quelle a passo fisso (test).
  maxStep: 0.02,
  maxSteps: 420,
  startRadius: 0.02,
  stopRadius: 0.016,
  linesPerMicroC: PER_MICRO_C,
  minLines: MIN_LINES,
  maxLines: SEEDS,
  fixedSeeds: SEEDS,
};

export interface FlowConfig {
  /** Particelle che scorrono su ogni linea. */
  perLine: number;
  /** Copie massime di una linea attorno all'asse. */
  copies: number;
}

/** Copie attorno all'asse del seme k (le stesse del costruttore): 1 per i semi solo della sezione. */
const copiesOf = (k: number, copies: number): number => {
  const rank = GROUP_ORDER.indexOf(groupOf(k) as (typeof GROUP_ORDER)[number]);
  if (rank >= SEEDS_3D / 4) return 1;
  const a = ((k + 0.5) / SEEDS) * Math.PI * 2;
  return Math.max(1, Math.round(copies * Math.abs(Math.sin(a))));
};

/** Particelle del campo per una configurazione, senza costruire FieldFlow (budget, Taratura). */
export function flowCount(cfg: FlowConfig): number {
  let slots = 0;
  for (let k = 0; k < SEEDS; k++) slots += copiesOf(k, cfg.copies);
  return 2 * slots * cfg.perLine;
}

/** Onda in corso: storie delle due cariche, tempo attuale (s) e luce rallentata c′ (m/s). */
export interface WaveInput {
  trajs: readonly [History, History];
  t: number;
  c: number;
}

/** Parametri di disegno di un frame. */
export interface FlowFrame {
  /** Secondi trascorsi (0 = nessun movimento). */
  dt: number;
  /** Tempo totale, per l'impulso periodico. */
  time: number;
  /** Raggio (unità di scena) raggiunto dal fronte del campo. */
  reach: number;
  /** Impulso luminoso periodico lungo le linee: guadagno (0 = spento). */
  ping: number;
  /** Salta subito allo stato finale (movimento ridotto). */
  snap: boolean;
  /**
   * Vista "sezione" (0–1): le copie ruotate attorno all'asse si richiudono
   * sul piano z = 0 e si dissolvono, resta solo la sezione (laboratorio).
   */
  section: number;
}

/** Campioni per linea, a passo costante lungo l'arco. */
const K = 96;
const PING_PERIOD = 6; // s
const PING_SPEED = 2.4; // unità di scena / s

/**
 * Particelle che scorrono lungo le linee di campo, nel verso di E.
 *
 * Per un'animazione fluida ogni linea ha un posto fisso (slot) deciso da
 * (carica, seme, copia attorno all'asse): quando cambia q le particelle
 * restano sulla loro linea, che al massimo si deforma con continuità.
 * - La geometria dipende solo dalla FORMA del campo (rapporto q₂/q₁ e
 *   posizioni): con una carica sola non si ritraccia mai.
 * - Il segno inverte solo il verso di scorrimento.
 * - La densità ∝ |q| accende un sottoinsieme ben distribuito dei semi, con
 *   dissolvenza (scala visiva; i numeri del pannello restano quelli veri).
 */
export class FieldFlow {
  readonly positions: Float32Array;
  /** Visibilità della particella (0–1); la luce che dipende da |E| la decide lo shader. */
  readonly alphas: Float32Array;
  /** log10|E| (E in N/C) nel punto della particella, interpolato lungo la linea. */
  readonly logE: Float32Array;
  /** Velocità della particella (unità di scena/s), nel verso in cui scorre: serve alle scie. */
  readonly vel: Float32Array;
  /** |E_radiazione| / |E| nel punto della particella: dove la linea piega durante l'onda (0 altrimenti). */
  readonly kink: Float32Array;
  /** Ultimo ritracciamento: ms e linee tracciate (per le misure). */
  lastTrace = { ms: 0, lines: 0 };
  /** Ultimo ricalcolo delle finestre: ms e slot (per le misure). */
  lastWindows = { ms: 0, slots: 0 };
  /**
   * Particelle solo sui tratti inquadrati (flowWindow.ts). Spente, o senza
   * matrice della camera (setView), ogni linea ha la finestra [0, 1]: come prima.
   */
  windows = true;
  /** Particelle totali (drawRange): quelle spente hanno alpha 0. */
  readonly count: number;

  private readonly slots: number;
  private readonly slotStart = new Int32Array(2 * SEEDS);
  private readonly slotCopies = new Int32Array(2 * SEEDS);
  private readonly rank = new Float32Array(SEEDS);
  /** Seme (0…SEEDS−1) di ogni slot. */
  private readonly slotSeed: Uint8Array;
  /** 1 = slot di un seme usato solo in vista sezione (nessuna copia attorno all'asse). */
  private readonly sectionOnly: Uint8Array;
  /** Vista Sezione dell'ultimo frame (0–1): durante l'onda decide quanti semi tracciare. */
  private flowSection = 0;
  /** 1 = prima copia del seme: in vista sezione si richiude sul piano e resta accesa. */
  private readonly firstCopy: Uint8Array;
  /** Visibilità di ogni slot nell'ultimo advance() (per i test). */
  private lastVis = new Float32Array(0);

  /** Punti delle linee NEL PIANO (x, y); la rotazione attorno all'asse si applica in advance(). */
  private readonly pts: Float32Array;
  /** Angolo (rad) di ogni copia attorno all'asse x: 0 = la linea nel piano z = 0. */
  private readonly slotAngle: Float32Array;
  private readonly lineLogE: Float32Array;
  private readonly lineKink: Float32Array;
  private readonly len: Float32Array;
  private readonly openStart: Uint8Array;
  private readonly openEnd: Uint8Array;
  private readonly exists: Uint8Array;
  private readonly owner: Uint8Array;
  private readonly srcX: Float32Array;
  private readonly presence: Float32Array;
  /** Coordinata v di ogni particella nella finestra della sua linea (u = u₀ + v·(u₁ − u₀)). */
  private readonly v: Float32Array;
  /** Finestra di ogni slot: [u₀, u₁] smorzati, poi [u₀, u₁] bersaglio (4 valori per slot). */
  private readonly win: Float32Array;
  /** Proiezione × vista × modello della camera (spazio delle particelle → clip), o null. */
  private view: Float64Array | null = null;
  /** Le finestre vanno ricalcolate: camera, linee, sezione o fronte cambiati. */
  private winDirty = true;
  private winSection = -1;
  private winReach = -1;
  private readonly flags = new Uint8Array(K);

  private key: number[] | null = null;
  private dirSign = 1;
  private logOffset = 0;
  private readonly lineTarget = [0, 0];

  constructor(private readonly cfg: FlowConfig) {
    for (let k = 0; k < SEEDS; k++) {
      // I quattro semi di un gruppo si accendono insieme, con lo stesso rango.
      this.rank[k] = GROUP_ORDER.indexOf(groupOf(k) as (typeof GROUP_ORDER)[number]);
    }
    let s = 0;
    const seedOf: number[] = [];
    const planar: number[] = [];
    const first: number[] = [];
    for (let c = 0; c < 2; c++) {
      for (let k = 0; k < SEEDS; k++) {
        // Semi del 3D: copie attorno all'asse; gli altri solo la linea nel piano.
        const in3d = this.rank[k]! < SEEDS_3D / 4;
        const n = copiesOf(k, cfg.copies);
        this.slotStart[c * SEEDS + k] = s;
        this.slotCopies[c * SEEDS + k] = n;
        for (let j = 0; j < n; j++) {
          seedOf.push(k);
          planar.push(in3d ? 0 : 1);
          first.push(j === 0 ? 1 : 0);
        }
        s += n;
      }
    }
    this.slotSeed = Uint8Array.from(seedOf);
    this.sectionOnly = Uint8Array.from(planar);
    this.firstCopy = Uint8Array.from(first);
    this.slots = s;
    const n = s * cfg.perLine;
    this.count = n;
    this.positions = new Float32Array(n * 3);
    this.alphas = new Float32Array(n);
    this.logE = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.kink = new Float32Array(n);
    this.pts = new Float32Array(s * K * 3);
    this.slotAngle = new Float32Array(s);
    this.lineLogE = new Float32Array(s * K);
    this.lineKink = new Float32Array(s * K);
    this.len = new Float32Array(s);
    this.openStart = new Uint8Array(s);
    this.openEnd = new Uint8Array(s);
    this.exists = new Uint8Array(s);
    this.owner = new Uint8Array(s);
    this.srcX = new Float32Array(s);
    this.presence = new Float32Array(s);
    this.v = Float32Array.from({ length: n }, (_, i) => ((i % cfg.perLine) + Math.random() * 0.8) / cfg.perLine);
    this.win = new Float32Array(s * 4);
    for (let k = 0; k < s; k++) this.win.set([0, 1, 0, 1], k * 4);
  }

  /**
   * Cariche attuali: q in µC, x in metri (sull'asse x). Si chiama ogni frame:
   * le linee si ritracciano solo se cambia la forma del campo.
   */
  setCharges(q1: number, x1: number, q2: number, x2: number, wave?: WaveInput): void {
    const scale = Math.max(Math.abs(q1), Math.abs(q2));
    for (const [c, q] of [q1, q2].entries()) {
      const a = Math.abs(q);
      const t = a > 1e-6 ? Math.min(SEEDS_3D, a * PER_MICRO_C) : 0;
      // Cambiano le linee accese: le finestre di quelle nuove vanno calcolate.
      if (Math.abs(t - this.lineTarget[c]!) > 1e-6) this.winDirty = true;
      this.lineTarget[c] = t;
    }
    if (scale < 1e-6) return;
    const ref = Math.sign(q1 !== 0 ? q1 : q2);
    this.dirSign = ref;
    // Campo delle cariche normalizzate (la più grande vale 1 µC): E vero = E_norm · scale.
    this.logOffset = Math.log10(scale);
    const key = [(q1 / scale) * ref, (q2 / scale) * ref, x1, x2];
    const charges = [
      { q: key[0]! * 1e-6, pos: vec(x1, 0) },
      { q: key[1]! * 1e-6, pos: vec(x2, 0) },
    ];
    if (wave) {
      // Onda: si ritraccia a ogni frame nel campo con il ritardo; finita l'onda
      // (key = null) un ultimo ritracciamento statico con tutti i semi.
      this.key = null;
      const sources: MovingCharge[] = [
        { q: charges[0]!.q, traj: wave.trajs[0] },
        { q: charges[1]!.q, traj: wave.trajs[1] },
      ];
      const buf = new Float64Array(6);
      const field: PlaneField = (x, y, out) => {
        retardedFieldInto(sources, x, y, 0, wave.t, wave.c, buf);
        out[0] = buf[0]!;
        out[1] = buf[1]!;
      };
      const sample = (x: number, y: number): [number, number] => {
        retardedFieldInto(sources, x, y, 0, wave.t, wave.c, buf);
        const e = Math.hypot(buf[0]!, buf[1]!, buf[2]!);
        const r = Math.hypot(buf[3]!, buf[4]!, buf[5]!);
        return [Math.log10(Math.max(1, e)), e > 0 ? Math.min(1, r / e) : 0];
      };
      // Solo i semi accesi (gli altri resterebbero spenti): ~14 linee invece di 128 in 3D;
      // in vista Sezione (laboratorio) quelli della densità ×SECTION_DENSITY.
      const density = 1 + (SECTION_DENSITY - 1) * this.flowSection;
      const seedFilter = (c: number, k: number) => this.rank[k]! < Math.ceil((this.lineTarget[c]! * density) / 4);
      this.rebuild(charges, { field, seedFilter }, sample);
      return;
    }
    const old = this.key;
    if (
      old &&
      Math.abs(key[0]! - old[0]!) < 0.002 &&
      Math.abs(key[1]! - old[1]!) < 0.002 &&
      Math.abs(x1 - old[2]!) < 0.0005 &&
      Math.abs(x2 - old[3]!) < 0.0005
    )
      return;
    this.key = key;
    const active = charges.filter((c) => c.q !== 0);
    this.rebuild(charges, {}, (x, y) => [Math.log10(Math.max(1, fieldMagnitudeXY(x, y, active))), 0]);
  }

  private rebuild(charges: Charge[], extra: Partial<FieldLineOptions>, sample: (x: number, y: number) => [number, number]): void {
    const t0 = performance.now();
    const active = charges.filter((c) => c.q !== 0);
    // Gli slot che non ricevono una linea si spengono in dissolvenza
    // conservando la geometria precedente.
    this.exists.fill(0);
    if (!active.length) return;
    const logE = new Float32Array(K);
    const kink = new Float32Array(K);
    let traced = 0;
    for (const line of traceFieldLines(charges, { ...TRACE, ...extra })) {
      const seed = line.seed;
      // Dentro una sferetta conduttrice E = 0: la linea parte e finisce sulla superficie.
      const sampled = resample(clipToSpheres(line, charges, SPHERE_RADIUS));
      if (!seed || !sampled) continue;
      traced++;
      const base = seed.charge * SEEDS + seed.index;
      const start = this.slotStart[base]!;
      const n = this.slotCopies[base]!;
      sampled.points.forEach((p, i) => {
        const [e, k] = sample(p.x, p.y);
        logE[i] = e;
        kink[i] = k;
      });
      // Sfasamento delle copie diverso per ogni gruppo (angolo aureo): gli anelli
      // di semi diversi non mettono le loro copie negli stessi piani per l'asse.
      // I quattro semi di un gruppo hanno lo stesso sfasamento: le copie dei due
      // speculari rispetto all'asse si alternano a passo π/n su tutto il giro,
      // e il gruppo resta simmetrico rispetto alla verticale.
      const phase = ((((this.rank[seed.index]! + 1) * GOLDEN) % 1) * Math.PI) / n;
      for (let j = 0; j < n; j++) {
        // Rotazione attorno all'asse x: per simmetria assiale resta una linea di campo.
        const th = phase + (j / n) * Math.PI;
        const s = start + j;
        sampled.points.forEach((p, i) => {
          const o = (s * K + i) * 3;
          this.pts[o] = p.x * WORLD;
          this.pts[o + 1] = p.y * WORLD;
          this.pts[o + 2] = 0;
        });
        this.slotAngle[s] = th;
        this.lineLogE.set(logE, s * K);
        this.lineKink.set(kink, s * K);
        this.len[s] = sampled.length * WORLD;
        this.openStart[s] = line.from === null ? 1 : 0;
        this.openEnd[s] = line.to === null ? 1 : 0;
        this.owner[s] = seed.charge;
        this.srcX[s] = charges[seed.charge]!.pos.x * WORLD;
        this.exists[s] = 1;
      }
    }
    this.lastTrace = { ms: performance.now() - t0, lines: traced };
    this.winDirty = true;
  }

  /**
   * Camera attuale: matrice 4×4 (16 valori per colonne) dalle coordinate delle
   * particelle allo spazio di clip. Le finestre si ricalcolano solo se cambia.
   */
  setView(m: ArrayLike<number> | null): void {
    if (!m) {
      if (this.view) this.winDirty = true;
      this.view = null;
      return;
    }
    if (this.view) {
      let same = true;
      for (let i = 0; i < 16; i++) if (Math.abs(m[i]! - this.view[i]!) > 1e-7 * (1 + Math.abs(m[i]!))) same = false;
      if (same) return;
    } else this.view = new Float64Array(16);
    for (let i = 0; i < 16; i++) this.view[i] = m[i]!;
    this.winDirty = true;
  }

  /** Accende o spegne le finestre (spente: particelle su tutta la linea). */
  setWindows(on: boolean): void {
    if (on !== this.windows) this.winDirty = true;
    this.windows = on;
  }

  /**
   * Finestre bersaglio di tutte le linee: dal primo all'ultimo campione nell'inquadratura
   * allargata del 10% e già raggiunto dal fronte (`reach`), con le copie ruotate come in
   * advance(). Una linea tutta fuori tiene la finestra che aveva. Solo le linee accese
   * o che si stanno accendendo: le altre non si vedono.
   */
  private updateWindows(reach: number, sec: number, density: number): void {
    const t0 = performance.now();
    const m = this.windows ? this.view : null;
    const flags = this.flags;
    const reach2 = reach * reach;
    let n = 0;
    for (let s = 0; s < this.slots; s++) {
      const w = s * 4;
      if (!m) {
        this.win[w + 2] = 0;
        this.win[w + 3] = 1;
        continue;
      }
      if (!this.exists[s]) continue;
      const wanted = (this.lineTarget[this.owner[s]!]! * density) / 4 - this.rank[this.slotSeed[s]!]! > 0;
      if (!wanted && this.presence[s]! < 0.003) continue;
      n++;
      const th0 = this.slotAngle[s]!;
      const keep = 1 - sec;
      const th = th0 <= Math.PI / 2 ? th0 * keep : Math.PI - (Math.PI - th0) * keep;
      const cs = Math.cos(th);
      const sn = Math.sin(th);
      const sx = this.srcX[s]!;
      // inFrame (flowWindow.ts) scritto in linea: è il ciclo caldo quando la camera si muove.
      const lim = 1 + 2 * WINDOW_MARGIN;
      for (let i = 0; i < K; i++) {
        const a = (s * K + i) * 3;
        const x = this.pts[a]!;
        const y = this.pts[a + 1]! * cs;
        const z = this.pts[a + 1]! * sn;
        const dx = x - sx;
        if (dx * dx + y * y + z * z >= reach2) {
          flags[i] = 0;
          continue;
        }
        const cw = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
        if (cw <= 1e-6) {
          flags[i] = 0;
          continue;
        }
        const cx = (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / cw;
        const cy = (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / cw;
        flags[i] = Math.abs(cx) <= lim && Math.abs(cy) <= lim ? 1 : 0;
      }
      const win = windowOf(flags);
      if (win) {
        this.win[w + 2] = win[0];
        this.win[w + 3] = win[1];
      }
    }
    this.winDirty = false;
    this.winSection = sec;
    this.winReach = reach;
    this.lastWindows = { ms: performance.now() - t0, slots: n };
  }

  /** Fa avanzare le particelle e aggiorna posizioni e alpha. */
  advance(f: FlowFrame): void {
    const { perLine } = this.cfg;
    const fade = f.snap ? 1 : 1 - Math.exp(-5 * f.dt);
    const step = f.dt * this.dirSign;
    const pingPhase = (f.time % PING_PERIOD) / PING_PERIOD;
    const pingR = pingPhase * PING_PERIOD * PING_SPEED - 0.4;
    const pingGain = f.ping * (1 - pingPhase);
    const sec = Math.min(1, Math.max(0, f.section));
    this.flowSection = sec;
    // In sezione più linee nel piano, con lo stesso fattore per tutte le cariche.
    const density = 1 + (SECTION_DENSITY - 1) * sec;
    if (this.lastVis.length !== this.slots) this.lastVis = new Float32Array(this.slots);
    if (this.winDirty || Math.abs(sec - this.winSection) > 1e-4 || Math.abs(f.reach - this.winReach) > 1e-3) this.updateWindows(f.reach, sec, density);
    // Bordi delle finestre smorzati come lo stato (τ ≈ 170 ms); con movimento ridotto subito.
    const kWin = f.snap ? 1 : 1 - Math.exp(-WINDOW_RATE * f.dt);

    for (let s = 0; s < this.slots; s++) {
      const target = this.exists[s]
        ? clamp((this.lineTarget[this.owner[s]!]! * density) / 4 - this.rank[this.slotSeed[s]!]!, 0, 1)
        : 0;
      const before = this.presence[s]!;
      const pres = (this.presence[s]! += (target - before) * fade);
      // Finestra: una linea che si accende parte già dalla sua (niente scivolamento da [0, 1]).
      const w = s * 4;
      const k = before < 0.003 ? 1 : kWin;
      const c0 = (this.win[w] = dampEdge(this.win[w]!, this.win[w + 2]!, k));
      const c1 = (this.win[w + 1] = dampEdge(this.win[w + 1]!, this.win[w + 3]!, k));
      const p0 = s * perLine;
      // Rotazione della copia attorno all'asse x. In vista sezione le copie si
      // richiudono sul piano (verso 0 o verso π, la linea speculare, anch'essa
      // nel piano) e si dissolvono tranne la prima di ogni seme: resta la sola
      // sezione z = 0 (con una copia sola, se va verso π, i due semi speculari
      // si scambiano: nel piano restano comunque tutte e due le linee).
      const th0 = this.slotAngle[s]!;
      const keep = 1 - sec;
      const th = th0 <= Math.PI / 2 ? th0 * keep : Math.PI - (Math.PI - th0) * keep;
      const cs = Math.cos(th);
      const sn = Math.sin(th);
      const vis = this.sectionOnly[s] ? pres * sec : this.firstCopy[s] ? pres : pres * keep;
      this.lastVis[s] = vis;
      if (vis < 0.003) {
        if (this.alphas[p0] !== 0) this.alphas.fill(0, p0, p0 + perLine);
        continue;
      }
      const L = this.len[s]!;
      const sx = this.srcX[s]!;
      for (let j = 0; j < perLine; j++) {
        const p = p0 + j;
        // v nella finestra; lungo la linea si avanza con la velocità fisica di sempre.
        let v = this.v[p]!;
        if (step !== 0 && L > 0) {
          const i0 = Math.min(K - 2, Math.floor(uOf(v, c0, c1) * (K - 1)));
          const e = this.lineLogE[s * K + i0]! + this.logOffset;
          v = stepV(v, dvOf((step * speedAt(e)) / L, c0, c1));
          this.v[p] = v;
        }
        const u = uOf(v, c0, c1);
        const g = u * (K - 1);
        const i = Math.min(K - 2, Math.floor(g));
        const t = g - i;
        const a = (s * K + i) * 3;
        const b = a + 3;
        const o = p * 3;
        const x = this.pts[a]! + (this.pts[b]! - this.pts[a]!) * t;
        const yp = this.pts[a + 1]! + (this.pts[b + 1]! - this.pts[a + 1]!) * t;
        const y = yp * cs;
        const z = yp * sn;
        this.positions[o] = x;
        this.positions[o + 1] = y;
        this.positions[o + 2] = z;
        // log|E| interpolato tra i due campioni: luce e grandezza le decide lo shader.
        const la = this.lineLogE[s * K + i]!;
        const e = la + (this.lineLogE[s * K + i + 1]! - la) * t + this.logOffset;
        this.logE[p] = e;
        const ka = this.lineKink[s * K + i]!;
        this.kink[p] = ka + (this.lineKink[s * K + i + 1]! - ka) * t;
        // Velocità: tangente alla linea (ruotata come la copia) × velocità di scorrimento.
        const dx = this.pts[b]! - this.pts[a]!;
        const dy = this.pts[b + 1]! - this.pts[a + 1]!;
        const sp = (this.dirSign * speedAt(e)) / (Math.hypot(dx, dy) || 1);
        this.vel[o] = dx * sp;
        this.vel[o + 1] = dy * cs * sp;
        this.vel[o + 2] = dy * sn * sp;
        // Visibilità: sfuma alle estremità (lunga verso l'infinito).
        const fadeIn = this.openStart[s] ? ramp(u / 0.25) : ramp(u / 0.03);
        const fadeOut = this.openEnd[s] ? ramp((1 - u) / 0.3) : ramp((1 - u) / 0.03);
        // Fronte del campo e impulso: dipendono dalla distanza dalla carica di partenza.
        const d = Math.hypot(x - sx, y, z);
        const front = ramp((f.reach - d) / 1.2);
        const dp = (d - pingR) / 0.5;
        const ping = pingGain > 0 ? 1 + pingGain * Math.exp(-dp * dp) : 1;
        this.alphas[p] = fadeIn * fadeOut * vis * front * ping * windowFade(v, c0, c1);
      }
    }
  }

  /** Linee accese per carica nell'ultimo advance() (somma delle visibilità: le linee a metà contano ½). Per i test. */
  litLines(): [number, number] {
    const out: [number, number] = [0, 0];
    for (let s = 0; s < this.slots; s++) out[this.owner[s]!]! += this.lastVis[s]!;
    return out;
  }
}

/** Velocità di scorrimento (unità di scena/s) con log10|E| = e: cresce con log|E|. */
export const speedAt = (e: number): number => 0.25 + 0.22 * clamp(e - 4, 0, 4.5);
/** Velocità massima di scorrimento (unità di scena/s): riferimento per la lunghezza delle scie. */
export const MAX_SPEED = 0.25 + 0.22 * 4.5;

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const ramp = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * Toglie a una linea il tratto dentro le sferette delle cariche da cui parte e
 * in cui arriva: il tracciamento parte dal centro (e finisce nel centro), ma
 * dentro un conduttore E = 0, quindi le linee iniziano e finiscono sulla
 * superficie (r = R). Il punto sulla superficie è interpolato lungo il segmento
 * che la attraversa.
 */
export function clipToSpheres(line: FieldLine, charges: readonly Charge[], radius: number): FieldLine {
  let pts = line.points;
  const cut = (list: readonly Vec3[], c: Vec3): Vec3[] => {
    // Primo punto a distanza ≥ R dal centro c, partendo dall'inizio della lista.
    const d = (p: Vec3) => Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z);
    let i = 0;
    while (i < list.length && d(list[i]!) < radius) i++;
    if (i === 0 || i === list.length) return [...list];
    const a = list[i - 1]!;
    const b = list[i]!;
    const da = d(a);
    const t = (radius - da) / (d(b) - da || 1);
    return [vec(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t), ...list.slice(i)];
  };
  if (line.from !== null && charges[line.from]) pts = cut(pts, charges[line.from]!.pos);
  if (line.to !== null && charges[line.to]) pts = cut([...pts].reverse(), charges[line.to]!.pos).reverse();
  return { ...line, points: pts };
}

/** Ricampiona una linea in K punti equidistanti lungo l'arco. */
function resample(line: FieldLine): { points: Vec3[]; length: number } | null {
  const src = line.points;
  if (src.length < 2) return null;
  const cum = [0];
  for (let i = 1; i < src.length; i++) {
    const a = src[i - 1]!;
    const b = src[i]!;
    cum.push(cum[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  const total = cum.at(-1)!;
  if (!(total > 0)) return null;
  const points: Vec3[] = [];
  let s = 0;
  for (let k = 0; k < K; k++) {
    const target = (k / (K - 1)) * total;
    while (s < src.length - 2 && cum[s + 1]! < target) s++;
    const seg = cum[s + 1]! - cum[s]!;
    const t = seg > 0 ? (target - cum[s]!) / seg : 0;
    const a = src[s]!;
    const b = src[s + 1]!;
    points.push(vec(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t));
  }
  return { points, length: total };
}
