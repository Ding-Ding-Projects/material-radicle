// A small live line chart: smooth line, soft fill, a pulsing dot on the newest value.
import { svg } from 'lit';
import { html } from '../words';

export function liveChart(values: () => number[]) {
  const v = values();
  if (v.length < 2) return html`<p class="muted">Waiting for a few answers from the node to draw the chart.</p>`;
  const w = 320, h = 96, max = Math.max(...v, 1);
  const pts = v.map((y, i) => [(i / (v.length - 1)) * w, h - (y / max) * (h - 12) - 6]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return html`<figure class="live-chart">${svg`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Latest ${v.length} response times, newest ${v[v.length - 1]} milliseconds">
    <path d="${d} L${w},${h} L0,${h} Z" class="fill"></path><path d=${d} class="line"></path>
    <circle cx=${last[0]} cy=${last[1]} r="4" class="dot"></circle></svg>`}
    <figcaption>Newest ${v[v.length - 1]} ms · slowest ${max} ms</figcaption></figure>`;
}
