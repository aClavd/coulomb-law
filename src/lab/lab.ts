import { formatFixed, toCm } from '../physics';
import { MEDIA, ScrollTrigger } from '../motion/motion';
import { chapterLabel, howLink } from '../chapters/common';
import { INITIAL_STATE, type SceneState } from '../scene/state';
import type { SceneHandle } from '../scene/scene';
import type { Director } from '../scene/director';
import {
  LAB,
  LAB_DEFAULT,
  chase,
  clampCharge,
  coulombForceFn,
  distanceOf,
  moveAt,
  moveCharge,
  planMove,
  setDistance,
  stepFree,
  touch,
  type ForceFn,
  type LabState,
  type PlannedMove,
} from './model';
import { LabWave } from './wave';
import { LOOK } from '../scene/look';
import { rangeMarkup, showRange, type RangeKey } from '../ui/range';
import { LANG, M, fmt } from '../i18n';
import './lab.css';

/**
 * Capitolo 04 · Il laboratorio. Quando la sezione riempie lo schermo la scena
 * smette di seguire lo scroll e la guidano i controlli: cariche trascinabili
 * sull'asse, slider q₁/q₂/r, vista spazio (orbita) o piano (dall'alto), moto
 * libero. Niente parallax né stagger qui dentro (regola di CLAUDE.md).
 */
/**
 * Due viste davvero diverse. Il campo ha simmetria assiale attorno all'asse
 * delle cariche: guardarlo perpendicolarmente all'asse da qualunque angolo dà
 * la stessa immagine, quindi
 * - "3D" parte di sbieco (la tridimensionalità si vede subito) e si gira
 *   trascinando il vuoto;
 * - "Sezione" guarda di fronte, senza orbita, e mostra solo le linee nel
 *   piano z = 0 (`section` = 1), come una figura di un libro di testo.
 */
type View = '3d' | 'section';
const VIEWS: Record<View, { yaw: number; pitch: number }> = {
  '3d': { yaw: 35, pitch: 25 },
  section: { yaw: 0, pitch: 0 },
};

const toScene = (s: LabState, cam: { yaw: number; pitch: number }, view: View = '3d'): SceneState => ({
  ...INITIAL_STATE,
  q1: s.q1,
  q2: s.q2,
  x1: s.x1,
  x2: s.x2,
  q2Visible: 1,
  forces: 1,
  reach: 1,
  dim: 0,
  // Inquadratura: coppia di riferimento più stretta e tetto più alto che nei
  // capitoli, quindi cariche più grandi. Si allarga se le cariche si allontanano.
  frameRef: 0.16,
  pairMax: 0.6,
  // La camera segue le cariche solo sul banco: nel moto libero possono uscire dalla vista.
  frameBox: LAB.xMax,
  camYaw: cam.yaw,
  camPitch: cam.pitch,
  section: view === 'section' ? 1 : 0,
});

const range = (key: RangeKey, label: string, min: number, max: number, step: number) => rangeMarkup('lab', key, label, min, max, step);

const button = (key: string, text: string, pressed?: boolean) =>
  `<button type="button" class="btn-bracket lab-btn" data-lab="${key}"${pressed === undefined ? '' : ` aria-pressed="${pressed}"`}><span class="br"></span>${text}</button>`;

/** Testi del pannello: etichetta, titolo, invito, «Più dettagli» e rimando alla Taratura. */
const labTexts = `
        ${chapterLabel('04', M.lab.name).replace(' data-label', '')}
        <h2 id="c04-title" data-title-words>${M.lab.title}</h2>
        <p class="lab-hint">${M.lab.hint}</p>
        <details class="lab-more" id="lab-more">
          <summary>${M.lab.more}</summary>
          <p>${M.lab.more1}</p>
          <p>${M.lab.more2}</p>
          <p>${M.lab.more3}</p>
        </details>
        ${howLink('tar-semplificato', M.lab.howWhat)}`;

/**
 * Il capitolo 04. `only` (`?anteprima=laboratorio`): senza testi visibili (titolo solo per i
 * lettori di schermo, messaggi di stato nascosti ma letti), per il laboratorio da solo.
 */
