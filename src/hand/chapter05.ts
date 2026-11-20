import { formatFixed, toCm } from '../physics';
import { ScrollTrigger } from '../motion/motion';
import { chapterLabel } from '../chapters/common';
import type { Rect } from '../scene/framing';
import type { SceneHandle } from '../scene/scene';
import type { Director } from '../scene/director';
import { INITIAL_STATE, type SceneState } from '../scene/state';
import { CALIBRATION, Calibrator, HandSignal, LM, R_RANGE, SampleGate, openness, opennessToR, type Calibration, type GateResult, type Landmark } from './gesture';
import { HandTracker, TrackerFailure, listCameras, type TrackerError } from './tracker';
import './hand.css';

/**
 * Capitolo 05 · Le tue mani (DESIGN.md §7).
 * Pollice e indice decidono r (4–50 cm), le cariche restano sugli slider.
 * Webcam solo con il pulsante, spenta (track.stop) quando si esce dalla
 * sezione; al rientro "Riaccendi la webcam". La calibrazione resta in memoria
 * per la sessione (solo in questa variabile, niente localStorage).
 */
let sessionCalibration: Calibration | null = null;
/** Webcam scelta nel menu (Mac, iPhone…), per la sessione: anche lei solo in una variabile. */
let sessionCamera: string | null = null;

const Q_MAX = 5;
/** Larghezza del video dell'HUD; l'altezza segue il rapporto d'aspetto della webcam. */
const HUD = { w: 240, h: 180, gap: 12 } as const;
/** Fondo scala della barra di calibrazione (apertura normalizzata). */
const BAR_MAX = 1.4;
/** Per quanti secondi l'HUD mostra "Riprova…" dopo una calibrazione non riuscita. */
const RETRY_SHOW = 3;
const RETRY_MSG = 'Riprova: apri e chiudi bene le dita';
/** Ossa della mano (coppie di landmark) per il disegno dell'HUD. */
const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
/** Centro della mano per il mirino: polso e basi delle dita. */
const PALM = [0, 5, 9, 13, 17];

interface HandState {
  q1: number;
  q2: number;
  r: number;
}
const DEFAULT: HandState = { q1: 2, q2: -2, r: 0.16 };

const toScene = (s: HandState): SceneState => ({
  ...INITIAL_STATE,
  q1: s.q1,
  q2: s.q2,
  x1: -s.r / 2,
  x2: s.r / 2,
  q2Visible: 1,
  forces: 1,
  reach: 1,
  dim: 0,
  frameRef: 0.16,
  pairMax: 0.6,
  // Vista frontale con la sola sezione: si legge bene r.
  camYaw: 0,
  camPitch: 0,
  section: 1,
});

const range = (key: string, label: string, min: number, max: number, step: number) => `
  <label class="lab-range">
    <span class="lab-range-name">${label}</span>
    <input type="range" min="${min}" max="${max}" step="${step}" data-hand="${key}" />
    <output data-hand="${key}-out"></output>
  </label>`;

export const chapter05Markup = `
  <section class="chapter lab hand" data-scene-hold id="cap-05" data-chapter="05" data-chapter-name="Le tue mani" aria-labelledby="c05-title">
    <div class="lab-enter" data-scene-span=".hand" data-scene-pinned=".lab-panel" data-scene='${JSON.stringify(toScene(DEFAULT))}'></div>
    <div class="lab-sticky">
      <div class="lab-panel">
        ${chapterLabel('05', 'Le tue mani').replace(' data-label', '')}
        <h2 id="c05-title" data-title-words>Le tue mani</h2>
        <p class="lab-hint mono">Apri e chiudi pollice e indice: r segue le tue dita, da 4 a 50 cm, e nel pannello F cambia come 1/r².</p>
        <p class="hand-privacy mono" data-hand="privacy">Il riconoscimento della mano avviene nel tuo browser: nessuna immagine lascia il computer.</p>
        <div class="lab-buttons hand-actions">
          <button type="button" class="btn-bracket lab-btn" data-hand="start"><span class="br"></span>Accendi la webcam</button>
          <button type="button" class="hand-link mono" data-hand="recal" hidden>Ricalibra</button>
          <label class="hand-camera mono" data-hand="camera-wrap" hidden><span>Webcam</span><select data-hand="camera"></select></label>
        </div>
        <p class="lab-status mono" data-hand="status" aria-live="polite"></p>
        <div class="lab-controls">
          ${range('q1', 'q₁', -Q_MAX, Q_MAX, 0.1)}
          ${range('q2', 'q₂', -Q_MAX, Q_MAX, 0.1)}
          ${range('r', 'r', toCm(R_RANGE.min), toCm(R_RANGE.max), 0.5)}
        </div>
      </div>
    </div>
  </section>
`;

