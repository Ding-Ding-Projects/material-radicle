// The drawing itself: strokes as points with a width each. The screen, the SVG file and the PNG all
// come from toSvg(), so an export is exactly what is shown.
export type Tool = 'pencil' | 'pen' | 'fine' | 'marker' | 'high' | 'brush' | 'fountain' | 'erase';
export interface Point { x: number; y: number; w: number }
export interface Stroke { tool: Exclude<Tool, 'erase'>; ink: string; pts: Point[] }
export interface Drawing { width: number; height: number; image: string; strokes: Stroke[] }

export const TOOLS: { id: Tool; key: string; icon: string }[] = [
  { id: 'pencil', key: 'P', icon: 'edit' }, { id: 'pen', key: 'N', icon: 'ink_pen' }, { id: 'fine', key: 'F', icon: 'stylus' },
  { id: 'marker', key: 'M', icon: 'ink_marker' }, { id: 'high', key: 'H', icon: 'format_ink_highlighter' }, { id: 'brush', key: 'B', icon: 'brush' },
  { id: 'fountain', key: 'U', icon: 'edit_square' }, { id: 'erase', key: 'E', icon: 'ink_eraser' },
];
export const INKS = ['#d32f2f', '#ef6c00', '#fbc02d', '#2e7d32', '#1565c0', '#6a1b9a', '#1b1b21', '#ffffff'];

/** Width in picture pixels and how much it thins at speed. */
const NIB: Record<Stroke['tool'], [number, number]> = { pencil: [2.6, 0.55], pen: [4, 0.5], fine: [2, 0], marker: [9, 0], high: [20, 0], brush: [12, 0.8], fountain: [6, 0] };

export const emptyDrawing = (): Drawing => ({ width: 1120, height: 630, image: '', strokes: [] });

export function widthAt(tool: Stroke['tool'], from: { x: number; y: number }, to: { x: number; y: number }, size: number): number {
  const [w, thin] = NIB[tool];
  // A fountain nib is broad across one diagonal and thin along the other.
  if (tool === 'fountain') return size * w * (0.35 + 0.9 * Math.abs(Math.sin(Math.atan2(to.y - from.y, to.x - from.x) - Math.PI / 4)));
  return size * w * (1 - thin * Math.min(1, Math.hypot(to.x - from.x, to.y - from.y) / 40));
}

/** The nearest of the eight directions from `start`, for drawing with Shift held. */
export function lockAngle(start: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number } {
  const step = Math.PI / 4;
  const a = Math.round(Math.atan2(to.y - start.y, to.x - start.x) / step) * step;
  const d = Math.hypot(to.x - start.x, to.y - start.y);
  const r = (n: number) => Math.round(n * 100) / 100;
  return { x: r(start.x + Math.cos(a) * d), y: r(start.y + Math.sin(a) * d) };
}

/** Appends a point, filling long gaps so that rubbing out part of a fast line works. */
export function extend(stroke: Stroke, to: { x: number; y: number }, size: number): void {
  const last = stroke.pts[stroke.pts.length - 1];
  if (!last) { stroke.pts.push({ x: to.x, y: to.y, w: widthAt(stroke.tool, to, to, size) }); return; }
  const d = Math.hypot(to.x - last.x, to.y - last.y);
  if (d < 0.5) return;
  const w = last.w * 0.65 + widthAt(stroke.tool, last, to, size) * 0.35;
  const n = Math.max(1, Math.ceil(d / 4));
  for (let i = 1; i <= n; i++) stroke.pts.push({ x: last.x + ((to.x - last.x) * i) / n, y: last.y + ((to.y - last.y) * i) / n, w });
}

/** Removes only the parts of strokes inside the circle. Returns the same array when nothing changed. */
export function erase(strokes: Stroke[], at: { x: number; y: number }, radius: number): Stroke[] {
  let changed = false;
  const out: Stroke[] = [];
  for (const s of strokes) {
    let run: Point[] = [];
    let cut = false;
    const parts: Stroke[] = [];
    for (const p of s.pts) {
      if (Math.hypot(p.x - at.x, p.y - at.y) < radius + p.w / 2) {
        cut = true;
        if (run.length > 1) parts.push({ ...s, pts: run });
        run = [];
      } else run.push(p);
    }
    if (!cut) { out.push(s); continue; }
    changed = true;
    if (run.length > 1) parts.push({ ...s, pts: run });
    out.push(...parts);
  }
  return changed ? out : strokes;
}

const f = (n: number) => Math.round(n * 10) / 10;
const colour = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#000000');
export const safeImage = (src: string) => (/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]*$/.test(src) ? src : '');

function strokeSvg(s: Stroke): string {
  if (!s.pts.length) return '';
  const ink = colour(s.ink);
  if (s.pts.length === 1) return `<circle cx="${f(s.pts[0].x)}" cy="${f(s.pts[0].y)}" r="${f(s.pts[0].w / 2)}" fill="${ink}"/>`;
  if (s.tool === 'fine' || s.tool === 'marker' || s.tool === 'high') {
    const d = s.pts.map((p) => `${f(p.x)},${f(p.y)}`).join(' ');
    return `<polyline points="${d}" fill="none" stroke="${ink}" stroke-width="${f(s.pts[0].w)}" stroke-linecap="round" stroke-linejoin="round"${s.tool === 'high' ? ' stroke-opacity="0.4"' : ''}/>`;
  }
  return `<g stroke="${ink}" stroke-linecap="round">${s.pts.slice(1).map((p, i) => `<line x1="${f(s.pts[i].x)}" y1="${f(s.pts[i].y)}" x2="${f(p.x)}" y2="${f(p.y)}" stroke-width="${f(p.w)}"/>`).join('')}</g>`;
}

export function toSvg(d: Drawing): string {
  const image = safeImage(d.image);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${d.width} ${d.height}" width="${d.width}" height="${d.height}"><rect width="100%" height="100%" fill="#ffffff"/>${image ? `<image href="${image}" width="${d.width}" height="${d.height}"/>` : ''}${d.strokes.map(strokeSvg).join('')}</svg>`;
}

export function parseDrawing(text: string | null): Drawing {
  try {
    const d = JSON.parse(text ?? '') as Drawing;
    const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
    if (!num(d.width) || !num(d.height) || !Array.isArray(d.strokes)) return emptyDrawing();
    const strokes = d.strokes.filter((s) => s && s.tool in NIB && Array.isArray(s.pts) && s.pts.every((p) => num(p.x) && num(p.y) && num(p.w)));
    return { width: d.width, height: d.height, image: safeImage(String(d.image ?? '')), strokes };
  } catch {
    return emptyDrawing();
  }
}