const labSection = (only: boolean) => `
  <section class="chapter lab" data-scene-hold id="cap-04" data-chapter="04" data-chapter-name="${M.lab.name}" aria-labelledby="c04-title">
    <div class="lab-enter" data-scene-span=".lab" data-scene-pinned=".lab-panel" data-scene='${JSON.stringify(toScene(LAB_DEFAULT, VIEWS['3d']))}'></div>
    <div class="lab-sticky">
      <div class="lab-stage" data-lab="stage" aria-hidden="true"></div>
      <div class="lab-panel">${only ? `
        <h2 id="c04-title" class="sr-only">${M.lab.title}</h2>` : labTexts}
        <div class="lab-controls">
          ${range('q1', 'q₁', -LAB.qMax, LAB.qMax, 0.1)}
          ${range('q2', 'q₂', -LAB.qMax, LAB.qMax, 0.1)}
          ${range('r', 'r', toCm(LAB.rMin), toCm(LAB.rMaxSlider), 0.5)}
        </div>
        <div class="lab-buttons">
          <div class="lab-views" role="group" aria-label="${M.lab.viewGroup}">
            ${button('view-3d', M.lab.view3d, true)}
            ${button('view-section', M.lab.viewSection, false)}
          </div>
          ${button('free', M.lab.free, false)}
          ${button('reset', M.lab.reset)}
        </div>
        <p class="lab-status mono${only ? ' sr-only' : ''}" data-lab="status" aria-live="polite"></p>
      </div>
    </div>
  </section>
`;

export const labMarkup = labSection(false);
/** Solo il laboratorio, senza testi visibili (`?anteprima=laboratorio`, preview.ts). */
export const labOnlyMarkup = labSection(true);

/** Quello che il cursore "carica di prova" deve sapere del laboratorio. */
export interface LabCursorApi {
  /** Carica sotto il punto (px CSS), con lo stesso criterio del trascinamento; null fuori dal laboratorio. */
  chargeAt(x: number, y: number): 1 | 2 | null;
  /** Carica che si sta trascinando, o null. */
  dragging(): 1 | 2 | null;
}

/**
 * `onToggle`: chiamata quando il laboratorio si attiva o si disattiva (lo spazio libero cambia).
 * `always` (laboratorio da solo): attivo da subito e per sempre, senza scroll, con la scena già nel suo stato.
 */
