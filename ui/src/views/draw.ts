// The drawing page: one shape-changing toolbar over a picture or a blank board.
import { TemplateResult } from 'lit';
import { html } from '../words';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { t, tf } from '../i18n';
import { btn, icon, plain, slider } from '../c';
import { toast, superConfirm, contextMenu, record } from '../ui';
import { settings } from '../settings';
import { download } from '../exports';
import { Drawing, Stroke, Tool, TOOLS, INKS, emptyDrawing, extend, erase, lockAngle, toSvg, parseDrawing } from '../draw/model';

export const DRAW_KEY = 'material-radicle.drawing.v1';
let drawing: Drawing = parseDrawing(localStorage.getItem(DRAW_KEY));
// Whole drawings, so opening a picture or starting a blank board can be undone as well.
let past: Drawing[] = [];
let future: Drawing[] = [];
const keep = (before: Drawing) => { past = [...past, before].slice(-100); future = []; };
let tool: Tool = 'pen';
let ink = INKS[0];
let size = 1;
let mode: 'pens' | 'colour' | 'size' = 'pens';
let live: { start: { x: number; y: number }; before: Stroke[]; stroke: Stroke | null } | null = null;
let cursor = { x: 560, y: 315 };
let keyDown = false;
let redraw = () => {};

export const currentDrawing = () => drawing;
export function resetDrawing(): void { drawing = emptyDrawing(); past = []; future = []; live = null; localStorage.removeItem(DRAW_KEY); }

function save(): void {
  try { localStorage.setItem(DRAW_KEY, JSON.stringify(drawing)); }
  catch { toast(t('draw.notSaved'), { tone: 'error', action: t('draw.saveCopy'), onAction: () => saveCopy('svg') }); }
}

export function beginStroke(at: { x: number; y: number }): void {
  endStroke(); // a line started by keyboard and left down is kept
  live = { start: at, before: drawing.strokes, stroke: tool === 'erase' ? null : { tool, ink, pts: [] } };
  if (live.stroke) { extend(live.stroke, at, size); drawing.strokes = [...live.before, live.stroke]; }
  else drawing.strokes = erase(drawing.strokes, at, 14 * size);
  redraw();
}

export function moveStroke(to: { x: number; y: number }, shift = false): void {
  if (!live) return;
  if (!live.stroke) drawing.strokes = erase(drawing.strokes, to, 14 * size);
  else {
    if (shift) { live.stroke.pts.length = 1; extend(live.stroke, lockAngle(live.start, to), size); }
    else extend(live.stroke, to, size);
    drawing.strokes = [...drawing.strokes];
  }
  redraw();
}

export function endStroke(): void {
  if (!live) return;
  if (drawing.strokes !== live.before) { keep({ ...drawing, strokes: live.before }); save(); }
  live = null;
  keyDown = false;
  redraw();
}

export function undo(): void {
  endStroke();
  const d = past.pop();
  if (!d) return;
  future.push({ ...drawing });
  drawing = d;
  save(); redraw();
}

export function redo(): void {
  endStroke();
  const d = future.pop();
  if (!d) return;
  past.push({ ...drawing });
  drawing = d;
  save(); redraw();
}

export function blankBoard(): void {
  endStroke();
  if (!drawing.strokes.length && !drawing.image) return;
  keep({ ...drawing });
  drawing = emptyDrawing();
  record('drawing', 'blank board');
  save(); redraw();
}

async function clearAll(): Promise<void> {
  if (!drawing.strokes.length) return;
  if (!(await superConfirm(t('draw.clearWhat'), t('draw.clearName'), t('draw.clear')))) return;
  endStroke();
  keep({ ...drawing });
  drawing.strokes = [];
  record('drawing', 'cleared');
  save(); redraw();
}

export function setTool(next: Tool): void { tool = next; mode = 'pens'; redraw(); }

export async function openPicture(file: Blob): Promise<boolean> {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type) || file.size > 3 * 1024 * 1024) { toast(t('draw.badPicture'), { tone: 'error' }); return false; }
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const image = `data:${file.type};base64,${btoa(binary)}`;
  const box = await new Promise<{ w: number; h: number }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 1120, h: img.naturalHeight || 630 });
    img.onerror = () => resolve({ w: 1120, h: 630 });
    img.src = image;
    setTimeout(() => resolve({ w: 1120, h: 630 }), 1500);
  });
  endStroke();
  const had = drawing.strokes.length > 0;
  keep({ ...drawing });
  drawing = { width: box.w, height: box.h, image, strokes: [] };
  if (had) toast(t('draw.replaced'), { action: t('draw.undo'), onAction: undo });
  record('drawing', 'picture opened');
  save(); redraw();
  return true;
}

