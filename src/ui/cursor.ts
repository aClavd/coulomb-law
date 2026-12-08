import { formatSci } from '../physics';
import { LANG, M, fmt } from '../i18n';
import type { Rect } from '../scene/framing';
import type { SceneHandle } from '../scene/scene';
import type { LabCursorApi } from '../lab/lab';

/**
 * Cursore "carica di prova" (DESIGN.md §7). Solo con mouse o trackpad
 * (hover + puntatore fine); su touch non cambia nulla.
 *
 * Stati, in ordine di priorità:
 *  (c) controllo  — pulsanti, slider: parentesi a squadra attorno al controllo;
 *  (d) testo e interfaccia — colonna, pannello, indicatore, intro: cursore di sistema;
 *  (b) carica trascinabile (laboratorio) — parentesi nel colore della carica;
 *  (a) misura — nello spazio della scena: mirino, freccia nel verso di E e valore.
 *
 * Un solo SVG sopra la pagina, senza eventi del puntatore, aggiornato in un
 * solo requestAnimationFrame. Misura e parentesi delle cariche sono ritagliate
 * sullo spazio libero, quindi non coprono mai testo né pannello; nello stato
 * (d) lo strumento è nascosto.
 */

type State = 'a' | 'b' | 'c' | 'd' | 'off';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Controlli con le parentesi (c). */
const CONTROL_SEL = 'button, input[type="range"], .btn-bracket';
const RING_R = 11;
const TICK = 4;
const BRACKET = 8;
const BRACKET_GAP = 4;
/** Inseguimento dell'anello (s); il punto centrale non ha ritardo. */
const RING_TAU = 0.05;
const LABEL_GAP = 18;

export interface CursorHandle {
  /** Spazio della scena (px CSS): zona della misura (a). */
  setFreeArea(r: Rect): void;
}

