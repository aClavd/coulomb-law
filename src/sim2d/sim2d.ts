import {
  type Body,
  type Charge,
  type Vec3,
  R_MIN,
  coulombForces,
  formatFixed,
  formatSci,
  fromMicroCoulomb,
  logScale,
  stepVerlet,
  toCm,
  traceFieldLines,
  vec,
} from '../physics';
import { COLORS, chargeColor } from '../theme';
import './sim2d.css';

// ── Parametri ──────────────────────────────────────────────────────────────
/** Massa di ciascuna carica in modalità "libere" (kg). */
const MASS = 0.01;
/** Il moto reale sarebbe troppo veloce da seguire: lo mostriamo rallentato. */
const SLOWDOWN = 50;
/** Passo massimo d'integrazione (s di tempo simulato). */
const MAX_SUBSTEP = 5e-5;
/** Coefficiente di restituzione sui bordi (1 = urto elastico). */
const RESTITUTION = 0.85;
/** Raggio disegnato delle cariche (px). */
const CHARGE_PX = 16;
const Q_LIMIT = 10; // µC
const Q_STEP = 0.5; // µC
const KEY_STEP = 0.005; // m (frecce)
const KEY_STEP_FAST = 0.02; // m (Maiusc + frecce)
/** Frecce della forza: mappa logaritmica da [1 mN, 100 N] a [22, 120] px. */
const ARROW_SCALE = { vMin: 1e-3, vMax: 1e2, minLen: 22, maxLen: 120 };

const DEFAULT_Q: [number, number] = [2, -2];
const DEFAULT_POS: [Vec3, Vec3] = [vec(-0.08, 0), vec(0.08, 0)];

const SUB = ['₁', '₂'] as const;

interface State {
  q: [number, number]; // µC (unità dell'interfaccia)
  pos: [Vec3, Vec3]; // m
  vel: [Vec3, Vec3]; // m/s
  free: boolean;
  showLines: boolean;
  snapshot: [Vec3, Vec3] | null;
}

const template = `
  <div class="sim2d-stage">
    <canvas class="sim2d-canvas" aria-hidden="true"></canvas>
    <button type="button" class="sim2d-handle" data-i="0"></button>
    <button type="button" class="sim2d-handle" data-i="1"></button>
    <dl class="sim2d-hud">
      <div><dt>F</dt><dd data-out="F"></dd></div>
      <div><dt>r</dt><dd data-out="r"></dd></div>
      <div class="sim2d-kind" data-out="kind"></div>
    </dl>
    <p class="sim2d-toast" role="status" hidden></p>
  </div>
  <div class="sim2d-panel">
    ${[0, 1]
      .map(
        (i) => `
      <div class="sim2d-field">
        <label for="sim2d-q${i}">Carica q${SUB[i]}</label>
        <output for="sim2d-q${i}" data-out="q${i}"></output>
        <input id="sim2d-q${i}" type="range" min="${-Q_LIMIT}" max="${Q_LIMIT}" step="${Q_STEP}" data-q="${i}" />
        <div class="sim2d-scale" aria-hidden="true"><span>−10 µC</span><span>0</span><span>+10 µC</span></div>
      </div>`,
      )
      .join('')}
    <label class="sim2d-toggle"><input type="checkbox" data-toggle="lines" checked /> Linee di campo</label>
    <label class="sim2d-toggle"><input type="checkbox" data-toggle="free" /> Lascia libere le cariche</label>
    <button type="button" class="sim2d-reset" data-action="reset">Reimposta</button>
    <p class="sim2d-note">
      Trascina le cariche (o selezionale con Tab e usa le frecce).
      In modalità libera ogni carica ha massa 10 g e il moto è rallentato ${SLOWDOWN}×.
      Le frecce bianche sono le forze: lunghezza in scala logaritmica, valori reali nei numeri.
    </p>
    <p class="sr-only" aria-live="polite" data-out="live"></p>
  </div>
`;