export function saveCopy(format: 'svg' | 'png1' | 'png2' | 'png3'): void {
  const svg = toSvg(drawing);
  record('drawing', `exported ${format}`);
  if (format === 'svg') { download('drawing.svg', svg, 'image/svg+xml'); return; }
  const scale = Number(format.slice(3));
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = drawing.width * scale;
    canvas.height = drawing.height * scale;
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) { toast(t('draw.exportFailed'), { tone: 'error' }); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `drawing@${scale}x.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  };
  img.onerror = () => toast(t('draw.exportFailed'), { tone: 'error' });
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function at(e: PointerEvent): { x: number; y: number } {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: ((e.clientX - r.left) / (r.width || 1)) * drawing.width, y: ((e.clientY - r.top) / (r.height || 1)) * drawing.height };
}

function onKey(e: KeyboardEvent): void {
  if ((e.target as HTMLElement).closest('input, textarea, select, md-slider')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const found = TOOLS.find((x) => x.key.toLowerCase() === k);
  if (found) { e.preventDefault(); setTool(found.id); return; }
  // Drawing by keyboard: arrows move a cross, Space puts the pen down and lifts it. Only on the
  // board, so Space and the arrows still work the buttons around it.
  if (!(e.target as HTMLElement).closest('.draw-board')) return;
  const step = e.shiftKey ? 40 : 10;
  const move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
  if (move[e.key]) {
    e.preventDefault();
    cursor = { x: Math.max(0, Math.min(drawing.width, cursor.x + move[e.key][0])), y: Math.max(0, Math.min(drawing.height, cursor.y + move[e.key][1])) };
    if (keyDown) moveStroke(cursor); else redraw();
  } else if (e.key === ' ') {
    e.preventDefault();
    keyDown = !keyDown;
    if (keyDown) beginStroke(cursor); else endStroke();
  }
}

function toolMenu(e: MouseEvent): void {
  e.preventDefault();
  e.stopPropagation();
  contextMenu(e.clientX, e.clientY, [
    ...TOOLS.map((x) => ({ label: t(`draw.tool.${x.id}`), shortcut: x.key, run: () => setTool(x.id) })),
    { label: t('draw.undo'), shortcut: 'Ctrl+Z', run: undo, disabled: past.length ? undefined : t('draw.nothingUndo') },
    { label: t('draw.redo'), shortcut: 'Ctrl+Shift+Z', run: redo, disabled: future.length ? undefined : t('draw.nothingUndo') },
  ]);
}

const setPrefs = (patch: Partial<typeof settings extends { get(): infer S } ? S extends { workspace: infer W } ? W : never : never>) => {
  settings.set({ workspace: { ...settings.get().workspace, ...patch } });
  redraw();
};

function toolbar(): TemplateResult {
  const p = settings.get().workspace;
  const tb = (label: string, name: string, on: boolean, run: () => void, text = '') => html`<button class="draw-btn" aria-pressed=${String(on)} aria-label=${label} title=${label} @click=${run}>${plain() ? label : html`${icon(name)}${text}`}</button>`;
  if (p.drawMinimised) {
    const current = TOOLS.find((x) => x.id === tool)!;
    return html`<div class="draw-tools dock-${p.drawDock}">${tb(tf('draw.openTools', { name: t(`draw.tool.${tool}`) }), current.icon, false, () => setPrefs({ drawMinimised: false }))}</div>`;
  }
  return html`<div class="draw-tools dock-${p.drawDock}" role="toolbar" aria-label=${t('draw.tools')} @contextmenu=${toolMenu}
      draggable="true" @dragend=${(e: DragEvent) => {
        const stage = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect();
        const x = (e.clientX - stage.left) / (stage.width || 1);
        const y = (e.clientY - stage.top) / (stage.height || 1);
        setPrefs({ drawDock: x < 0.2 ? 'left' : y < 0.5 ? 'top' : 'bottom' });
      }}>
    ${mode === 'pens' ? TOOLS.map((x) => tb(`${t(`draw.tool.${x.id}`)} (${x.key})`, x.icon, tool === x.id, () => setTool(x.id)))
      : mode === 'colour' ? INKS.map((c) => html`<button class="draw-ink" style="--ink:${c}" aria-label=${t(`draw.ink.${c.slice(1)}`)} title=${t(`draw.ink.${c.slice(1)}`)} aria-pressed=${String(ink === c)} @click=${() => { ink = c; mode = 'pens'; redraw(); }}></button>`)
      : slider(t('draw.size'), size, 0.4, 3, 0.2, (v) => { size = v; redraw(); })}
    ${tb(mode === 'colour' ? t('draw.backToPens') : t('draw.colour'), mode === 'colour' ? 'arrow_back' : 'palette', mode === 'colour', () => { mode = mode === 'colour' ? 'pens' : 'colour'; redraw(); })}
    ${tb(mode === 'size' ? t('draw.backToPens') : t('draw.size'), mode === 'size' ? 'arrow_back' : 'line_weight', mode === 'size', () => { mode = mode === 'size' ? 'pens' : 'size'; redraw(); })}
    ${tb(t('draw.moveTools'), 'open_with', false, () => setPrefs({ drawDock: p.drawDock === 'bottom' ? 'left' : p.drawDock === 'left' ? 'top' : 'bottom' }))}
    ${tb(t('draw.fold'), 'close_fullscreen', false, () => setPrefs({ drawMinimised: true }))}
  </div>`;
}

export function drawView(update: () => void): TemplateResult {
  redraw = update;
  const cross = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${drawing.width} ${drawing.height}"><path d="M${cursor.x - 12} ${cursor.y}h24M${cursor.x} ${cursor.y - 12}v24" stroke="#1565c0" stroke-width="3"/></svg>`;
  return html`<div class="draw-page" @keydown=${onKey}>
    <h1 class="md-typescale-headline-large">${t('nav.draw')}</h1>
    <p class="muted">${t('draw.about')}</p>
    <div class="row">
      <label class="file-btn">${t('draw.open')}<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-no-draft @change=${async (e: Event) => {
        const input = e.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (file) await openPicture(file);
      }}></label>
      ${btn(t('draw.blank'), async () => {
        if (drawing.strokes.length && !(await superConfirm(t('draw.clearWhat'), t('draw.clearName'), t('draw.clear')))) return;
        blankBoard();
      }, { kind: 'text' })}
      ${btn(t('draw.undo'), undo, { kind: 'outlined', icon: 'undo', disabled: !past.length, title: t('draw.nothingUndo') })}
      ${btn(t('draw.redo'), redo, { kind: 'outlined', icon: 'redo', disabled: !future.length, title: t('draw.nothingUndo') })}
      ${btn(t('draw.clear'), clearAll, { kind: 'outlined', icon: 'delete', disabled: !drawing.strokes.length, title: t('draw.nothingClear') })}
      ${btn('SVG', () => saveCopy('svg'), { kind: 'tonal', icon: 'download' })}
      ${btn('PNG 1x', () => saveCopy('png1'), { kind: 'text' })}${btn('PNG 2x', () => saveCopy('png2'), { kind: 'text' })}${btn('PNG 3x', () => saveCopy('png3'), { kind: 'text' })}
    </div>
    <div class="draw-stage" @dragover=${(e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); } }}
      @drop=${(e: DragEvent) => { const file = e.dataTransfer?.files[0]; if (!file) return; e.preventDefault(); e.stopPropagation(); void openPicture(file); }}>
      <div class="draw-board" tabindex="0" role="img" aria-label=${tf('draw.boardLabel', { n: drawing.strokes.length })}
        @pointerdown=${(e: PointerEvent) => { if (e.button) return; const el = e.currentTarget as HTMLElement; el.setPointerCapture?.(e.pointerId); el.focus(); beginStroke(at(e)); }}
        @pointermove=${(e: PointerEvent) => moveStroke(at(e), e.shiftKey)}
        @pointerup=${endStroke} @pointercancel=${endStroke}>${unsafeHTML(toSvg(drawing))}<div class="draw-cross" aria-hidden="true">${unsafeHTML(cross)}</div></div>
      ${toolbar()}
    </div>
    <p class="muted" role="status">${tf('draw.kept', { n: drawing.strokes.length, tool: t(`draw.tool.${tool}`) })}</p>
    <p class="help">${t('draw.keys')}</p>
  </div>`;
}