export interface HandChapter {
  /** Spazio libero della scena: si riduce in basso quando il video dell'HUD è acceso. */
  adjustFreeArea(base: Rect): Rect;
}

export function initChapter05(root: HTMLElement, scene: SceneHandle, director: Director, onToggle?: () => void): HandChapter {
  const section = root.querySelector<HTMLElement>('#cap-05')!;
  const $ = <T extends HTMLElement>(k: string) => section.querySelector<T>(`[data-hand="${k}"]`)!;
  const inputs = { q1: $<HTMLInputElement>('q1'), q2: $<HTMLInputElement>('q2'), r: $<HTMLInputElement>('r') };
  const outs = { q1: $('q1-out'), q2: $('q2-out'), r: $('r-out') };
  const startBtn = $<HTMLButtonElement>('start');
  const recalBtn = $<HTMLButtonElement>('recal');
  const cameraWrap = $('camera-wrap');
  const cameraSel = $<HTMLSelectElement>('camera');
  let cameraCount = 0;
  const status = $('status');
  const privacy = $('privacy');
  const mode = document.querySelector<HTMLElement>('.readings [data-r="mode"]');

  // Riconoscimento della mano solo con mouse/trackpad e da 760 px in su.
  const capable = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches && window.innerWidth >= 760;
  const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');

  let state: HandState = { ...DEFAULT };
  let active = false;
  let started = false; // la webcam è stata accesa almeno una volta (testo del pulsante)
  let phase: 'off' | 'camera' | 'model' | 'calibrating' | 'tracking' = 'off';
  let lost = false;
  let lastOpen: number | null = null;
  const calibrator = new Calibrator();
  const gate = new SampleGate();
  let lastGate: GateResult | null = null;
  let lastScore = 0;
  let retryUntil = 0;
  let hudH: number = HUD.h;
  let signal = new HandSignal();

  // ── HUD: video, canvas della mano, linee verso le cariche ───────────────
  const tracker = new HandTracker();
  const hud = document.createElement('div');
  hud.className = 'hand-hud';
  hud.setAttribute('aria-hidden', 'true');
  hud.innerHTML = `<span class="hud-corner tl"></span><span class="hud-corner tr"></span><span class="hud-corner bl"></span><span class="hud-corner br"></span><canvas width="${HUD.w * 2}" height="${HUD.h * 2}"></canvas>` +
    // Barra di calibrazione: si riempie con l'apertura delle dita; le tacche segnano "chiuse" e "aperte".
    `<div class="hud-cal mono"><div class="hud-bar"><span class="hud-fill"></span>` +
    `<span class="hud-tick" style="left:${((CALIBRATION.closedMax / BAR_MAX) * 100).toFixed(1)}%"></span>` +
    `<span class="hud-tick" style="left:${((CALIBRATION.openMin / BAR_MAX) * 100).toFixed(1)}%"></span></div>` +
    `<div class="hud-cal-labels"><span data-c="closed">CHIUSE</span><span data-c="open" style="left:${((CALIBRATION.openMin / BAR_MAX) * 100).toFixed(1)}%">APERTE</span></div></div>` +
    `<p class="hud-line mono"></p>`;
  hud.prepend(tracker.video);
  document.body.appendChild(hud);
  const canvas = hud.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const hudLine = hud.querySelector<HTMLElement>('.hud-line')!;
  const barFill = hud.querySelector<HTMLElement>('.hud-fill')!;
  const labelClosed = hud.querySelector<HTMLElement>('[data-c="closed"]')!;
  const labelOpen = hud.querySelector<HTMLElement>('[data-c="open"]')!;
  const SVG = 'http://www.w3.org/2000/svg';
  const links = document.createElementNS(SVG, 'svg');
  links.classList.add('hand-links');
  links.setAttribute('aria-hidden', 'true');
  links.innerHTML = `<defs><clipPath id="hand-clip"><rect /></clipPath></defs><g clip-path="url(#hand-clip)"><line data-l="1" /><line data-l="2" /></g>`;
  document.body.appendChild(links);
  const clipRect = links.querySelector('rect')!;
  const line1 = links.querySelector<SVGLineElement>('[data-l="1"]')!;
  const line2 = links.querySelector<SVGLineElement>('[data-l="2"]')!;
  const hudOn = () => phase === 'calibrating' || phase === 'tracking' || phase === 'model';
  const reticle = { x: 0, y: 0, ok: false };

  const say = (msg: string) => {
    status.textContent = msg;
  };

  const push = (snap = true) => {
    syncControls();
    if (active) scene.setTarget(toScene(state), snap);
  };
  const syncControls = () => {
    if (document.activeElement !== inputs.q1) inputs.q1.value = String(state.q1);
    if (document.activeElement !== inputs.q2) inputs.q2.value = String(state.q2);
    if (document.activeElement !== inputs.r) inputs.r.value = String(toCm(state.r));
    outs.q1.textContent = `${formatFixed(state.q1, 1, true)} µC`;
    outs.q2.textContent = `${formatFixed(state.q2, 1, true)} µC`;
    outs.r.textContent = `${formatFixed(toCm(state.r), 1)} cm`;
    outs.q1.className = state.q1 > 0 ? 'pos' : state.q1 < 0 ? 'neg' : '';
    outs.q2.className = state.q2 > 0 ? 'pos' : state.q2 < 0 ? 'neg' : '';
    // Mentre la mano guida r, lo slider di r la segue ma non si usa.
    inputs.r.disabled = phase === 'tracking';
  };
  const setMode = () => {
    if (mode && active) mode.textContent = phase === 'tracking' && !lost ? 'mano' : 'manuale';
  };

  inputs.q1.addEventListener('input', () => {
    state = { ...state, q1: Math.round(Number(inputs.q1.value) * 10) / 10 };
    push();
  });
  inputs.q2.addEventListener('input', () => {
    state = { ...state, q2: Math.round(Number(inputs.q2.value) * 10) / 10 };
    push();
  });
  inputs.r.addEventListener('input', () => {
    state = { ...state, r: Number(inputs.r.value) / 100 };
    push();
  });

  // ── Fasi ─────────────────────────────────────────────────────────────────
  const setPhase = (p: typeof phase) => {
    phase = p;
    const wasOn = hud.classList.contains('is-on');
    hud.classList.toggle('is-on', hudOn());
    hud.classList.toggle('is-instant', reducedMq.matches);
    hud.classList.toggle('is-calibrating', phase === 'calibrating');
    links.style.display = phase === 'tracking' ? 'block' : 'none';
    recalBtn.hidden = !(sessionCalibration && (phase === 'tracking' || phase === 'calibrating'));
    startBtn.hidden = phase !== 'off';
    cameraWrap.hidden = !(cameraCount > 1 && (phase === 'calibrating' || phase === 'tracking'));
    syncControls();
    setMode();
    if (wasOn !== hudOn()) onToggle?.(); // lo spazio libero della scena cambia
  };

  const startCalibration = () => {
    calibrator.reset();
    gate.reset();
    retryUntil = 0;
    setPhase('calibrating');
    say('Calibrazione: apri e chiudi le dita due volte.');
  };

  const onFrame = (f: { landmarks: Landmark[] | null; time: number; aspect: number; score: number }) => {
    fitHud(f.aspect);
    const a = f.landmarks ? openness(f.landmarks, f.aspect) : null;
    lastOpen = a;
    lastScore = f.score;
    drawHand(f.landmarks);
    if (phase === 'calibrating') {
      // Solo i campioni buoni (mano stabile da 0,5 s, punteggio alto, tutta
      // nell'inquadratura, senza salti di dimensione) entrano nella calibrazione.
      const g = gate.check(f.landmarks, f.score, f.aspect, f.time);
      lastGate = g;
      if (g.value !== null) calibrator.add(g.value, f.time);
      updateBar(g, a);
      const p = Math.round(calibrator.progress() * 100);
      hudLine.textContent =
        f.time < retryUntil
          ? RETRY_MSG
          : g.verdict === 'nessuna mano'
            ? 'MOSTRA LA MANO'
            : g.verdict === 'punteggio basso' || g.verdict === 'fuori inquadratura'
              ? 'TUTTA LA MANO NELL\'INQUADRATURA'
              : g.verdict === 'in attesa'
                ? 'MANO VISTA · UN ATTIMO…'
                : `APRI E CHIUDI · ${p}%`;
      const res = calibrator.result();
      if (res?.ok) {
        sessionCalibration = res.cal;
        signal = new HandSignal();
        setPhase('tracking');
        say('Pronto: r segue le tue dita.');
      } else if (res && !res.ok) {
        // Non si salva: si riparte subito a raccogliere, con il messaggio per qualche secondo.
        if (import.meta.env.DEV) console.info(`[mano] calibrazione non salvata: ${res.error} · 5° perc. ${res.min.toFixed(2)}, 95° perc. ${res.max.toFixed(2)}`, calibrator.counts());
        retryUntil = f.time + RETRY_SHOW;
        hudLine.textContent = RETRY_MSG;
        say(`${RETRY_MSG}.`);
        calibrator.reset();
      }
      return;
    }
    if (phase !== 'tracking' || !sessionCalibration) return;
    const out = signal.update(a, f.time);
    if (out.lost !== lost) {
      lost = out.lost;
      setMode();
    }
    if (out.value !== null) {
      state = { ...state, r: opennessToR(out.value, sessionCalibration) };
      push();
    }
    hudLine.textContent = lost
      ? 'MANO PERSA · r CONGELATO'
      : `MANO · r ${formatFixed(toCm(state.r), 1)} cm · apertura ${out.value !== null ? formatFixed(out.value, 2) : '—'}`;
    updateLinks(f.landmarks);
  };

  /** Barra di calibrazione: piena con l'apertura letta, attenuata quando il campione non conta. */
  const updateBar = (g: GateResult, a: number | null) => {
    const v = g.value ?? (g.verdict === 'salto' || g.verdict === 'in attesa' ? a : null);
    barFill.style.transform = `scaleX(${v === null ? 0 : Math.min(1, v / BAR_MAX).toFixed(3)})`;
    hud.classList.toggle('is-reading', g.verdict === 'ok');
    const c = calibrator.counts();
    const done = (n: number) => n >= CALIBRATION.minEach;
    labelClosed.textContent = done(c.closed) ? 'CHIUSE · OK' : 'CHIUSE';
    labelOpen.textContent = done(c.open) ? 'APERTE · OK' : 'APERTE';
    labelClosed.classList.toggle('is-done', done(c.closed));
    labelOpen.classList.toggle('is-done', done(c.open));
  };

  /** L'HUD prende il rapporto d'aspetto della webcam (niente ritaglio: i punti restano sulla mano). */
  const fitHud = (aspect: number) => {
    if (!(aspect > 0)) return;
    const h = Math.round(HUD.w / aspect);
    if (h === hudH) return;
    hudH = h;
    hud.style.height = `${h}px`;
    canvas.height = h * 2;
    onToggle?.(); // lo spazio libero della scena dipende dall'altezza del video
  };

  /** Punto del landmark sullo schermo (video specchiato). */
  const toScreen = (p: Landmark) => {
    const r = hud.getBoundingClientRect();
    return { x: r.left + (1 - p.x) * HUD.w, y: r.top + p.y * hudH };
  };

  const drawHand = (lm: Landmark[] | null) => {
    const s = canvas.width / HUD.w;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!lm) {
      reticle.ok = false;
      return;
    }
    const X = (p: Landmark) => (1 - p.x) * canvas.width;
    const Y = (p: Landmark) => p.y * canvas.height;
    ctx.strokeStyle = 'rgba(200, 208, 224, 0.7)';
    ctx.lineWidth = s;
    ctx.beginPath();
    for (const [a, b] of BONES) {
      ctx.moveTo(X(lm[a]!), Y(lm[a]!));
      ctx.lineTo(X(lm[b]!), Y(lm[b]!));
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(233, 237, 245, 0.9)';
    for (const p of lm) {
      ctx.beginPath();
      ctx.arc(X(p), Y(p), 1.6 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Mirino sul palmo: insegue con lerp 0,35 (A17), subito con riduci movimento.
    const cx = PALM.reduce((t, i) => t + X(lm[i]!), 0) / PALM.length;
    const cy = PALM.reduce((t, i) => t + Y(lm[i]!), 0) / PALM.length;
    const k = reticle.ok && !reducedMq.matches ? 0.35 : 1;
    reticle.x += (cx - reticle.x) * k;
    reticle.y += (cy - reticle.y) * k;
    reticle.ok = true;
    const R = 11 * s;
    ctx.strokeStyle = 'rgba(200, 208, 224, 0.9)';
    ctx.beginPath();
    ctx.arc(reticle.x, reticle.y, R, 0, Math.PI * 2);
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
      ctx.moveTo(reticle.x + dx * R, reticle.y + dy * R);
      ctx.lineTo(reticle.x + dx * (R + 4 * s), reticle.y + dy * (R + 4 * s));
    }
    ctx.stroke();
    // Etichette di pollice e indice.
    ctx.fillStyle = 'rgba(200, 208, 224, 0.9)';
    ctx.font = `${12 * s}px "IBM Plex Mono", monospace`;
    ctx.fillText('POLLICE', X(lm[LM.thumbTip]!) + 6 * s, Y(lm[LM.thumbTip]!) - 6 * s);
    ctx.fillText('INDICE', X(lm[LM.indexTip]!) + 6 * s, Y(lm[LM.indexTip]!) - 6 * s);
  };

  /** Linee sottili: punta del pollice → carica 1, punta dell'indice → carica 2. */
  const updateLinks = (lm: Landmark[] | null) => {
    if (!lm || lost) {
      line1.style.display = line2.style.display = 'none';
      return;
    }
    for (const [line, tip, which] of [[line1, LM.thumbTip, 1], [line2, LM.indexTip, 2]] as const) {
      const a = toScreen(lm[tip]!);
      const b = scene.screenOf(which);
      const q = which === 1 ? state.q1 : state.q2;
      line.setAttribute('x1', a.x.toFixed(1));
      line.setAttribute('y1', a.y.toFixed(1));
      line.setAttribute('x2', b.x.toFixed(1));
      line.setAttribute('y2', b.y.toFixed(1));
      line.setAttribute('class', q > 0 ? 'pos' : q < 0 ? 'neg' : '');
      line.style.display = '';
    }
  };

  // ── Scelta della webcam ─────────────────────────────────────────────────
  /** Riempie il menu con le webcam collegate (i nomi ci sono solo dopo il permesso). */
  const refreshCameras = async () => {
    const cams = tracker.active ? await listCameras() : [];
    cameraCount = cams.length;
    const current = tracker.deviceId;
    cameraSel.replaceChildren(
      ...cams.map((c) => {
        const o = document.createElement('option');
        o.value = c.id;
        o.textContent = c.label;
        o.selected = c.id === current;
        return o;
      }),
    );
    setPhase(phase); // mostra o nasconde il menu
  };

  const failMessage = (reason: TrackerError) =>
    reason === 'denied'
      ? 'Webcam non autorizzata: usa gli slider. Puoi riprovare dalle impostazioni del browser.'
      : reason === 'busy'
        ? 'La webcam non si apre: forse la sta usando un\'altra app (FaceTime, Zoom…). Chiudila e riprova, oppure usa gli slider.'
        : reason === 'model'
          ? 'Il riconoscimento della mano non si è caricato: usa gli slider.'
          : 'Webcam non disponibile: usa gli slider.';

  cameraSel.addEventListener('change', async () => {
    const id = cameraSel.value;
    const label = cameraSel.selectedOptions[0]?.textContent ?? 'webcam';
    cameraSel.disabled = true;
    say(`Passo a «${label}»…`);
    try {
      await tracker.switchCamera(id);
      sessionCamera = id;
      // Nuova inquadratura: la calibrazione (un rapporto, non dipende dalla webcam) resta;
      // il filtro e la selezione dei campioni ripartono da capo.
      gate.reset();
      signal = new HandSignal();
      if (phase === 'calibrating') calibrator.reset();
      say(`Webcam: «${label}».`);
    } catch (e) {
      say(failMessage(e instanceof TrackerFailure ? e.reason : 'nocamera'));
    }
    cameraSel.disabled = false;
    await refreshCameras();
  });
  navigator.mediaDevices?.addEventListener?.('devicechange', () => {
    if (tracker.active) void refreshCameras();
  });
  tracker.onEnded = () => {
    stopAll();
    say('La webcam si è scollegata: riaccendila (si apre quella disponibile) o usa gli slider.');
  };

  startBtn.addEventListener('click', async () => {
    if (!capable()) return;
    started = true;
    try {
      await tracker.start(
        (stage) => {
          if (stage === 'camera') {
            setPhase('camera');
            say('Accendo la webcam…');
          } else if (stage === 'model') {
            fitHud(tracker.video.videoWidth / tracker.video.videoHeight);
            setPhase('model');
            say('Carico il riconoscimento della mano (dal sito, non da internet)…');
          } else if (sessionCalibration) {
            signal = new HandSignal();
            setPhase('tracking');
            say('Calibrazione già fatta in questa sessione. "Ricalibra" per rifarla.');
          } else startCalibration();
        },
        onFrame,
        sessionCamera,
      );
      if (tracker.active) await refreshCameras();
      if (!active) tracker.stop(); // uscita dalla sezione mentre si accendeva
    } catch (e) {
      tracker.stop();
      setPhase('off');
      say(failMessage(e instanceof TrackerFailure ? e.reason : 'nocamera'));
    }
    startBtn.lastChild!.textContent = 'Riaccendi la webcam';
  });

  recalBtn.addEventListener('click', () => {
    sessionCalibration = null;
    if (tracker.active) startCalibration();
  });

  // ── Attivazione: la sezione riempie lo schermo ──────────────────────────
  const stopAll = () => {
    tracker.stop();
    lost = false;
    setPhase('off');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (started) startBtn.lastChild!.textContent = 'Riaccendi la webcam';
  };
  const setActive = (on: boolean) => {
    if (on === active) return;
    active = on;
    section.classList.toggle('is-active', on);
    director.pause(on);
    scene.setInteractive(on);
    if (on) {
      push(false);
      setMode();
    } else {
      stopAll(); // la webcam si spegne sempre uscendo dalla sezione
      if (mode) mode.textContent = 'tempo reale';
    }
    onToggle?.();
  };
  ScrollTrigger.create({ trigger: section, start: 'top top', end: 'bottom bottom', onToggle: (self) => setActive(self.isActive) });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && tracker.active) stopAll();
  });

  // Su touch o schermi piccoli niente riconoscimento: messaggio e slider.
  const applyCapability = () => {
    const ok = capable();
    startBtn.hidden = !ok || phase !== 'off';
    privacy.textContent = ok
      ? 'Il riconoscimento della mano avviene nel tuo browser: nessuna immagine lascia il computer.'
      : 'Su questo dispositivo il riconoscimento della mano è disattivato: usa gli slider.';
  };
  applyCapability();
  window.addEventListener('resize', applyCapability);
  syncControls();

  if (import.meta.env.DEV) {
    Object.assign(window, {
      // Solo per le verifiche automatiche: un frame finto come se arrivasse dalla webcam.
      __handInject: (f: { landmarks: Landmark[] | null; time: number; aspect: number; score: number }) => onFrame(f),
      __handDebug: () => ({
        phase,
        active,
        lost,
        open: lastOpen,
        calibrated: !!sessionCalibration,
        tracks: (tracker.video.srcObject as MediaStream | null)?.getTracks().map((t) => t.readyState) ?? [],
        button: startBtn.hidden ? null : startBtn.textContent?.trim(),
        status: status.textContent,
        hud: hud.getBoundingClientRect().toJSON(),
        video: { w: tracker.video.videoWidth, h: tracker.video.videoHeight },
        score: lastScore,
        gate: lastGate?.verdict ?? null,
        calibration: { progress: calibrator.progress(), ...calibrator.counts() },
        hudLine: hudLine.textContent,
        cameras: [...cameraSel.options].map((o) => ({ label: o.textContent, selected: o.selected })),
        cameraMenu: !cameraWrap.hidden,
        deviceId: tracker.deviceId,
      }),
    });
  }

  return {
    adjustFreeArea(base) {
      clipRect.setAttribute('x', String(base.left));
      clipRect.setAttribute('y', String(base.top));
      clipRect.setAttribute('width', String(Math.max(0, base.right - base.left)));
      clipRect.setAttribute('height', String(Math.max(0, base.bottom - base.top)));
      // Il video sta in basso a sinistra dello spazio libero.
      hud.style.left = `${base.left}px`;
      hud.style.top = `${base.bottom - hudH}px`;
      if (!active || !hudOn()) return base;
      return { ...base, bottom: base.bottom - hudH - HUD.gap };
    },
  };
}