export function initLab(
  root: HTMLElement,
  scene: SceneHandle,
  director: Director,
  onToggle?: () => void,
  { always = false }: { always?: boolean } = {},
): LabCursorApi {
  const section = root.querySelector<HTMLElement>('#cap-04')!;
  const $ = <T extends HTMLElement>(k: string) => section.querySelector<T>(`[data-lab="${k}"]`)!;
  const stage = $('stage');
  const inputs = { q1: $<HTMLInputElement>('q1'), q2: $<HTMLInputElement>('q2'), r: $<HTMLInputElement>('r') };
  const outs = { q1: $('q1-out'), q2: $('q2-out'), r: $('r-out') };
  const viewBtns = { '3d': $('view-3d'), section: $('view-section') };
  const freeBtn = $('free');
  const status = $('status');
  const mode = document.querySelector<HTMLElement>('.readings [data-r="mode"]');

  let state: LabState = { ...LAB_DEFAULT };
  let view: View = '3d';
  const cam = { ...VIEWS['3d'] };
  let active = false;
  let free = false;
  let drag: { kind: 'charge'; which: 1 | 2 } | { kind: 'orbit'; x: number; y: number } | null = null;

  // ── Onda (lab/wave.ts) ──────────────────────────────────────────────────
  // Tempo mostrato: il moto libero è rallentato di LAB.slowdown e anche la luce
  // (c′ del laboratorio, LOOK.wave.lab). Con riduci movimento niente onda:
  // spostamenti immediati e forze di Coulomb istantanee.
  const WAVE = LOOK.wave.lab;
  /** Velocità massima di trascinamento e spostamenti: 0,8·c′, così l'onda si vede. */
  const V_MAX = WAVE.maxSpeed * WAVE.c;
  /** Accelerazione massima del trascinamento (m/s²): da ferma a V_MAX in ~0,2 s. */
  const A_MAX = 1.5;
  const reducedMQ = window.matchMedia(MEDIA.reduce);
  const wave = new LabWave(WAVE.c, WAVE.maxSpeed);
  let clock = 0;
  /** Spostamenti pianificati (slider r, Ripristina), uno per carica. */
  const plans: [PlannedMove | null, PlannedMove | null] = [null, null];
  /** Dove il puntatore vuole la carica trascinata (m). */
  let dragGoal = 0;
  let waveOn = false;
  let fast = false;
  let forcesNow: [number, number] = [0, 0];
  /** Sferette a contatto: la carica si divide una volta sola, finché non si separano di nuovo. */
  let touching = false;
  const resetBtn = $('reset');
  /** Fuori dal banco (cariche volate via): Ripristina e slider r le rimettono a posto subito. */
  const offBench = () => Math.abs(state.x1) > LAB.xMax + 1e-9 || Math.abs(state.x2) > LAB.xMax + 1e-9;

  /** Forze per la dinamica: dal campo con il ritardo; con riduci movimento Coulomb istantaneo. */
  const forceFn = (): ForceFn => (reducedMQ.matches ? coulombForceFn(state) : (x1, x2, t) => wave.forces(state.q1, state.q2, x1, x2, t));

  /** Aggiorna slider e scena. `snap`: cariche e posizioni subito (niente animazione nei valori). */
  const push = (snap = true) => {
    syncControls();
    if (!active) return;
    const f = forceFn()(state.x1, state.x2, clock);
    forcesNow = [f[0], f[1]];
    scene.setLabWave(
      reducedMQ.matches ? null : { trajs: wave.trajs, t: clock, c: wave.c, c0: WAVE.c, active: waveOn, f: forcesNow },
    );
    scene.setTarget(toScene(state, cam, view), snap);
  };

  const syncControls = () => {
    const r = distanceOf(state);
    if (document.activeElement !== inputs.q1) inputs.q1.value = String(state.q1);
    if (document.activeElement !== inputs.q2) inputs.q2.value = String(state.q2);
    if (document.activeElement !== inputs.r) inputs.r.value = String(toCm(r));
    showRange(inputs.q1, outs.q1, 'q1', state.q1);
    showRange(inputs.q2, outs.q2, 'q2', state.q2);
    showRange(inputs.r, outs.r, 'r', toCm(r));
  };

  const say = (msg: string) => {
    if (status.textContent !== msg) status.textContent = msg;
  };

  /** Porta le cariche in x1, x2: subito con riduci movimento, altrimenti con uno spostamento (onda). */
  const moveTo = (x1: number, x2: number) => {
    if (reducedMQ.matches || offBench()) {
      // Da lontano (fuori dalla vista) niente viaggio di ritorno: subito, e la storia riparte.
      state = { ...state, x1, x2, v1: 0, v2: 0 };
      plans[0] = plans[1] = null;
      wave.reset(clock, x1, x2);
      waveOn = false;
      push();
      loop();
      return;
    }
    plans[0] = Math.abs(x1 - state.x1) > 1e-9 || state.v1 ? planMove(state.x1, state.v1, x1, clock, WAVE.duration, V_MAX) : null;
    plans[1] = Math.abs(x2 - state.x2) > 1e-9 || state.v2 ? planMove(state.x2, state.v2, x2, clock, WAVE.duration, V_MAX) : null;
    loop();
  };

  // ── Controlli ───────────────────────────────────────────────────────────
  // Cambi di valore: subito (niente onda, violerebbe Gauss), con l'impulso della scena.
  inputs.q1.addEventListener('input', () => {
    state = { ...state, q1: clampCharge(Number(inputs.q1.value)) };
    push();
    loop();
  });
  inputs.q2.addEventListener('input', () => {
    state = { ...state, q2: clampCharge(Number(inputs.q2.value)) };
    push();
    loop();
  });
  inputs.r.addEventListener('input', () => {
    const t = setDistance(state, Number(inputs.r.value) / 100);
    moveTo(t.x1, t.x2);
  });

  const setView = (v: View) => {
    view = v;
    Object.assign(cam, VIEWS[v]);
    viewBtns['3d'].setAttribute('aria-pressed', String(v === '3d'));
    viewBtns.section.setAttribute('aria-pressed', String(v === 'section'));
    stage.dataset.view = v;
    push(false);
  };
  viewBtns['3d'].addEventListener('click', () => setView('3d'));
  viewBtns.section.addEventListener('click', () => setView('section'));

  // Inquadratura durante il trascinamento: la camera si riadatta a ogni
  // movimento, quindi la carica trascinata non esce mai dallo spazio libero.
  // Se il cursore va oltre il bordo, la carica si allontana e la camera si
  // allarga; tornando dentro, la camera si stringe di nuovo (fino a 16 cm).

  const setFree = (on: boolean) => {
    free = on;
    fast = false;
    if (!plans[0]) state = { ...state, v1: 0 };
    if (!plans[1]) state = { ...state, v2: 0 };
    freeBtn.setAttribute('aria-pressed', String(on));
    if (on) {
      say(
        state.q1 === 0 || state.q2 === 0
          ? M.lab.msgNull
          : fmt(M.lab.msgFree, { slowdown: LAB.slowdown }),
      );
      loop();
    }
  };
  freeBtn.addEventListener('click', () => setFree(!free));

  resetBtn.addEventListener('click', () => {
    resetBtn.classList.remove('is-suggested');
    setFree(false);
    state = { ...state, q1: LAB_DEFAULT.q1, q2: LAB_DEFAULT.q2 };
    moveTo(LAB_DEFAULT.x1, LAB_DEFAULT.x2);
    setView('3d');
    say('');
  });

  // ── Un frame del laboratorio ────────────────────────────────────────────
  // Muove le cariche (trascinamento, spostamenti, moto libero), registra la
  // storia per l'onda e passa alla scena posizioni, onda e forze.
  const tick = (dt: number): boolean => {
    const reduced = reducedMQ.matches;
    clock += dt;
    let hold: 0 | 1 | 2 = 0;
    const dragged = drag?.kind === 'charge' ? drag.which : 0;
    for (const which of [1, 2] as const) {
      const i = which - 1;
      const key = which === 1 ? 'x1' : 'x2';
      const vkey = which === 1 ? 'v1' : 'v2';
      if (dragged === which) {
        plans[i] = null;
        if (!reduced) {
          // Il punto voluto, mai oltre la distanza minima dall'altra carica.
          const g = which === 1 ? Math.min(dragGoal, state.x2 - LAB.rMin) : Math.max(dragGoal, state.x1 + LAB.rMin);
          const n = chase(state[key], state[vkey], g, dt, V_MAX, A_MAX);
          state = { ...state, [key]: n.x, [vkey]: n.v };
        }
        hold = which;
      } else if (plans[i]) {
        const n = moveAt(plans[i]!, clock);
        state = { ...state, [key]: n.x, [vkey]: n.v };
        if (clock >= plans[i]!.t0 + plans[i]!.T) plans[i] = null;
        hold = hold ? hold : which;
      }
    }
    const driven = (dragged ? 1 : 0) + plans.filter(Boolean).length;
    if (free && driven < 2 && state.q1 !== 0 && state.q2 !== 0) {
      const before = state;
      const { state: next, event } = stepFree(state, dt, forceFn(), clock - dt, hold);
      state = next;
      if (event === 'contact' && !touching) touched(before);
    } else if (!free) {
      if (dragged !== 1 && !plans[0]) state = { ...state, v1: 0 };
      if (dragged !== 2 && !plans[1]) state = { ...state, v2: 0 };
    }
    // Contatto anche trascinando o con lo slider r a 4 cm (nel moto libero lo trova stepFree).
    const r = state.x2 - state.x1;
    if (!touching && r <= LAB.rMin + 1e-9) {
      const before = state;
      state = touch(state, hold);
      plans[0] = plans[1] = null;
      touched(before);
    } else if (touching && r > LAB.rMin + 5e-4) touching = false;
    // Volate via: tutte e due fuori dalla vista, la simulazione si ferma (nel vuoto niente le fermerebbe).
    if (free && outOfView(1) && outOfView(2)) {
      setFree(false);
      say(M.lab.msgAway);
      resetBtn.classList.add('is-suggested');
    }
    // Storia per l'onda.
    if (reduced) {
      wave.reset(clock, state.x1, state.x2);
      waveOn = false;
      fast = false;
    } else {
      wave.record(clock, state.x1, state.v1, state.x2, state.v2);
      const r = wave.update(clock, dt, scene.waveReach());
      waveOn = r.active;
      if (free && r.fast && !fast) say(M.lab.msgFast);
      fast = free && r.fast;
    }
    push();
    // Si continua finché qualcosa si muove o un'onda è ancora in viaggio.
    return free || dragged !== 0 || plans.some(Boolean) || waveOn || wave.c > WAVE.c * 1.0001;
  };

  /** Messaggio del contatto: la carica si è divisa (cambio di valore immediato, niente onda). */
  const touched = (before: LabState) => {
    touching = true;
    // Cambio di valore: niente onda (violerebbe Gauss) né radiazione dell'urto. Il campo è subito
    // quello delle cariche nuove: la storia riparte da qui, ferme dove sono.
    wave.reset(clock, state.x1, state.x2);
    const uC = (q: number) => `${formatFixed(LANG, q, Math.abs(q * 10 - Math.round(q * 10)) > 1e-6 ? 2 : 1, true)}\u00a0µC`;
    say(
      before.q1 === before.q2
        ? M.lab.msgTouchSame
        : state.q1 === 0
          ? M.lab.msgTouchZero
          : fmt(M.lab.msgTouchSplit, { q: uC(state.q1) }),
    );
  };

  /** Carica fuori dalla vista, con 40 px di margine oltre il bordo della finestra. */
  const outOfView = (which: 1 | 2) => {
    const p = scene.screenOf(which);
    const m = 40 + p.radius;
    return p.x < -m || p.x > window.innerWidth + m || p.y < -m || p.y > window.innerHeight + m;
  };

  let raf = 0;
  let last = 0;
  const loop = () => {
    if (raf || !active) return;
    raf = requestAnimationFrame(function frame(t) {
      const dt = last ? Math.min(0.05, Math.max(0, (t - last) / 1000)) : 1 / 60;
      last = t;
      raf = 0;
      if (!active) return;
      if (tick(dt)) raf = requestAnimationFrame(frame);
      else last = 0;
    });
  };

  // ── Trascinamento e orbita sulla scena ──────────────────────────────────
  const hit = (e: { clientX: number; clientY: number }): 1 | 2 | null => {
    let best: 1 | 2 | null = null;
    let bestD = Infinity;
    for (const which of [1, 2] as const) {
      const p = scene.screenOf(which);
      const d = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      if (d < Math.max(26, p.radius + 12) && d < bestD) {
        best = which;
        bestD = d;
      }
    }
    return best;
  };

  stage.addEventListener('pointerdown', (e) => {
    if (!active || e.button !== 0) return;
    const which = hit(e);
    if (which) {
      drag = { kind: 'charge', which };
      dragGoal = which === 1 ? state.x1 : state.x2;
      loop();
    }
    else if (view === '3d') drag = { kind: 'orbit', x: e.clientX, y: e.clientY };
    else return;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('is-dragging');
    e.preventDefault();
  });

  stage.addEventListener('pointermove', (e) => {
    if (!active) return;
    if (!drag) {
      stage.style.cursor = hit(e) ? 'grab' : view === '3d' ? 'move' : '';
      return;
    }
    if (drag.kind === 'charge') {
      const x = scene.axisFromScreen(e.clientX, e.clientY);
      if (x === null) return;
      // Entro il banco e non oltre l'altra carica; con l'onda la carica insegue il punto (tick).
      const m = moveCharge(state, drag.which, x);
      dragGoal = drag.which === 1 ? m.x1 : m.x2;
      if (reducedMQ.matches) {
        state = m;
        push();
      }
      loop();
    } else {
      cam.yaw -= (e.clientX - drag.x) * 0.3;
      cam.pitch = Math.max(-60, Math.min(80, cam.pitch + (e.clientY - drag.y) * 0.3));
      drag.x = e.clientX;
      drag.y = e.clientY;
      push(false);
    }
  });

  const endDrag = (e: PointerEvent) => {
    if (!drag) return;
    drag = null;
    stage.classList.remove('is-dragging');
    if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  // ── Attivazione: la sezione riempie lo schermo ──────────────────────────
  const setActive = (on: boolean) => {
    if (on === active) return;
    active = on;
    section.classList.toggle('is-active', on);
    onToggle?.();
    director.pause(on);
    scene.setInteractive(on);
    if (mode) mode.textContent = on ? M.readings.modeLab : M.readings.modeLive;
    if (on) {
      // La storia riparte: cariche ferme dove sono (campo di Coulomb).
      plans[0] = plans[1] = null;
      state = { ...state, v1: 0, v2: 0 };
      wave.reset(clock, state.x1, state.x2);
      waveOn = false;
      push(false);
    } else {
      drag = null;
      if (free) setFree(false);
      plans[0] = plans[1] = null;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      scene.setLabWave(null);
    }
  };

  if (always) {
    setActive(true);
    push(true);
  } else {
    ScrollTrigger.create({
      trigger: section,
      start: 'top top',
      end: 'bottom bottom',
      onToggle: (self) => setActive(self.isActive),
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && free) setFree(false);
  });

  stage.dataset.view = view;
  syncControls();

  if (import.meta.env.DEV) {
    // Solo in sviluppo: posizione delle cariche sullo schermo, per i test automatici.
    (window as unknown as { __labDebug: () => unknown }).__labDebug = () => {
      const a = scene.screenOf(1);
      const b = scene.screenOf(2);
      return { c1: [a.x, a.y], c2: [b.x, b.y], r: [a.radius, b.radius] };
    };
    // Stato del laboratorio e dell'onda: posizioni, velocità, orologio, c′ efficace, forze, messaggio.
    (window as unknown as { __labWave: () => unknown }).__labWave = () => ({
      ...state,
      clock,
      c: wave.c,
      c0: WAVE.c,
      waveOn,
      fast,
      free,
      f: forcesNow,
      plans: plans.map(Boolean),
      samples: wave.size,
      status: status.textContent,
      running: raf !== 0,
    });
  }

  return {
    chargeAt: (x, y) => (active ? hit({ clientX: x, clientY: y }) : null),
    dragging: () => (active && drag?.kind === 'charge' ? drag.which : null),
  };
}
