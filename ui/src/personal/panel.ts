// A floating, non-modal panel: drag it by its header, resize it from any edge or corner, or do both
// from the keyboard. Its place and size are remembered per surface and always stay on screen.
import { html, render, TemplateResult } from 'lit';
import { createStore, obj, num } from './store';
import { tp } from '../i18n';

export interface Box { x: number; y: number; w: number; h: number }
export const MIN_W = 260, MIN_H = 160;

/** Keeps a box fully inside the viewport, shrinking it when the viewport is smaller. */
export function clampBox(b: Box, vw: number, vh: number): Box {
  const w = Math.max(Math.min(MIN_W, vw - 8), Math.min(b.w, vw - 8));
  const h = Math.max(Math.min(MIN_H, vh - 8), Math.min(b.h, vh - 8));
  return { w, h, x: Math.max(4, Math.min(b.x, vw - w - 4)), y: Math.max(4, Math.min(b.y, vh - h - 4)) };
}

export const panelBoxes = createStore<Record<string, Box>>('material-radicle.panels.v1', (raw) => {
  const out: Record<string, Box> = {};
  for (const [k, v] of Object.entries(obj(raw)).slice(0, 60)) {
    const b = obj(v);
    out[k] = { x: num(b.x, 0, 10000, 40), y: num(b.y, 0, 10000, 80), w: num(b.w, MIN_W, 4000, 420), h: num(b.h, MIN_H, 4000, 480) };
  }
  return out;
});

export interface Panel { redraw(): void; close(): void; element: HTMLElement }
const open = new Map<string, Panel>();
const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const;

export function openPanel(id: string, title: () => string, body: (panel: Panel) => TemplateResult, o: { anchor?: Element | null; width?: number; height?: number; onClose?: () => void } = {}): Panel {
  open.get(id)?.close();
  const before = document.activeElement as HTMLElement | null;
  const el = document.createElement('section');
  el.className = 'float-panel';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'false');
  el.tabIndex = -1;
  const fallback = (): Box => {
    const r = o.anchor?.getBoundingClientRect();
    const w = o.width ?? 420, h = o.height ?? 480;
    if (!r) return { x: (innerWidth - w) / 2, y: (innerHeight - h) / 3, w, h };
    // Beside the thing it belongs to when there is room, so it does not cover it.
    const x = r.right + w + 12 < innerWidth ? r.right + 8 : r.left - w - 8 > 0 ? r.left - w - 8 : r.left;
    const y = x === r.left ? r.bottom + 8 : r.top;
    return { x, y, w, h };
  };
  let box = clampBox(panelBoxes.get()[id] ?? fallback(), innerWidth, innerHeight);
  const place = (next: Box, save: boolean) => {
    box = clampBox(next, innerWidth, innerHeight);
    Object.assign(el.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    if (save) panelBoxes.update((all) => ({ ...all, [id]: box }));
  };
  const resize = (edge: string, dx: number, dy: number, from: Box): Box => {
    let { x, y, w, h } = from;
    if (edge.includes('e')) w += dx;
    if (edge.includes('s')) h += dy;
    if (edge.includes('w')) { const nw = Math.max(MIN_W, w - dx); x += w - nw; w = nw; }
    if (edge.includes('n')) { const nh = Math.max(MIN_H, h - dy); y += h - nh; h = nh; }
    return { x, y, w: Math.max(MIN_W, w), h: Math.max(MIN_H, h) };
  };
  const drag = (edge: string | null) => (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button:not(.panel-grip)')) return;
    e.preventDefault();
    const start = { ...box }, sx = e.clientX, sy = e.clientY;
    const move = (m: PointerEvent) => place(edge ? resize(edge, m.clientX - sx, m.clientY - sy, start) : { ...start, x: start.x + m.clientX - sx, y: start.y + m.clientY - sy }, false);
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); place(box, true); };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };
  const keys = (e: KeyboardEvent) => {
    const d = ({ ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] } as Record<string, number[]>)[e.key];
    if (!d) return;
    e.preventDefault();
    place(e.shiftKey ? resize('se', d[0], d[1], box) : { ...box, x: box.x + d[0], y: box.y + d[1] }, true);
  };
  const panel: Panel = {
    element: el,
    redraw() {
      el.setAttribute('aria-label', title());
      render(html`<header class="panel-head" @pointerdown=${drag(null)}>
          <button class="panel-grip" aria-label=${`${title()}. ${tp('Move with the arrow keys, resize with Shift and the arrow keys', '用方向鍵移動，加 Shift 就改大細')}`} @keydown=${keys}>⠿</button>
          <h2>${title()}</h2>
          <button class="panel-btn" @click=${() => { panelBoxes.update((all) => { const next = { ...all }; delete next[id]; return next; }); place(fallback(), false); }}>${tp('Reset size', '還原大細')}</button>
          <button class="panel-btn" aria-label=${tp('Close', '關閉')} @click=${() => panel.close()}>×</button></header>
        <div class="panel-body">${body(panel)}</div>
        ${EDGES.map((edge) => html`<i class="panel-edge ${edge}" aria-hidden="true" @pointerdown=${drag(edge)}></i>`)}`, el);
    },
    close() {
      if (open.get(id) !== panel) return;
      open.delete(id);
      el.remove();
      removeEventListener('resize', fit);
      if (before?.isConnected) before.focus();
      o.onClose?.();
    },
  };
  const fit = () => place(box, false);
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); panel.close(); } });
  addEventListener('resize', fit);
  document.body.append(el);
  open.set(id, panel);
  place(box, false);
  panel.redraw();
  el.focus();
  return panel;
}
