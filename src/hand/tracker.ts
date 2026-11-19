import type { HandLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark } from './gesture';

/**
 * Webcam + MediaPipe Hand Landmarker (capitolo 05).
 *
 * - Niente viene caricato prima di start(): il modulo di MediaPipe arriva con
 *   import() dinamico (un pezzo separato della build), wasm e modello sono
 *   serviti dal sito stesso (public/mediapipe/), nessun CDN.
 * - Il riconoscimento avviene nel browser: nessuna immagine lascia il computer.
 * - stop() spegne la webcam (track.stop() su tutte le tracce).
 * - Il modello, una volta caricato, resta in memoria per la sessione.
 */

export type TrackerError = 'denied' | 'nocamera' | 'model' | 'unsupported';

export interface HandFrame {
  /** 21 landmark normalizzati (immagine NON specchiata), o null se la mano non c'è. */
  landmarks: Landmark[] | null;
  /** Secondi (performance.now). */
  time: number;
  /** Larghezza / altezza del video. */
  aspect: number;
  /** Punteggio della mano (confidenza destra/sinistra di MediaPipe, 0–1), 0 senza mano. */
  score: number;
}

/** Sotto questi fps di riconoscimento, in sviluppo, si scrive un avviso in console. */
const DEV_MIN_FPS = 20;

const BASE = `${import.meta.env.BASE_URL}mediapipe`;
let landmarker: Promise<HandLandmarker> | null = null;
let delegateUsed: 'GPU' | 'CPU' | null = null;

/** Carica (una volta per sessione) il modulo, i wasm e il modello. GPU, con ripiego CPU. */
function loadLandmarker(): Promise<HandLandmarker> {
  landmarker ??= (async () => {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
    const options = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: `${BASE}/hand_landmarker.task`, delegate },
      runningMode: 'VIDEO' as const,
      numHands: 1,
      minHandDetectionConfidence: 0.6,
      minTrackingConfidence: 0.6,
    });
    try {
      const hl = await HandLandmarker.createFromOptions(fileset, options('GPU'));
      delegateUsed = 'GPU';
      return hl;
    } catch {
      const hl = await HandLandmarker.createFromOptions(fileset, options('CPU'));
      delegateUsed = 'CPU';
      return hl;
    }
  })();
  // Se il caricamento fallisce, la prossima volta si riprova da capo.
  landmarker.catch(() => {
    landmarker = null;
  });
  return landmarker;
}

export class HandTracker {
  readonly video: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private running = false;
  private loopId = 0;

  constructor() {
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.setAttribute('aria-hidden', 'true');
  }

  get active(): boolean {
    return this.running;
  }

  /**
   * Accende la webcam e avvia il riconoscimento. `onStage` racconta le fasi
   * (per i messaggi), `onFrame` riceve ogni frame analizzato.
   */
  async start(onStage: (stage: 'camera' | 'model' | 'running') => void, onFrame: (f: HandFrame) => void): Promise<void> {
    if (this.running) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new TrackerFailure('unsupported');
    onStage('camera');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        // ideal, non exact: se la webcam non li ha, il browser sceglie il più vicino.
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        audio: false,
      });
    } catch (e) {
      const name = (e as DOMException)?.name;
      throw new TrackerFailure(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'nocamera');
    }
    this.video.srcObject = this.stream;
    await this.video.play().catch(() => undefined);
    onStage('model');
    let hl: HandLandmarker;
    try {
      hl = await loadLandmarker();
    } catch {
      this.stop();
      throw new TrackerFailure('model');
    }
    if (!this.stream) return; // spenta mentre si caricava (uscita dalla sezione)
    this.running = true;
    onStage('running');
    const id = ++this.loopId;
    let lastVideoTime = -1;
    const fps = import.meta.env.DEV ? new FpsWatch(this.stream) : null;
    const step = () => {
      if (!this.running || id !== this.loopId) return;
      const v = this.video;
      fps?.tick();
      if (v.readyState >= 2 && v.currentTime !== lastVideoTime && v.videoWidth > 0) {
        lastVideoTime = v.currentTime;
        const now = performance.now();
        const res = hl.detectForVideo(v, now);
        fps?.detected(performance.now() - now);
        const lm = res.landmarks[0];
        const score = lm ? (res.handedness[0]?.[0]?.score ?? 0) : 0;
        onFrame({ landmarks: lm ? lm.map((p) => ({ x: p.x, y: p.y })) : null, time: now / 1000, aspect: v.videoWidth / v.videoHeight, score });
      }
      // Al ritmo dei frame del video quando il browser lo permette.
      if ('requestVideoFrameCallback' in v) (v as HTMLVideoElement & { requestVideoFrameCallback(cb: () => void): number }).requestVideoFrameCallback(step);
      else requestAnimationFrame(step);
    };
    step();
  }

  /** Spegne la webcam: track.stop() su tutte le tracce, il video si stacca. */
  stop(): void {
    this.running = false;
    this.loopId++;
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    this.stream = null;
    this.video.pause();
    this.video.srcObject = null;
  }
}

export class TrackerFailure extends Error {
  constructor(readonly reason: TrackerError) {
    super(reason);
  }
}

/**
 * Solo in sviluppo: misura ogni 2 s quanti frame arrivano dalla webcam e
 * quanti se ne riconoscono. Sotto DEV_MIN_FPS scrive in console la sorgente
 * video (nome, risoluzione e fps dichiarati), così si capisce se il limite è
 * la webcam (pochi frame in arrivo) o il riconoscimento (tempo per frame).
 */
class FpsWatch {
  private t0 = performance.now();
  private frames = 0;
  private detections = 0;
  private detectMs = 0;
  private lastWarn = -Infinity;

  constructor(private readonly stream: MediaStream | null) {}

  /** Una chiamata del ciclo (un frame del video, con requestVideoFrameCallback). */
  tick(): void {
    this.frames++;
    const now = performance.now();
    const dt = (now - this.t0) / 1000;
    if (dt < 2) return;
    const detFps = this.detections / dt;
    if (detFps < DEV_MIN_FPS && now - this.lastWarn > 10_000) {
      this.lastWarn = now;
      const track = this.stream?.getVideoTracks()[0];
      const set = track?.getSettings();
      console.warn(
        `[mano] riconoscimento a ${detFps.toFixed(1)} fps (sotto ${DEV_MIN_FPS}).` +
          ` Frame dal video: ${(this.frames / dt).toFixed(1)} fps · tempo per riconoscimento: ${(this.detectMs / Math.max(1, this.detections)).toFixed(1)} ms (${delegateUsed ?? '?'}).` +
          ` Sorgente: «${track?.label ?? '?'}» ${set?.width ?? '?'}×${set?.height ?? '?'} a ${set?.frameRate?.toFixed?.(1) ?? '?'} fps dichiarati.`,
      );
    }
    this.t0 = now;
    this.frames = this.detections = this.detectMs = 0;
  }

  detected(ms: number): void {
    this.detections++;
    this.detectMs += ms;
  }
}