export function initCursor(scene: SceneHandle, lab: LabCursorApi): CursorHandle {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let free: Rect = { left: 0, right: 0, top: 0, bottom: 0 };

  // ── SVG ─────────────────────────────────────────────────────────────────
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.classList.add('probe-cursor');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `
    <defs><clipPath id="probe-clip"><rect data-p="clip" /></clipPath></defs>
    <g data-p="measure" clip-path="url(#probe-clip)">
      <g data-p="ring">
        <circle r="${RING_R}" />
        <line x1="0" y1="${-RING_R}" x2="0" y2="${-RING_R - TICK}" />
        <line x1="0" y1="${RING_R}" x2="0" y2="${RING_R + TICK}" />
        <line x1="${-RING_R}" y1="0" x2="${-RING_R - TICK}" y2="0" />
        <line x1="${RING_R}" y1="0" x2="${RING_R + TICK}" y2="0" />
      </g>
      <g data-p="arrow"><line data-p="shaft" /><polyline data-p="head" /></g>
      <text data-p="value" class="probe-value"></text>
    </g>
    <g data-p="charge" clip-path="url(#probe-clip)" class="probe-brackets"></g>
    <g data-p="control" class="probe-brackets"></g>
    <circle data-p="dot" r="1.6" />
  `;
  document.body.appendChild(svg);
  const $ = <T extends SVGElement>(k: string) => svg.querySelector<T>(`[data-p="${k}"]`)!;
  const clip = $<SVGRectElement>('clip');
  const measure = $<SVGGElement>('measure');
  const ring = $<SVGGElement>('ring');
  const arrow = $<SVGGElement>('arrow');
  const shaft = $<SVGLineElement>('shaft');
  const head = $<SVGPolylineElement>('head');
  const value = $<SVGTextElement>('value');
  const chargeBr = $<SVGGElement>('charge');
  const controlBr = $<SVGGElement>('control');
  const dot = $<SVGCircleElement>('dot');

  /** Quattro angoli a squadra attorno a un rettangolo. */
  const brackets = (g: SVGGElement, l: number, t: number, r: number, b: number, cls = '') => {
    const k = BRACKET;
    g.setAttribute('class', `probe-brackets ${cls}`);
    g.innerHTML =
      `<polyline points="${l},${t + k} ${l},${t} ${l + k},${t}" />` +
      `<polyline points="${r - k},${t} ${r},${t} ${r},${t + k}" />` +
      `<polyline points="${l},${b - k} ${l},${b} ${l + k},${b}" />` +
      `<polyline points="${r - k},${b} ${r},${b} ${r},${b - k}" />`;
  };
  const show = (el: SVGElement, on: boolean) => {
    el.style.display = on ? '' : 'none';
  };

  // ── Puntatore ───────────────────────────────────────────────────────────
  const ptr = { x: 0, y: 0, inside: false };
  let control: Element | null = null;
  let dirty = true;
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      ptr.x = e.clientX;
      ptr.y = e.clientY;
      ptr.inside = true;
      // Il controllo sotto il mouse viene dall'evento stesso: niente elementFromPoint.
      control = e.target instanceof Element ? e.target.closest(CONTROL_SEL) : null;
      dirty = true;
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    ptr.inside = false;
    dirty = true;
  });
  window.addEventListener('blur', () => {
    ptr.inside = false;
    dirty = true;
  });
  scene.onFrame(() => {
    dirty = true; // la scena è cambiata (scroll, animazione): la misura va rifatta
  });

  const inFree = (x: number, y: number) => x >= free.left && x <= free.right && y >= free.top && y <= free.bottom;

  // ── Stato e disegno ─────────────────────────────────────────────────────
  let state: State = 'off';
  const ringPos = { x: 0, y: 0 };
  let lastT = 0;
  let lastText = '';
  let lastProbe: ReturnType<SceneHandle['probeAt']> = null;
  let textWidth = 0;

  const setState = (next: State) => {
    if (next === state) return;
    state = next;
    // Cursore di sistema nascosto solo dove c'è lo strumento.
    document.documentElement.classList.toggle('cursor-probe', next === 'a' || next === 'b' || next === 'c');
    // 'block' esplicito: il CSS lo nasconde di partenza.
    svg.style.display = next === 'd' || next === 'off' ? 'none' : 'block';
    show(measure, next === 'a');
    show(chargeBr, next === 'b');
    show(controlBr, next === 'c');
  };

  const decide = (): State => {
    if (!fine.matches || !ptr.inside) return 'off';
    if (control && control.isConnected) return 'c';
    if (!document.documentElement.classList.contains('is-entered')) return 'd'; // intro aperta
    if (lab.dragging() || lab.chargeAt(ptr.x, ptr.y)) return 'b';
    if (inFree(ptr.x, ptr.y)) return 'a';
    return 'd';
  };

  const drawMeasure = (dt: number) => {
    const x = ptr.x;
    const y = ptr.y;
    // Anello: insegue con un piccolo ritardo, nessuno con riduci movimento.
    const k = reducedMq.matches || dt <= 0 ? 1 : 1 - Math.exp(-dt / RING_TAU);
    ringPos.x += (x - ringPos.x) * k;
    ringPos.y += (y - ringPos.y) * k;
    if (Math.abs(x - ringPos.x) > 0.05 || Math.abs(y - ringPos.y) > 0.05) dirty = true;
    ring.setAttribute('transform', `translate(${ringPos.x.toFixed(1)} ${ringPos.y.toFixed(1)})`);

    const r = scene.probeAt(x, y);
    lastProbe = r;
    let text = '';
    if (!r) text = '';
    else if (r.kind === 'inside') text = M.cursor.inside;
    else if (r.kind === 'zero') text = M.cursor.zero;
    else text = fmt(M.cursor.field, { value: formatSci(LANG, r.E, 'N/C') });

    if (r && r.kind === 'field') {
      // Freccia dal punto nel verso di E; accorciata se uscirebbe dallo spazio libero.
      let len = r.len;
      const tx = x + r.dirX * len;
      const ty = y + r.dirY * len;
      if (!inFree(tx, ty)) {
        const lim = [
          r.dirX > 0 ? (free.right - x) / r.dirX : r.dirX < 0 ? (free.left - x) / r.dirX : Infinity,
          r.dirY > 0 ? (free.bottom - y) / r.dirY : r.dirY < 0 ? (free.top - y) / r.dirY : Infinity,
        ];
        len = Math.max(0, Math.min(len, ...lim));
      }
      const ex = x + r.dirX * len;
      const ey = y + r.dirY * len;
      shaft.setAttribute('x1', x.toFixed(1));
      shaft.setAttribute('y1', y.toFixed(1));
      shaft.setAttribute('x2', ex.toFixed(1));
      shaft.setAttribute('y2', ey.toFixed(1));
      const hx = -r.dirX * 5;
      const hy = -r.dirY * 5;
      head.setAttribute(
        'points',
        `${(ex + hx - hy * 0.8).toFixed(1)},${(ey + hy + hx * 0.8).toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)} ${(ex + hx + hy * 0.8).toFixed(1)},${(ey + hy - hx * 0.8).toFixed(1)}`,
      );
      show(arrow, len > 6);
    } else show(arrow, false);

    if (text !== lastText) {
      value.textContent = text;
      lastText = text;
      textWidth = text ? value.getComputedTextLength() : 0;
    }
    // Valore dalla parte opposta alla freccia (a destra se la freccia va a
    // sinistra, e viceversa), e comunque dentro lo spazio libero.
    const arrowRight = r && r.kind === 'field' ? r.dirX > 0.3 : false;
    const fitsRight = x + LABEL_GAP + textWidth <= free.right - 2;
    const fitsLeft = x - LABEL_GAP - textWidth >= free.left + 2;
    const right = arrowRight ? !fitsLeft && fitsRight : fitsRight;
    const vx = right ? x + LABEL_GAP : x - LABEL_GAP;
    const vy = Math.min(free.bottom - 4, Math.max(free.top + 12, y + 4));
    value.setAttribute('text-anchor', right ? 'start' : 'end');
    value.setAttribute('x', vx.toFixed(1));
    value.setAttribute('y', vy.toFixed(1));
  };

  const frame = (t: number) => {
    requestAnimationFrame(frame);
    const dt = lastT ? Math.min(0.05, Math.max(0, (t - lastT) / 1000)) : 0;
    lastT = t;
    if (!dirty) return;
    dirty = false;
    const next = decide();
    const wasA = state === 'a';
    setState(next);
    // Sonda luminosa: lo stesso punto, accesa solo mentre si misura.
    scene.setProbe(ptr.x, ptr.y, next === 'a');
    if (next === 'off' || next === 'd') return;
    dot.setAttribute('cx', ptr.x.toFixed(1));
    dot.setAttribute('cy', ptr.y.toFixed(1));
    if (next === 'a') {
      if (!wasA) {
        ringPos.x = ptr.x;
        ringPos.y = ptr.y;
      }
      drawMeasure(dt);
    } else if (next === 'b') {
      const which = lab.dragging() ?? lab.chargeAt(ptr.x, ptr.y)!;
      const p = scene.screenOf(which);
      const q = which === 1 ? scene.current().q1 : scene.current().q2;
      const g = p.radius + 6;
      brackets(chargeBr, p.x - g, p.y - g, p.x + g, p.y + g, q > 0 ? 'pos' : q < 0 ? 'neg' : '');
      dirty = true; // la carica può muoversi (trascinamento, moto libero)
    } else if (next === 'c' && control) {
      const r = control.getBoundingClientRect();
      brackets(controlBr, r.left - BRACKET_GAP, r.top - BRACKET_GAP, r.right + BRACKET_GAP, r.bottom + BRACKET_GAP);
    }
  };
  requestAnimationFrame(frame);
  fine.addEventListener('change', () => {
    dirty = true;
  });

  if (import.meta.env.DEV) {
    // Solo in sviluppo, per le verifiche automatiche.
    Object.assign(window, {
      __cursorDebug: () => ({ state, text: lastText, free: { ...free }, probe: state === 'a' ? lastProbe : null }),
    });
  }

  return {
    setFreeArea(r) {
      free = { ...r };
      clip.setAttribute('x', String(r.left));
      clip.setAttribute('y', String(r.top));
      clip.setAttribute('width', String(Math.max(0, r.right - r.left)));
      clip.setAttribute('height', String(Math.max(0, r.bottom - r.top)));
      dirty = true;
    },
  };
}
