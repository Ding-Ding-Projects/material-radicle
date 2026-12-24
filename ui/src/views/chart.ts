// A small live line chart: smooth line, soft fill, time windows, pause, and a readable point.
import { svg, nothing } from 'lit';
import { html } from '../words';
import { Point, WINDOWS, inWindow, smoothPath } from '../records/chart-math';
import { redraw } from '../records/redraw';
import { chip, btn } from '../c';
import { t, tf } from '../i18n';
import { formatTime } from '../ui';

let span = WINDOWS[3][0];
let held: Point[] | null = null;
let at = -1;

export function liveChart(values: () => Point[]) {
  const now = Date.now();
  const live = values();
  const v = inWindow(held ?? live, WINDOWS.find(([id]) => id === span)![1], held ? (held.at(-1)?.at ?? now) : now);
  const controls = html`<div class="chip-row" role="group" aria-label=${t('chart.window')}>${WINDOWS.map(([id]) => chip(t(`chart.window.${id}`), span === id, () => { span = id; at = -1; redraw(); }))}
    ${btn(held ? t('chart.resume') : t('chart.pause'), () => { held = held ? null : live; redraw(); }, { kind: 'text', icon: held ? 'play_arrow' : 'pause' })}</div>`;
  if (v.length < 2) return html`${controls}<p class="muted">${live.length < 2 ? t('chart.waiting') : t('chart.emptyWindow')}</p>`;
  const w = 320, h = 96, max = Math.max(...v.map((p) => p.v), 1);
  const pts = v.map((p, i): [number, number] => [(i / (v.length - 1)) * w, h - (p.v / max) * (h - 12) - 6]);
  const d = smoothPath(pts);
  const newest = v[v.length - 1], change = newest.v - v[v.length - 2].v;
  const read = at >= 0 && at < v.length ? at : -1;
  const point = (i: number) => tf('chart.reading', { value: v[i].v, time: formatTime(v[i].at, { date: false, seconds: true, zone: false }) });
  const move = (i: number) => { at = Math.max(-1, Math.min(v.length - 1, i)); redraw(); };
  return html`${controls}<figure class="live-chart">
    <div class="chart-head"><span class="badge">${newest.v} ms</span> <span class="badge">${change > 0 ? `▲ ${tf('chart.slower', { ms: change })}` : change < 0 ? `▼ ${tf('chart.faster', { ms: -change })}` : `■ ${t('chart.same')}`}</span>
      ${held ? html`<span class="badge">${t('chart.paused')}</span>` : now - newest.at > 60_000 ? html`<span class="badge">${tf('chart.old', { time: formatTime(newest.at, { date: false, zone: false }) })}</span>` : nothing}</div>
    <div class="chart-plot" tabindex="0" role="application" aria-label=${tf('chart.label', { count: v.length, newest: newest.v, max })}
      @keydown=${(e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); move(read < 0 ? v.length - 1 : Math.max(0, read + (e.key === 'ArrowLeft' ? -1 : 1))); } else if (e.key === 'Escape') move(-1); }}
      @pointermove=${(e: PointerEvent) => { const box = (e.currentTarget as HTMLElement).getBoundingClientRect(); const i = Math.round(((e.clientX - box.left) / box.width) * (v.length - 1)); if (i !== at) move(i); }}
      @pointerleave=${() => move(-1)}>${svg`<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" preserveAspectRatio="none">
      <line x1="0" x2=${w} y1=${h / 2} y2=${h / 2} class="grid-line"></line>
      <path d="${d} L${w},${h} L0,${h} Z" class="fill"></path><path d=${d} class="line"></path>
      ${read >= 0 ? svg`<line x1=${pts[read][0]} x2=${pts[read][0]} y1="0" y2=${h} class="cross"></line><circle cx=${pts[read][0]} cy=${pts[read][1]} r="4" class="dot"></circle>` : svg`<circle cx=${pts.at(-1)![0]} cy=${pts.at(-1)![1]} r="4" class="dot pulse"></circle>`}</svg>`}</div>
    <p class="chart-tip" role="status">${read >= 0 ? point(read) : ''}</p>
    <figcaption>${tf('chart.summary', { newest: newest.v, max })}</figcaption></figure>`;
}
