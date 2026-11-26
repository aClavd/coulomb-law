import { toCm } from '../physics';
import { ScrollTrigger } from '../motion/motion';
import { chapterLabel, howLink } from '../chapters/common';
import { INITIAL_STATE, type SceneState } from '../scene/state';
import type { SceneHandle } from '../scene/scene';
import type { Director } from '../scene/director';
import { LAB, LAB_DEFAULT, clampCharge, distanceOf, moveCharge, setDistance, stepFree, type LabState } from './model';
import { rangeMarkup, showRange, type RangeKey } from '../ui/range';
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
  camYaw: cam.yaw,
  camPitch: cam.pitch,
  section: view === 'section' ? 1 : 0,
});

const range = (key: RangeKey, label: string, min: number, max: number, step: number) => rangeMarkup('lab', key, label, min, max, step);

const button = (key: string, text: string, pressed?: boolean) =>
  `<button type="button" class="btn-bracket lab-btn" data-lab="${key}"${pressed === undefined ? '' : ` aria-pressed="${pressed}"`}><span class="br"></span>${text}</button>`;

export const labMarkup = `
  <section class="chapter lab" data-scene-hold id="cap-04" data-chapter="04" data-chapter-name="Il laboratorio" aria-labelledby="c04-title">
    <div class="lab-enter" data-scene-span=".lab" data-scene-pinned=".lab-panel" data-scene='${JSON.stringify(toScene(LAB_DEFAULT, VIEWS['3d']))}'></div>
    <div class="lab-sticky">
      <div class="lab-stage" data-lab="stage" aria-hidden="true"></div>
      <div class="lab-panel">
        ${chapterLabel('04', 'Il laboratorio').replace(' data-label', '')}
        <h2 id="c04-title" data-title-words>Ora prova tu</h2>
        <p class="lab-hint">Trascina le cariche lungo l'asse. In 3D trascina il vuoto per girare attorno al campo.</p>
        <details class="lab-more">
          <summary>Più dettagli</summary>
          <p>Il campo è simmetrico attorno all'asse: la vista Sezione ne mostra una fetta, come la figura di un libro.</p>
          <p>Avvicinandole, la carica sulle sferette si sposta: verso l'altra se i segni sono opposti, dalla parte opposta se sono uguali (induzione).</p>
          <p>Qui la forza è istantanea: spostando una carica, l'altra la sente subito. In realtà arriva con il campo, alla velocità della luce, come nel capitolo 03.</p>
        </details>
        ${howLink('tar-semplificato', 'cosa è semplificato')}
        <div class="lab-controls">
          ${range('q1', 'q₁', -LAB.qMax, LAB.qMax, 0.1)}
          ${range('q2', 'q₂', -LAB.qMax, LAB.qMax, 0.1)}
          ${range('r', 'r', toCm(LAB.rMin), toCm(LAB.rMaxSlider), 0.5)}
        </div>
        <div class="lab-buttons">
          <div class="lab-views" role="group" aria-label="Vista">
            ${button('view-3d', '3D', true)}
            ${button('view-section', 'Sezione', false)}
          </div>
          ${button('free', 'Lascia libere', false)}
          ${button('reset', 'Ripristina')}
        </div>
        <p class="lab-status mono" data-lab="status" aria-live="polite"></p>
      </div>
    </div>
  </section>
`;

/** Quello che il cursore "carica di prova" deve sapere del laboratorio. */
export interface LabCursorApi {
  /** Carica sotto il punto (px CSS), con lo stesso criterio del trascinamento; null fuori dal laboratorio. */
  chargeAt(x: number, y: number): 1 | 2 | null;
  /** Carica che si sta trascinando, o null. */
  dragging(): 1 | 2 | null;
}

/** `onToggle`: chiamata quando il laboratorio si attiva o si disattiva (lo spazio libero cambia). */
export function initLab(root: HTMLElement, scene: SceneHandle, director: Director, onToggle?: () => void): LabCursorApi {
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

  /** Aggiorna slider e scena. `snap`: cariche e posizioni subito (niente animazione nei valori). */
  const push = (snap = true) => {
    syncControls();
    if (active) scene.setTarget(toScene(state, cam, view), snap);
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
    status.textContent = msg;
  };

  // ── Controlli ───────────────────────────────────────────────────────────
  inputs.q1.addEventListener('input', () => {
    state = { ...state, q1: clampCharge(Number(inputs.q1.value)) };
    push();
  });
  inputs.q2.addEventListener('input', () => {
    state = { ...state, q2: clampCharge(Number(inputs.q2.value)) };
    push();
  });
  inputs.r.addEventListener('input', () => {
    state = setDistance(state, Number(inputs.r.value) / 100);
    push();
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
    state = { ...state, v1: 0, v2: 0 };
    freeBtn.setAttribute('aria-pressed', String(on));
    if (on) {
      say(
        state.q1 === 0 || state.q2 === 0
          ? 'Una carica è nulla: nessuna forza, nessun moto.'
          : `Cariche libere: massa 10 g ciascuna, moto rallentato ${LAB.slowdown}×.`,
      );
      last = 0;
      loop();
    }
  };
  freeBtn.addEventListener('click', () => setFree(!free));

  $('reset').addEventListener('click', () => {
    setFree(false);
    state = { ...LAB_DEFAULT };
    setView('3d');
    say('');
  });

  // ── Moto libero ─────────────────────────────────────────────────────────
  let raf = 0;
  let last = 0;
  const loop = () => {
    if (raf) return;
    raf = requestAnimationFrame((t) => {
      raf = 0;
      if (!free || !active) return;
      const dt = last ? (t - last) / 1000 : 1 / 60;
      last = t;
      const hold = drag?.kind === 'charge' ? drag.which : 0;
      const { state: next, event } = stepFree(state, dt, hold);
      state = next;
      push();
      if (event === 'contact') {
        setFree(false);
        say('Le sferette sono arrivate a 4 cm: a questa distanza non sono più piccole rispetto a r, e la legge per cariche puntiformi non basta più. Premi Ripristina.');
        return;
      }
      loop();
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
    if (which) drag = { kind: 'charge', which };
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
      state = moveCharge(state, drag.which, x);
      push();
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
    if (mode) mode.textContent = on ? 'laboratorio' : 'tempo reale';
    if (on) push(false);
    else {
      drag = null;
      if (free) setFree(false);
    }
  };

  ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom bottom',
    onToggle: (self) => setActive(self.isActive),
  });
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
  }

  return {
    chargeAt: (x, y) => (active ? hit({ clientX: x, clientY: y }) : null),
    dragging: () => (active && drag?.kind === 'charge' ? drag.which : null),
  };
}
