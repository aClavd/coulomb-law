import { fromMicroCoulomb, traceFieldLines, vec, type Charge } from '../physics';
import { COLORS } from '../theme';
import { INITIAL_STATE, type SceneState } from './state';
import type { SceneHandle } from './scene';

/**
 * Riserva senza WebGL: le stesse linee di campo, disegnate ferme con Canvas 2D.
 * Testo, pannello e capitoli funzionano uguale.
 */
export function mountFallback2D(webglCanvas: HTMLCanvasElement): SceneHandle {
  const canvas = document.createElement('canvas');
  canvas.className = webglCanvas.className;
  canvas.setAttribute('aria-hidden', 'true');
  webglCanvas.replaceWith(canvas);
  const ctx = canvas.getContext('2d');
  let state: SceneState = { ...INITIAL_STATE };
  const listeners: ((s: SceneState) => void)[] = [];

  const draw = () => {
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const ppm = Math.min(w, h) * 1.4; // pixel per metro
    const cx = w >= 900 ? w * 0.62 : w * 0.5;
    const cy = w >= 760 ? h * 0.5 : h * 0.34;
    const charges: Charge[] = [{ q: fromMicroCoulomb(state.q1), pos: vec(state.x1, 0) }];
    if (state.q2Visible > 0.5) charges.push({ q: fromMicroCoulomb(state.q2), pos: vec(state.x2, 0) });
    const lines = traceFieldLines(charges.filter((c) => c.q !== 0), {
      bounds: { minX: -0.7, maxX: 0.7, minY: -0.5, maxY: 0.5 },
      step: 0.004, maxSteps: 400, startRadius: 0.02, stopRadius: 0.016,
      linesPerMicroC: 5, minLines: 8, maxLines: 32,
    });
    ctx.strokeStyle = 'rgba(200, 208, 224, 0.28)';
    ctx.lineWidth = 1;
    for (const line of lines) {
      ctx.beginPath();
      line.points.forEach((p, i) => (i ? ctx.lineTo(cx + p.x * ppm, cy - p.y * ppm) : ctx.moveTo(cx + p.x * ppm, cy - p.y * ppm)));
      ctx.stroke();
    }
    for (const c of charges) {
      ctx.fillStyle = c.q > 0 ? COLORS.positive : c.q < 0 ? COLORS.negative : COLORS.neutral;
      ctx.beginPath();
      ctx.arc(cx + c.pos.x * ppm, cy, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  window.addEventListener('resize', draw);
  draw();
  return {
    setTarget(s) {
      state = { ...s };
      draw();
      for (const cb of listeners) cb(state);
    },
    current: () => state,
    setGather() {},
    setReduced() {},
    onChange(cb) {
      listeners.push(cb);
      cb(state);
    },
  };
}
