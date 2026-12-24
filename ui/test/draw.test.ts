import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'lit';
import { erase, extend, lockAngle, parseDrawing, toSvg, widthAt, Stroke, TOOLS, emptyDrawing } from '../src/draw/model';
import { beginStroke, moveStroke, endStroke, undo, redo, currentDrawing, resetDrawing, drawView, setTool, openPicture, DRAW_KEY } from '../src/views/draw';
import { PAGES } from '../src/pages';
import { buildCommands } from '../src/commands';
import { settings, defaults } from '../src/settings';
import { hasKey } from '../src/i18n';

const line = (tool: Stroke['tool'] = 'pen'): Stroke => {
  const s: Stroke = { tool, ink: '#d32f2f', pts: [] };
  extend(s, { x: 0, y: 0 }, 1);
  extend(s, { x: 200, y: 0 }, 1);
  return s;
};

beforeEach(() => { resetDrawing(); settings.set({ ...defaults }); setTool('pen'); });

describe('drawing', () => {
  it('has seven pens and an eraser, each with its own key', () => {
    expect(TOOLS.length).toBe(8);
    expect(new Set(TOOLS.map((x) => x.key)).size).toBe(8);
    for (const x of TOOLS) expect(hasKey(`draw.tool.${x.id}`)).toBe(true);
  });
  it('thins with speed for soft nibs only, and locks to eight directions', () => {
    expect(widthAt('pen', { x: 0, y: 0 }, { x: 60, y: 0 }, 1)).toBeLessThan(widthAt('pen', { x: 0, y: 0 }, { x: 1, y: 0 }, 1));
    expect(widthAt('fine', { x: 0, y: 0 }, { x: 60, y: 0 }, 1)).toBe(2);
    expect(lockAngle({ x: 0, y: 0 }, { x: 100, y: 8 }).y).toBe(0);
  });
  it('rubs out only the part under the eraser, in the file as well', () => {
    const out = erase([line('fine')], { x: 100, y: 0 }, 20);
    expect(out.length).toBe(2);
    const svg = toSvg({ ...emptyDrawing(), strokes: out });
    expect(svg.match(/<polyline/g)?.length).toBe(2);
    expect(erase(out, { x: 100, y: 300 }, 5)).toBe(out);
  });
  it('keeps strokes, undoes and redoes', () => {
    beginStroke({ x: 10, y: 10 });
    moveStroke({ x: 90, y: 40 });
    endStroke();
    expect(parseDrawing(localStorage.getItem(DRAW_KEY)).strokes.length).toBe(1);
    undo();
    expect(currentDrawing().strokes.length).toBe(0);
    redo();
    expect(currentDrawing().strokes.length).toBe(1);
  });
  it('draws from the keyboard on its own page', () => {
    const host = document.createElement('div');
    const update = () => render(drawView(update), host);
    update();
    const board = host.querySelector('.draw-board')!;
    for (const key of [' ', 'ArrowRight', 'ArrowDown', ' ']) board.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    expect(currentDrawing().strokes.length).toBe(1);
    expect(host.querySelector('[role="toolbar"]')).not.toBeNull();
  });
  it('refuses files that are not pictures and damaged or unsafe stored drawings', async () => {
    expect(await openPicture(new Blob(['x'], { type: 'text/html' }))).toBe(false);
    expect(parseDrawing('nonsense').strokes).toEqual([]);
    expect(parseDrawing(JSON.stringify({ width: 1, height: 1, image: 'javascript:1', strokes: [{ tool: 'evil', pts: [] }] }))).toMatchObject({ image: '', strokes: [] });
    expect(toSvg({ ...emptyDrawing(), image: '"/><script>' })).not.toContain('script');
  });
  it('is a page with a command', () => {
    expect(PAGES.map((p) => p.id)).toContain('draw');
    expect(buildCommands().map((c) => c.id)).toContain('page:draw');
  });
});
