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
}

const BASE = `${import.meta.env.BASE_URL}mediapipe`;
let landmarker: Promise<HandLandmarker> | null = null;

/** Carica (una volta per sessione) il modulo, i wasm e il modello. GPU, con ripiego CPU. */
function loadLandmarker(): Promise<HandLandmarker> {
  landmarker ??= (async () => {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
    const options = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: `${BASE}/hand_landmarker.task`, delegate },
      runningMode: 'VIDEO' as const,
      numHands: 1,
      minHandDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    try {
      return await HandLandmarker.createFromOptions(fileset, options('GPU'));
    } catch {
      return await HandLandmarker.createFromOptions(fileset, options('CPU'));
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
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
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
    const step = () => {
      if (!this.running || id !== this.loopId) return;
      const v = this.video;
      if (v.readyState >= 2 && v.currentTime !== lastVideoTime && v.videoWidth > 0) {
        lastVideoTime = v.currentTime;
        const now = performance.now();
        const res = hl.detectForVideo(v, now);
        const lm = res.landmarks[0];
        onFrame({ landmarks: lm ? lm.map((p) => ({ x: p.x, y: p.y })) : null, time: now / 1000, aspect: v.videoWidth / v.videoHeight });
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
