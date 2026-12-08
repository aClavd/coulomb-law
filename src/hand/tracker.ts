import type { HandLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark } from './gesture';
import { M, fmt } from '../i18n';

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

export type TrackerError = 'denied' | 'nocamera' | 'busy' | 'model' | 'unsupported';

/** Una webcam disponibile (il nome c'è solo dopo il permesso). */
export interface Camera {
  id: string;
  label: string;
}

/** Webcam collegate (Mac, iPhone come Camera di Continuità, esterne). */
export async function listCameras(): Promise<Camera[]> {
  const all = (await navigator.mediaDevices?.enumerateDevices?.()) ?? [];
  return all
    .filter((d) => d.kind === 'videoinput' && d.deviceId)
    .map((d, i) => ({ id: d.deviceId, label: d.label || fmt(M.hand.cameraN, { n: i + 1 }) }));
}

const videoConstraints = (deviceId?: string | null): MediaTrackConstraints => ({
  // ideal, non exact: se la webcam non li ha, il browser sceglie il più vicino.
  ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 30 },
});

/** Errore di getUserMedia → motivo per il messaggio. */
function reasonOf(e: unknown): TrackerError {
  const name = (e as DOMException)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  // NotReadableError: la webcam c'è ma non si apre (di solito la usa un'altra app).
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'nocamera';
}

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
    const t0 = performance.now();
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
      if (import.meta.env.DEV) console.info(`[mano] modello pronto in ${Math.round(performance.now() - t0)} ms · delegato GPU`);
      return hl;
    } catch (e) {
      if (import.meta.env.DEV) console.warn('[mano] delegato GPU non disponibile, ripiego sulla CPU:', e);
      const hl = await HandLandmarker.createFromOptions(fileset, options('CPU'));
      delegateUsed = 'CPU';
      if (import.meta.env.DEV) console.info(`[mano] modello pronto in ${Math.round(performance.now() - t0)} ms · delegato CPU`);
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
  /** Chiamata se la webcam si scollega da sola (iPhone che si allontana, cavo staccato). */
  onEnded: (() => void) | null = null;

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
  async start(onStage: (stage: 'camera' | 'model' | 'running') => void, onFrame: (f: HandFrame) => void, deviceId?: string | null): Promise<void> {
    if (this.running) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new TrackerFailure('unsupported');
    onStage('camera');
    try {
      this.attach(await this.open(deviceId));
    } catch (e) {
      // La webcam scelta prima non c'è più (iPhone lontano): si riprova con quella predefinita.
      if (!deviceId || reasonOf(e) === 'denied') throw new TrackerFailure(reasonOf(e));
      try {
        this.attach(await this.open(null));
      } catch (e2) {
        throw new TrackerFailure(reasonOf(e2));
      }
    }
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
    const fps = import.meta.env.DEV ? new FpsWatch(() => this.stream) : null;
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

  /** Id della webcam in uso. */
  get deviceId(): string | null {
    return this.stream?.getVideoTracks()[0]?.getSettings().deviceId ?? null;
  }

  /**
   * Passa a un'altra webcam senza fermare il riconoscimento: apre la nuova,
   * poi spegne la vecchia (track.stop). Se la nuova non si apre, resta la vecchia.
   */
  async switchCamera(deviceId: string): Promise<void> {
    if (!this.stream) return;
    let next: MediaStream;
    try {
      next = await this.open(deviceId);
    } catch (e) {
      throw new TrackerFailure(reasonOf(e));
    }
    if (!this.stream) {
      // Spenta mentre si apriva la nuova (uscita dalla sezione).
      for (const t of next.getTracks()) t.stop();
      return;
    }
    const old = this.stream;
    this.attach(next);
    for (const t of old.getTracks()) t.stop();
    await this.video.play().catch(() => undefined);
  }

  private open(deviceId?: string | null): Promise<MediaStream> {
    return navigator.mediaDevices.getUserMedia({ video: videoConstraints(deviceId), audio: false });
  }

  private attach(stream: MediaStream): void {
    this.stream = stream;
    this.video.srcObject = stream;
    for (const t of stream.getVideoTracks()) {
      t.addEventListener('ended', () => {
        // Solo se è ancora la traccia in uso (non quella appena sostituita).
        if (this.stream === stream) this.onEnded?.();
      });
    }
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

  constructor(private readonly stream: () => MediaStream | null) {}

  /** Una chiamata del ciclo (un frame del video, con requestVideoFrameCallback). */
  tick(): void {
    this.frames++;
    const now = performance.now();
    const dt = (now - this.t0) / 1000;
    if (dt < 2) return;
    const detFps = this.detections / dt;
    if (detFps < DEV_MIN_FPS && now - this.lastWarn > 10_000) {
      this.lastWarn = now;
      const track = this.stream()?.getVideoTracks()[0];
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