export function mountSim2D(root: HTMLElement): { destroy: () => void } {
  root.classList.add('sim2d');
  root.innerHTML = template;

  const $ = <T extends Element>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`sim2d: elemento mancante ${sel}`);
    return el;
  };
  const stage = $<HTMLDivElement>('.sim2d-stage');
  const canvas = $<HTMLCanvasElement>('.sim2d-canvas');
  const ctx = canvas.getContext('2d')!;
  const handles = [...root.querySelectorAll<HTMLButtonElement>('.sim2d-handle')];
  const sliders = [...root.querySelectorAll<HTMLInputElement>('input[data-q]')];
  const outQ = [$<HTMLOutputElement>('[data-out="q0"]'), $<HTMLOutputElement>('[data-out="q1"]')];
  const outF = $<HTMLElement>('[data-out="F"]');
  const outR = $<HTMLElement>('[data-out="r"]');
  const outKind = $<HTMLElement>('[data-out="kind"]');
  const live = $<HTMLElement>('[data-out="live"]');
  const toast = $<HTMLElement>('.sim2d-toast');
  const freeToggle = $<HTMLInputElement>('[data-toggle="free"]');
  const linesToggle = $<HTMLInputElement>('[data-toggle="lines"]');

  const state: State = {
    q: [...DEFAULT_Q],
    pos: [...DEFAULT_POS],
    vel: [vec(0, 0), vec(0, 0)],
    free: false,
    showLines: true,
    snapshot: null,
  };

  // ── Geometria: metri ↔ pixel ────────────────────────────────────────────
  let w = 0;
  let h = 0;
  let ppm = 1; // pixel per metro
  const toPx = (p: Vec3) => ({ x: w / 2 + p.x * ppm, y: h / 2 + p.y * ppm });
  const toWorld = (px: number, py: number): Vec3 => vec((px - w / 2) / ppm, (py - h / 2) / ppm);
  /** Area in cui le cariche possono stare (m), lasciando il disco visibile. */
  const limits = () => {
    const m = (CHARGE_PX + 4) / ppm;
    return { minX: -w / 2 / ppm + m, maxX: w / 2 / ppm - m, minY: -h / 2 / ppm + m, maxY: h / 2 / ppm - m };
  };
  const clampPos = (p: Vec3): Vec3 => {
    const b = limits();
    return vec(Math.min(b.maxX, Math.max(b.minX, p.x)), Math.min(b.maxY, Math.max(b.minY, p.y)));
  };

  const charges = (): Charge[] => [0, 1].map((i) => ({ q: fromMicroCoulomb(state.q[i]!), pos: state.pos[i]! }));

  // ── Rendering ──────────────────────────────────────────────────────────
  function resize() {
    const rect = stage.getBoundingClientRect();
    w = rect.width;
    h = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 50 cm visibili in larghezza su desktop, 30 cm su schermi stretti.
    ppm = w / (w < 640 ? 0.3 : 0.5);
    state.pos = [clampPos(state.pos[0]), clampPos(state.pos[1])];
    invalidate();
  }

  function drawGrid() {
    const cm = ppm / 100;
    for (let k = -Math.ceil(w / 2 / cm); k * cm <= w / 2; k++) {
      if (k % 2 !== 0) continue;
      const x = w / 2 + k * cm;
      ctx.strokeStyle = k % 10 === 0 ? 'rgba(160,175,210,.11)' : 'rgba(160,175,210,.045)';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let k = -Math.ceil(h / 2 / cm); k * cm <= h / 2; k++) {
      if (k % 2 !== 0) continue;
      const y = h / 2 + k * cm;
      ctx.strokeStyle = k % 10 === 0 ? 'rgba(160,175,210,.11)' : 'rgba(160,175,210,.045)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Barra di scala: 5 cm.
    const len = 5 * cm;
    const x0 = 18;
    const y0 = h - 20;
    ctx.strokeStyle = COLORS.muted;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0 - 4);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + len, y0);
    ctx.lineTo(x0 + len, y0 - 4);
    ctx.stroke();
    ctx.fillStyle = COLORS.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('5 cm', x0 + len + 8, y0 + 5);
    ctx.lineWidth = 1;
  }

  function arrowHead(x: number, y: number, angle: number, size: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, -size * 0.55);
    ctx.lineTo(-size, size * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawFieldLines(cs: Charge[]) {
    const margin = 40 / ppm;
    const lines = traceFieldLines(cs, {
      bounds: { minX: -w / 2 / ppm - margin, maxX: w / 2 / ppm + margin, minY: -h / 2 / ppm - margin, maxY: h / 2 / ppm + margin },
      step: 5 / ppm,
      maxSteps: 500,
      startRadius: (CHARGE_PX + 2) / ppm,
      stopRadius: CHARGE_PX / ppm,
      linesPerMicroC: 4,
      minLines: 8,
      maxLines: 40,
    });
    ctx.strokeStyle = 'rgba(205,214,235,.30)';
    ctx.fillStyle = 'rgba(205,214,235,.55)';
    ctx.lineWidth = 1.2;
    for (const line of lines) {
      const pts = line.points;
      if (pts.length < 3) continue;
      ctx.beginPath();
      const p0 = toPx(pts[0]!);
      ctx.moveTo(p0.x, p0.y);
      for (let k = 1; k < pts.length; k++) {
        const p = toPx(pts[k]!);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      // Freccia a metà linea, nel verso del campo (i punti sono già ordinati così).
      const mid = Math.floor(pts.length / 2);
      const a = toPx(pts[mid]!);
      const b = toPx(pts[Math.min(mid + 1, pts.length - 1)]!);
      if (a.x !== b.x || a.y !== b.y) arrowHead(b.x, b.y, Math.atan2(b.y - a.y, b.x - a.x), 7);
    }
  }

  function drawDistance() {
    const a = toPx(state.pos[0]);
    const b = toPx(state.pos[1]);
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = 'rgba(152,161,181,.45)';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawForce(i: 0 | 1, force: Vec3, magnitude: number) {
    if (magnitude === 0) return;
    const p = toPx(state.pos[i]);
    const ux = force.x / magnitude;
    const uy = force.y / magnitude;
    const len = logScale(magnitude, ARROW_SCALE);
    const start = CHARGE_PX + 5;
    const x1 = p.x + ux * start;
    const y1 = p.y + uy * start;
    const x2 = p.x + ux * (start + len);
    const y2 = p.y + uy * (start + len);
    ctx.strokeStyle = COLORS.text;
    ctx.fillStyle = COLORS.text;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2 - ux * 8, y2 - uy * 8);
    ctx.stroke();
    arrowHead(x2, y2, Math.atan2(uy, ux), 11);
    ctx.font = 'italic 600 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Etichetta a lato del segmento (non sulla punta: in attrazione le punte si toccano).
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const side = uy > 0.01 || (Math.abs(uy) <= 0.01 && ux < 0) ? 1 : -1;
    ctx.fillText(`F${SUB[i]}`, mx + uy * 14 * side, my - ux * 14 * side);
    ctx.lineWidth = 1;
  }

  function drawCharge(i: 0 | 1) {
    const q = state.q[i];
    const color = chargeColor(q);
    const p = toPx(state.pos[i]);
    const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, CHARGE_PX * 3);
    glow.addColorStop(0, `${color}55`);
    glow.addColorStop(1, `${color}00`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, CHARGE_PX * 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(p.x, p.y, CHARGE_PX, 0, Math.PI * 2);
    ctx.fillStyle = '#10141f';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(q > 0 ? '+' : q < 0 ? '−' : '0', p.x, p.y - 1);

    // Etichetta sopra; se le cariche sono vicine, q₂ va sotto per non sovrapporsi.
    const o = toPx(state.pos[i === 0 ? 1 : 0]);
    const close = Math.hypot(o.x - p.x, o.y - p.y) < 110;
    const below = close && i === 1;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(`q${SUB[i]} ${formatFixed(q, 1, true)} µC`, p.x, below ? p.y + CHARGE_PX + 14 : p.y - CHARGE_PX - 14);

    if (document.activeElement === handles[i]) {
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = COLORS.text;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, CHARGE_PX + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineWidth = 1;
  }

  const text = (el: HTMLElement, s: string) => {
    if (el.textContent !== s) el.textContent = s;
  };

  function draw() {
    ctx.clearRect(0, 0, w, h);
    drawGrid();
    const cs = charges();
    if (state.showLines) drawFieldLines(cs);
    drawDistance();
    const res = coulombForces(cs[0]!, cs[1]!);
    drawForce(0, res.onA, res.magnitude);
    drawForce(1, res.onB, res.magnitude);
    drawCharge(0);
    drawCharge(1);

    // Maniglie accessibili sopra le cariche.
    handles.forEach((el, i) => {
      const p = toPx(state.pos[i]!);
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
    });

    text(outF, formatSci(res.magnitude, 'N'));
    text(outR, `${formatFixed(toCm(res.r), 1)} cm${res.r < R_MIN ? ' (calcolo limitato a 1 cm)' : ''}`);
    text(outKind, res.magnitude === 0 ? 'Nessuna forza' : res.repulsive ? 'Repulsione' : 'Attrazione');
    outKind.dataset.kind = res.magnitude === 0 ? 'none' : res.repulsive ? 'rep' : 'att';
  }

  function announce() {
    const res = coulombForces(...(charges() as [Charge, Charge]));
    const kind = res.magnitude === 0 ? 'nessuna forza' : res.repulsive ? 'repulsione' : 'attrazione';
    live.textContent = `F = ${formatSci(res.magnitude, 'newton')}, r = ${formatFixed(toCm(res.r), 1)} centimetri, ${kind}.`;
  }

  // ── Moto libero ─────────────────────────────────────────────────────────
  let dragging: number | null = null;

  function integrate(dtReal: number) {
    const simDt = Math.min(dtReal, 1 / 30) / SLOWDOWN;
    const n = Math.max(1, Math.ceil(simDt / MAX_SUBSTEP));
    const hStep = simDt / n;
    const b = limits();
    let bodies: Body[] = charges().map((c, i) => ({ ...c, m: MASS, vel: state.vel[i]! }));

    for (let s = 0; s < n; s++) {
      bodies = stepVerlet(bodies, hStep).map((body, i) => {
        if (i === dragging) return { ...body, pos: state.pos[i]!, vel: vec(0, 0) };
        let { x, y } = body.pos;
        let { x: vx, y: vy } = body.vel;
        if (x < b.minX) { x = b.minX; vx = Math.abs(vx) * RESTITUTION; }
        if (x > b.maxX) { x = b.maxX; vx = -Math.abs(vx) * RESTITUTION; }
        if (y < b.minY) { y = b.minY; vy = Math.abs(vy) * RESTITUTION; }
        if (y > b.maxY) { y = b.maxY; vy = -Math.abs(vy) * RESTITUTION; }
        return { ...body, pos: vec(x, y), vel: vec(vx, vy) };
      });

      const [a, c] = bodies as [Body, Body];
      const r = Math.hypot(a.pos.x - c.pos.x, a.pos.y - c.pos.y);
      if (a.q * c.q < 0 && r * ppm < CHARGE_PX * 2) {
        // Contatto: il modello di cariche puntiformi non descrive più la situazione.
        state.pos = [a.pos, c.pos];
        setFree(false);
        showToast('Le cariche si sono toccate: qui il modello di cariche puntiformi smette di valere. Premi «Reimposta».');
        return;
      }
    }
    state.pos = [bodies[0]!.pos, bodies[1]!.pos];
    state.vel = [bodies[0]!.vel, bodies[1]!.vel];
  }

  function setFree(on: boolean) {
    state.free = on;
    freeToggle.checked = on;
    state.vel = [vec(0, 0), vec(0, 0)];
    if (on) {
      state.snapshot = [...state.pos];
      hideToast();
    }
    invalidate();
  }

  function showToast(msg: string) {
    toast.textContent = msg;
    toast.hidden = false;
  }
  function hideToast() {
    toast.hidden = true;
  }

  // ── Ciclo di animazione: gira solo se visibile e se c'è qualcosa da fare ──
  let visible = false;
  let dirty = true;
  let raf = 0;
  let lastT = 0;

  function frame(t: number) {
    raf = 0;
    if (!visible) return;
    const dt = lastT ? (t - lastT) / 1000 : 1 / 60;
    lastT = t;
    if (state.free) {
      integrate(dt);
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      draw();
    }
    if (state.free) schedule();
    else lastT = 0;
  }
  function schedule() {
    if (!raf && visible) raf = requestAnimationFrame(frame);
  }
  function invalidate() {
    dirty = true;
    schedule();
  }

  // ── Input ──────────────────────────────────────────────────────────────
  function syncChargeUI(i: number) {
    const q = state.q[i]!;
    sliders[i]!.value = String(q);
    outQ[i]!.textContent = `${formatFixed(q, 1, true)} µC`;
    outQ[i]!.style.color = chargeColor(q);
    handles[i]!.setAttribute(
      'aria-label',
      `Carica q${i + 1}, ${formatFixed(q, 1, true)} microcoulomb. Trascina o usa le frecce per spostarla.`,
    );
  }

  sliders.forEach((slider, i) => {
    slider.addEventListener('input', () => {
      state.q[i] = Number(slider.value);
      syncChargeUI(i);
      invalidate();
    });
    slider.addEventListener('change', announce);
  });

  linesToggle.addEventListener('change', () => {
    state.showLines = linesToggle.checked;
    invalidate();
  });
  freeToggle.addEventListener('change', () => setFree(freeToggle.checked));
  $<HTMLButtonElement>('[data-action="reset"]').addEventListener('click', () => {
    const target = state.snapshot ?? DEFAULT_POS;
    setFree(false);
    state.pos = [clampPos(target[0]), clampPos(target[1])];
    if (!state.snapshot) {
      state.q = [...DEFAULT_Q];
      syncChargeUI(0);
      syncChargeUI(1);
    }
    state.snapshot = null;
    hideToast();
    invalidate();
    announce();
  });

  let grab = vec(0, 0);
  const eventWorld = (e: PointerEvent): Vec3 => {
    const rect = stage.getBoundingClientRect();
    return toWorld(e.clientX - rect.left, e.clientY - rect.top);
  };

  handles.forEach((el, i) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.focus({ preventScroll: true });
      el.setPointerCapture(e.pointerId);
      dragging = i;
      const p = eventWorld(e);
      grab = vec(state.pos[i]!.x - p.x, state.pos[i]!.y - p.y);
      state.vel[i as 0 | 1] = vec(0, 0);
      hideToast();
    });
    el.addEventListener('pointermove', (e) => {
      if (dragging !== i) return;
      const p = eventWorld(e);
      state.pos[i as 0 | 1] = clampPos(vec(p.x + grab.x, p.y + grab.y));
      invalidate();
    });
    const end = (e: PointerEvent) => {
      if (dragging !== i) return;
      dragging = null;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      announce();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);

    el.addEventListener('keydown', (e) => {
      const d = e.shiftKey ? KEY_STEP_FAST : KEY_STEP;
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-d, 0],
        ArrowRight: [d, 0],
        ArrowUp: [0, -d],
        ArrowDown: [0, d],
      };
      const m = moves[e.key];
      if (!m) return;
      e.preventDefault();
      const p = state.pos[i]!;
      state.pos[i as 0 | 1] = clampPos(vec(p.x + m[0], p.y + m[1]));
      state.vel[i as 0 | 1] = vec(0, 0);
      invalidate();
    });
    el.addEventListener('keyup', (e) => {
      if (e.key.startsWith('Arrow')) announce();
    });
    el.addEventListener('focus', invalidate);
    el.addEventListener('blur', invalidate);
  });

  // ── Osservatori ────────────────────────────────────────────────────────
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  const io = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    if (visible) invalidate();
  });
  io.observe(root);

  syncChargeUI(0);
  syncChargeUI(1);

  return {
    destroy() {
      ro.disconnect();
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
      root.innerHTML = '';
    },
  };
}
