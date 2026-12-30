// Shared parts for the boards. Every function returns markup with inline styles, so a person can
// still select and restyle any element on the canvas.
import { LISTBOX_CSS, LISTBOX_JS, listboxes } from './listbox.mjs';
import { MATERIAL_CSS, ACCENT, FONTS, KIND, MONO, buttonStyle, notch, onScale, v } from './material.mjs';
export { MONO, v };
const LINE = `1px solid ${v('outline-variant')}`;
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const HELMET = `<helmet>
<link rel="stylesheet" href="${FONTS}">
<style>
body{margin:0}
.mr *{box-sizing:border-box}
${MATERIAL_CSS}
.mr a{color:var(--md-sys-color-primary)}
.mr button,.mr summary,.mr label{-webkit-tap-highlight-color:transparent}
.mr button:not(:disabled),.mr summary{cursor:pointer}
.mr .row,.mr .bar{transition:background-color .2s var(--fade),width .5s var(--fade)}
@keyframes rise{from{opacity:0;transform:translateY(8px)}}
@keyframes pop{from{opacity:0;transform:scale(.9)}}
@keyframes sheet{from{transform:translateY(40%);opacity:0}}
@keyframes grow{from{transform:scaleX(0)}}
@keyframes draw{from{stroke-dashoffset:1}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{50%{transform:scale(1.7);opacity:.45}}
.strip{scrollbar-width:none}.strip::-webkit-scrollbar{display:none}
.mr[data-motion="off"] *,.mr[data-motion="off"] *::before,.mr[data-motion="off"] *::after{animation:none!important;transition:none!important}
@media (prefers-reduced-motion:reduce){.mr *,.mr *::before,.mr *::after{animation:none!important;transition:none!important}}
.mr-narrow{display:none!important}@media (max-width:700px){.mr-narrow{display:grid!important}.c-main{flex:1 1 calc(100% - 100px)!important}.c-end{width:auto!important;text-align:left!important}.c-end[data-l]::after{content:' ' attr(data-l)}.c-two{display:grid;grid-template-columns:1fr 1fr}}
.mr-more{display:none!important}
@media (max-width:700px){.mr-more{display:flex!important}.mr-rail a:not(.mr-four,.mr-more),.mr-fab{display:none!important}.mr:has(>.mr-over) .mr-shell{display:none!important}.mr-over{position:static!important;flex:1;padding:12px!important}.mr-shell{flex-direction:column-reverse!important;padding:0!important}.mr .mr-rail{position:sticky;bottom:0;z-index:3;width:100%!important;flex-direction:row!important;align-self:auto!important;padding:6px 8px!important;background:var(--card);gap:0!important}.mr .mr-rail a{flex:1;width:auto!important;min-width:0!important;min-height:52px}.mr-wide{display:none!important}.mr-main{padding:16px!important}.sheetp{border-radius:0!important}.mr button:not(.sm),.mr select,.mr input:not([type=checkbox],[type=radio]),.mr nav a,.mr header a,.mr a.b,.mr .hit{min-height:48px!important}.mr header a,.mr button[aria-label]{min-width:48px}.mr .inline{min-height:0!important}}
/* Navigation: an open rail with names beside the icons, a narrow rail when the window is smaller, a bar on phones. */
.mr-rail a{position:relative;display:flex;align-items:center;gap:12px;height:44px;padding:0 16px;border-radius:22px;text-decoration:none;font-size:14px;font-weight:500;color:${v('on-surface-variant')}!important;white-space:nowrap}
.mr-rail a .ms{font-size:24px;z-index:1}.mr-rail a>span:last-child{z-index:1}
.mr-rail a::before{content:'';position:absolute;inset:0;border-radius:inherit;transition:background-color .2s var(--fade)}.mr-rail a:hover::before{background:color-mix(in srgb,${v('on-surface')} 8%,transparent)}
.mr-rail a[data-on="true"]{color:var(--on-chosen)!important}.mr-rail a[data-on="true"]::before{background:var(--chosen)}.mr-rail a[data-on="true"] .ms{font-variation-settings:'FILL' 1}
@media (max-width:1180px){.mr-rail{width:88px!important;padding:0!important;align-items:center}.mr-rail a{flex-direction:column;gap:4px;width:80px;height:56px;padding:4px 0 0;font-size:12px;line-height:16px;border-radius:16px;justify-content:flex-start}.mr-rail a .ms{height:24px;margin-top:0}.mr-rail a::before{inset:0 12px auto;height:32px;border-radius:16px}.mr-rail a[data-on="true"]>span:last-child{color:${v('secondary')}}.mr-fab{width:56px!important;padding:0!important}.mr-fab>span:last-child{display:none}}
/* Open pages sit above the sheet like browser tabs: the open one is part of the sheet. */
.mr .tab{position:relative;display:flex;align-items:center;flex:none;height:40px;padding:0 16px;font-size:14px;font-weight:500;white-space:nowrap;color:${v('on-surface-variant')};border-radius:12px 12px 0 0}
.mr .tab:not([data-tab-on]):hover::before{content:'';position:absolute;inset:4px 2px;border-radius:12px;background:color-mix(in srgb,${v('on-surface')} 8%,transparent)}
.mr .tab[data-tab-on]{background:${v('surface')};color:${v('on-surface')};padding-right:6px;gap:6px}.mr .tab[data-tab-on]::before,.mr .tab[data-tab-on]::after{content:'';position:absolute;bottom:0;width:12px;height:12px;background:radial-gradient(circle at 0 0,transparent 11.6px,${v('surface')} 12px)}.mr .tab[data-tab-on]::before{left:-12px}.mr .tab[data-tab-on]::after{right:-12px;transform:scaleX(-1)}
/* Sections of one page: Material's primary tabs. */
.mr .sect a{position:relative;display:flex;align-items:center;gap:8px;flex:none;height:48px;padding:0 16px;text-decoration:none;font-size:14px;font-weight:500;white-space:nowrap;color:${v('on-surface-variant')};border-radius:12px 12px 0 0}.mr .sect a:hover{background:color-mix(in srgb,${v('on-surface')} 8%,transparent)}.mr .sect a[aria-current]{color:${v('primary')}}.mr .sect a[aria-current]::after{content:'';position:absolute;left:16px;right:16px;bottom:0;height:3px;border-radius:3px 3px 0 0;background:${v('primary')}}
</style>
</helmet>`;

export const ic = (n, size = 20, fill = 0, extra = '') => `<span class="ms" aria-hidden="true" style="font-size:${size}px;font-variation-settings:'FILL' ${fill};${extra}">${n}</span>`;

/** o: icon, kind, on (handler name), off (disabled), aria, big (48px), href, pressed, full */
export function btn(label, o = {}) {
  const kind = o.kind ?? 'tonal';
  const st = buttonStyle(kind, o) + (o.style ?? '');
  const inner = `${o.icon ? ic(o.icon, o.big ? 24 : 20) : ''}${label}`;
  if (o.href) return `<a class="b${kind === 'filled' ? ' shine' : ''}" href="${o.href}" style="${st}">${inner}</a>`;
  return `<button type="button" class="b${kind === 'filled' && !o.off ? ' shine' : ''}"${o.on ? ` onClick="{{ ${o.on} }}"` : ''}${o.off ? ' disabled="{{ true }}"' : ''}${o.offIf ? ` disabled="{{ ${o.offIf} }}"` : ''}${o.pressed ? ` aria-pressed="{{ ${o.pressed} }}"` : ''}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''} style="${st}">${inner}</button>`;
}
export const iconBtn = (icon, aria, o = {}) => `<button type="button" class="b" aria-label="${esc(aria)}"${o.on ? ` onClick="{{ ${o.on} }}"` : ''}${o.pressed ? ` aria-pressed="{{ ${o.pressed} }}"` : ''} style="width:${o.size ?? 40}px;height:${o.size ?? 40}px;border:0;border-radius:${(o.size ?? 40) / 2}px;background:transparent;color:${v('on-surface-variant')};display:inline-grid;place-items:center;flex:none;padding:0">${ic(icon, o.is ?? 20, o.fill ?? 0)}</button>`;
/** A filter. pressed is a value name from renderVals, or true/false for a fixed state. */
export const chip = (label, pressed, on, o = {}) => `<button type="button" class="b chip" aria-pressed="${typeof pressed === 'string' ? `{{ ${pressed} }}` : pressed}"${on ? ` onClick="{{ ${on} }}"` : ''} style="min-height:${o.big ? 48 : 32}px;padding:0 16px;border-radius:8px;border:1px solid ${v('outline-variant')};background:transparent;color:${v('on-surface-variant')};font:inherit;font-size:14px;font-weight:500;display:inline-flex;align-items:center;gap:8px;white-space:nowrap">${o.icon ? ic(o.icon, 18) : ''}${label}</button>`;
const TONE = {
  plain: `background:${v('surface-container-highest')};color:${v('on-surface-variant')}`,
  open: `background:${v('primary-container')};color:${v('on-primary-container')}`,
  merged: `background:${v('tertiary-container')};color:${v('on-tertiary-container')}`,
  ok: 'background:var(--add-bg);color:var(--add)', bad: 'background:var(--del-bg);color:var(--del)', warn: 'background:var(--warn-bg);color:var(--warn)',
};
export const badge = (t, tone = 'plain', icon) => `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:8px;font-size:12px;font-weight:500;line-height:20px;white-space:nowrap;${TONE[tone]}">${icon ? ic(icon, 14) : ''}${t}</span>`;
export const label = (t) => `<span style="padding:1px 8px;border-radius:8px;border:1px solid ${v('outline-variant')};font-size:12px;line-height:20px;white-space:nowrap">${t}</span>`;
export const code = (t, extra = '') => `<code style="${MONO};font-size:13px;overflow-wrap:anywhere;${extra}">${t}</code>`;
export const mut = (t, extra = '') => `<span style="color:${v('on-surface-variant')};font-size:13px;${extra}">${t}</span>`;
export const p = (t, extra = '') => `<p style="margin:0;font-size:14px;line-height:1.5;${extra}">${t}</p>`;
export const help = (t, extra = '') => p(t, `color:${v('on-surface-variant')};font-size:13px;${extra}`);
const HUE = { 'demo-alice': 255, 'demo-bo': 30, 'demo-chen': 160, you: 320 };
export const avatar = (n, s = 22) => `<span aria-hidden="true" style="width:${s}px;height:${s}px;border-radius:999px;display:inline-grid;place-items:center;flex:none;font-size:${Math.round(s / 2)}px;font-weight:500;color:#fff;background:oklch(.5 .14 ${HUE[n] ?? 250})">${n.replace('demo-', '')[0].toUpperCase()}</span>`;
/** An icon on one of Material's shapes, for the front of a row. tone is a colour role: primary, secondary, tertiary or error. */
export const shape = (icon, tone = 'primary', form = 'cookie', s = 44) => `<span aria-hidden="true" style="width:${s}px;height:${s}px;flex:none;display:grid;place-items:center;clip-path:var(--shape-${form});background:${v(`${tone}-container`)};color:${v(`on-${tone}-container`)}">${ic(icon, Math.round(s / 2), 1)}</span>`;
export const person = (n) => `<span style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap">${avatar(n)}${n}</span>`;
export const idc = (t) => `<button type="button" aria-label="Copy ${t}" style="min-height:32px;padding:0 12px;border:0;border-radius:8px;background:${v('surface-container-highest')};color:${v('on-surface')};${MONO};font-size:12.5px;display:inline-flex;align-items:center;gap:6px;white-space:nowrap">${t}${ic('content_copy', 14)}</button>`;

export const row = (inner, o = {}) => `<div style="display:flex;flex-wrap:${o.nowrap ? 'nowrap' : 'wrap'};align-items:${o.align ?? 'center'};gap:${o.gap ?? 8}px;${o.style ?? ''}">${inner}</div>`;
export const col = (inner, gap = 12, extra = '') => `<div style="display:grid;grid-template-columns:minmax(0,1fr);gap:${gap}px;min-width:0;${extra}">${inner}</div>`;
export const cols = (inner, min = 320, gap = 16) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(${min}px,100%),1fr));gap:${gap}px;align-items:start">${inner}</div>`;
export const split = (main, side, o = {}) => `<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start"><div style="flex:999 1 ${o.main ?? 520}px;min-width:0;display:flex;flex-direction:column;gap:16px">${main}</div><aside style="flex:1 1 ${o.side ?? 300}px;min-width:0;display:flex;flex-direction:column;gap:16px">${side}</aside></div>`;
let delay = 0;
export const resetDelay = () => { delay = 0; };
/** A panel. o: actions (right of the title), flush (no body padding), sub */
export function panel(title, body, o = {}) {
  const d = Math.min(delay++, 7) * 40;
  const head = title ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:56px;padding:8px 12px 8px 20px"><h2 style="margin:0;font-size:22px;line-height:28px;font-weight:500">${title}</h2>${o.count != null ? mut(o.count) : ''}<span style="flex:1"></span>${o.actions ?? ''}</div>` : '';
  return `<section${o.id ? ` id="${o.id}"` : ''} class="pane" style="min-width:0;border-radius:28px;overflow:hidden;animation:rise .4s var(--fade) ${d}ms backwards;${o.style ?? ''}">${head}<div style="${o.flush ? `padding:${title ? 0 : 8}px 8px 8px` : `padding:${title ? 4 : 20}px 20px 20px;display:grid;grid-template-columns:minmax(0,1fr);gap:${o.gap ?? 12}px`}">${body}</div></section>`;
}
export const li = (inner, o = {}) => `<li class="row"${o.on ? ` data-on="{{ ${o.on} }}"` : ''} style="display:flex;flex-wrap:${o.nowrap ? 'nowrap' : 'wrap'};align-items:center;gap:6px 12px;min-height:${Math.max(o.h ?? 56, 52)}px;padding:8px 16px;background:var(--row);border-radius:4px;${o.style ?? ''}">${inner}</li>`;
/** Facts as tiles, for the pane that leads a page. A pair may hold a third value, 'wide' or 'big'. */
export const tiles = (pairs, min = 150) => `<dl style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(${min}px,100%),1fr));gap:4px;margin:0;border-radius:20px;overflow:hidden">${pairs.map(([k, x, how]) => `<div style="min-width:0;padding:12px 16px;border-radius:4px;background:var(--row);${how === 'wide' ? 'grid-column:1/-1' : ''}"><dt style="font-size:12px;line-height:16px;font-weight:500;color:${v('on-surface-variant')}">${k}</dt><dd style="margin:4px 0 0;overflow-wrap:anywhere;${how === 'big' ? 'font-size:36px;line-height:44px;font-weight:500;font-variation-settings:var(--type-emphasis)' : 'font-size:16px;line-height:24px'}">${x}</dd></div>`).join('')}</dl>`;
/** Peers, one shape each: filled ones are connected, open rings are being tried. */
export const beads = (on, off, aria) => `<div role="img" aria-label="${esc(aria)}" style="display:flex;flex-wrap:wrap;gap:6px">${Array.from({ length: on + off }, (_, i) => `<span style="width:22px;height:22px;${i < on ? `clip-path:var(--shape-${['cookie', 'sunny', 'clover', 'soft'][i % 4]});background:${v(['primary', 'secondary', 'tertiary'][i % 3])}` : `border-radius:99px;border:2px dashed ${v('outline')}`}"></span>`).join('')}</div>`;
export const list = (items) => `<ul class="seg-list">${items.join('')}</ul>`;
export const grow = (inner, basis = 240) => `<div style="flex:1 1 ${basis}px;min-width:0">${inner}</div>`;
export const facts = (pairs) => `<dl style="display:grid;grid-template-columns:minmax(84px,max-content) minmax(0,1fr);gap:8px 16px;margin:0;font-size:14px;align-items:center">${pairs.map(([k, x]) => `<dt style="color:${v('on-surface-variant')};font-size:13px">${k}</dt><dd style="margin:0;min-width:0;overflow-wrap:anywhere">${x}</dd>`).join('')}</dl>`;
export const table = (heads, rows, min = 560) => `<div style="overflow-x:auto;background:var(--row);border-radius:16px"><table style="width:100%;min-width:${min}px;border-collapse:collapse;font-size:14px"><thead><tr>${heads.map((h) => `<th scope="col" style="padding:12px 16px;text-align:left;font-size:12px;font-weight:500;color:${v('on-surface-variant')};white-space:nowrap">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td style="padding:8px 16px;height:52px;border-top:${LINE}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
let fid = 0;
/** Moves the counter behind field ids and says where it was. */
export const fieldBase = (n) => { const was = fid; fid = n; return was; };
/** A labelled input. o: help, error, type, icon, rows, on (onInput), bind (value name), ph */
export function field(l, value = '', o = {}) {
  const id = `f${++fid}`;
  const st = o.mono ? `${MONO};font-size:14px` : '';
  const val = o.bind ? ` value="{{ ${o.bind} }}" onInput="{{ ${o.on} }}" onChange="{{ ${o.on} }}"` : '';
  const d = o.help || o.error ? ` aria-describedby="${id}h"` : '';
  const ctl = o.rows ? `<textarea id="${id}" rows="${o.rows}"${d}${o.bind ? val : ''} style="${st}">${o.bind ? '' : esc(value)}</textarea>`
    : `<input id="${id}" type="${o.type ?? 'text'}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.auto ? ` autocomplete="${o.auto}"` : ''}${d}${o.bind ? val : ` value="${esc(value)}"`} style="${st}">`;
  return `<div style="flex:1 1 ${o.w ?? 220}px;min-width:0;display:flex;flex-direction:column;gap:4px;padding-top:6px">${notch(id, l, ctl, o.error)}${o.error ? `<span id="${id}h" style="padding:0 16px;font-size:12px;line-height:16px;color:${v('error')};display:flex;gap:4px;align-items:center">${ic('error', 16)}${o.error}</span>` : o.help ? `<span id="${id}h" style="padding:0 16px;font-size:12px;line-height:16px;color:${v('on-surface-variant')}">${o.help}</span>` : ''}</div>`;
}
export function select(l, options, o = {}) {
  const id = `f${++fid}`;
  return `<div style="flex:1 1 ${o.w ?? 180}px;min-width:0;display:flex;flex-direction:column;gap:4px;padding-top:6px">${notch(id, l, `<select id="${id}">${options.map((x) => `<option>${x}</option>`).join('')}</select>`)}${o.help ? `<span style="padding:0 16px;font-size:12px;line-height:16px;color:${v('on-surface-variant')}">${o.help}</span>` : ''}</div>`;
}
/** A switch row bound to a boolean value name, or fixed with true/false. */
export const toggle = (l, on, o = {}) => `<button type="button" role="switch" aria-checked="${typeof on === 'string' ? `{{ ${on} }}` : on}"${o.on ? ` onClick="{{ ${o.on} }}"` : ''} style="width:100%;min-height:48px;padding:6px 0;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;text-align:left;display:flex;align-items:center;gap:12px"><span style="flex:1;min-width:0"><span style="font-weight:500">${l}</span>${o.help ? `<span style="display:block;font-size:12.5px;line-height:1.4;color:${v('on-surface-variant')}">${o.help}</span>` : ''}</span><span class="sw" aria-hidden="true"></span></button>`;
/** One choice of several. on is a boolean value name. */
export const radio = (l, d, on, pick, extra = '') => `<button type="button" role="radio" aria-checked="{{ ${on} }}" onClick="{{ ${pick} }}" class="opt" style="width:100%;text-align:left;min-height:48px;padding:12px 16px;border:0;border-radius:4px;background:var(--row);color:inherit;font:inherit;display:flex;gap:16px;align-items:flex-start"><span class="rd" aria-hidden="true"></span><span style="flex:1;min-width:0"><span style="font-size:14px;font-weight:600">${l}</span><span style="display:block;margin-top:2px;font-size:13px;line-height:1.4;color:${v('on-surface-variant')}">${d}</span>${extra}</span></button>`;
export const check = (aria, on, click, style = '') => `<input type="checkbox" aria-label="${esc(aria)}"${typeof on === 'string' ? ` checked="{{ ${on} }}" onChange="{{ ${click} }}"` : on ? ' checked="{{ true }}"' : ''} style="${style}">`;
/** Progress. The part that is done is a wave while it moves, with a gap and a stop dot after it. */
export const bar = (pct, tone = 'primary', bind) => `<div style="display:flex;align-items:center;gap:4px;height:10px"><div class="bar wavy" style="width:${bind ? `{{ ${bind} }}` : pct + '%'};flex:none;max-width:100%;${tone === 'primary' ? '' : `background:${v(tone)};`}transform-origin:left"></div><div style="flex:1;min-width:0;height:4px;border-radius:2px;background:${v('secondary-container')};display:flex;justify-content:flex-end;overflow:hidden"><span style="width:4px;height:4px;border-radius:2px;background:${v(tone)}"></span></div></div>`;
export const dot = (tone = 'ok', live) => `<span aria-hidden="true" style="width:8px;height:8px;border-radius:999px;flex:none;background:${tone === 'ok' ? 'var(--add)' : tone === 'bad' ? 'var(--del)' : tone === 'warn' ? 'var(--warn)' : v('outline')};${live ? 'animation:pulse 1.8s ease-in-out infinite' : ''}"></span>`;
export const pre = (t, extra = '') => `<pre style="margin:0;padding:12px 14px;border-radius:16px;background:${v('surface-container-high')};${MONO};font-size:13px;line-height:1.6;overflow-x:auto;white-space:pre;${extra}">${t}</pre>`;
export const note = (icon, t, tone = 'plain', actions = '') => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:12px 16px;border-radius:16px;font-size:14px;line-height:20px;${TONE[tone]}">${ic(icon, 20)}<span style="flex:1 1 160px">${t}</span>${actions}</div>`;
export const iff = (name, html, show = true) => `<sc-if value="{{ ${name} }}" hint-placeholder-val="{{ ${show} }}">${html}</sc-if>`;
export const kbd = (t) => `<kbd style="${MONO};font-size:12px;padding:1px 6px;border-radius:5px;background:${v('surface-container-highest')};border:${LINE}">${t}</kbd>`;
export const more = (summary, body, open) => `<details${open ? ' open="{{ true }}"' : ''}><summary style="min-height:44px;display:flex;align-items:center;gap:6px;font-size:14px;font-weight:600;list-style:none">${ic('expand_more', 20)}${summary}</summary><div style="display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:4px 0 8px">${body}</div></details>`;

/** One diff line. t: ' ', '+', '-'. o: pick (handler), on (selected value name) */
export function dl(a, b, t, text, o = {}) {
  const bg = t === '+' ? 'var(--add-bg)' : t === '-' ? 'var(--del-bg)' : 'transparent';
  const c = t === '+' ? 'var(--add)' : t === '-' ? 'var(--del)' : v('on-surface-variant');
  const num = (n) => `<span style="width:40px;flex:none;text-align:right;padding-right:8px;color:${v('on-surface-variant')};user-select:none">${n ?? ''}</span>`;
  return `<div${o.on ? ` data-on="{{ ${o.on} }}" class="line"` : ''} style="display:flex;align-items:center;min-height:24px;background:${bg};${MONO};font-size:13px;line-height:22px">${o.lead ?? ''}${num(a)}${num(b)}<span aria-label="${t === '+' ? 'added' : t === '-' ? 'removed' : 'unchanged'}" style="width:18px;flex:none;color:${c};font-weight:600">${t === ' ' ? '&nbsp;' : t}</span><span style="white-space:pre;flex:1">${esc(text)}</span>${o.tail ?? ''}</div>`;
}
export const hunk = (t, actions = '') => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:2px 12px;min-height:34px;${MONO};font-size:12.5px;color:${v('on-surface-variant')};background:${v('surface-container')}"><span style="flex:1">${t}</span>${actions}</div>`;
export const fileHead = (state, path, add, del, actions = '') => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:44px;padding:4px 12px 4px 16px;border-bottom:${LINE};background:${v('surface-container-low')}">${badge(state)}${code(path, 'font-weight:500')}<span style="font-size:13px;font-weight:600"><span style="color:var(--add)">+${add}</span> <span style="color:var(--del)">-${del}</span></span><span style="flex:1"></span>${actions}</div>`;

export const PAGES = [['Home', 'home', 'Main'], ['Repositories', 'folder_open', 'Repositories'], ['Inbox', 'inbox', 'Inbox'], ['Git', 'account_tree', 'Git'], ['Nodes', 'hub', 'Network'], ['Identity', 'fingerprint', 'Identity'], ['Account', 'account_circle', 'Account'], ['Hosts', 'lan', 'Connect-Host'], ['Confusion', 'contact_support', 'Confusion'], ['Codex reset meter', 'timelapse', 'Reset-Meter'], ['History', 'history', 'History'], ['Changelog', 'update', 'Changelog'], ['Help', 'menu_book', 'Help'], ['Settings', 'settings', 'Settings']];
const LINKS = new Set(['Home', 'Repositories', 'Inbox', 'Git', 'Nodes', 'Identity', 'Account', 'Hosts', 'Confusion', 'Codex reset meter', 'History', 'Changelog', 'Help', 'Settings']);
/** The page of what is going on is named by one picture, with a plain name for screen readers. */
const CHICK = new Set(['Confusion', 'Right now']);
const shown = (n, name) => (CHICK.has(n) ? '<span role="img" aria-label="Help with confusing parts">🐤</span>' : name(n));
const BRAND = `<span style="display:flex;align-items:center;gap:10px;font-weight:500;font-size:22px;line-height:28px;white-space:nowrap;color:${v('on-surface-variant')}">${`<span aria-hidden="true" style="width:32px;height:32px;clip-path:var(--shape-cookie);background:${v('primary')};color:${v('on-primary')};display:grid;place-items:center">${ic('hub', 20)}</span>`}Radicle</span>`;
const topLink = (href, aria, icon, extra = '') => `<a href="${href}" aria-label="${aria}" style="position:relative;width:40px;height:40px;display:grid;place-items:center;color:${v('on-surface-variant')}">${ic(icon, 24)}${extra}</a>`;
export const titleBar = (o = {}) => `<header class="mr-bar" style="min-height:64px;display:flex;align-items:center;gap:12px;padding:8px 12px 8px 16px">
<span class="mr-brand" style="display:flex;align-items:center;gap:8px;flex:none"><span class="mr-wide">${iconBtn('menu', 'Show or hide page names', { is: 24 })}</span>${BRAND}</span><span class="mr-wide">${badge('Sample data', 'merged')}</span>
<a class="mr-wide mr-find" href="Command-Palette.dc.html" style="flex:1;max-width:720px;height:48px;border-radius:24px;background:${v('surface-container-high')};display:flex;align-items:center;gap:12px;padding:0 16px;color:${v('on-surface-variant')};text-decoration:none;font-size:16px;white-space:nowrap;overflow:hidden">${ic('search', 24)}<span style="flex:1;overflow:hidden;text-overflow:ellipsis">${o.find ?? 'Search pages, settings, repositories and actions'}</span>${kbd('Ctrl+Shift+F')}</a>
<span style="margin-left:auto;display:flex;align-items:center;gap:4px"><a href="${o.now ?? 'Confusion.dc.html'}" class="mr-wide" style="display:flex;align-items:center;gap:8px;padding:0 12px;height:40px;font-size:14px;font-weight:500;color:${v('on-surface-variant')};text-decoration:none;white-space:nowrap">${o.idle ? ic(o.idle, 20) : '<span class="busy" style="font-size:20px"></span>'}${o.busy ?? '2 working'}</a><a class="mr-narrow" href="Command-Palette.dc.html" aria-label="Search" style="width:48px;height:48px;place-items:center;color:${v('on-surface-variant')}">${ic('search', 24)}</a>${o.access ?? topLink('Accessibility-Tools.dc.html', 'Accessibility tools', 'accessibility_new')}${topLink(o.bell ?? 'Notification-Centre.dc.html', 'Notifications, 3 unread', 'notifications', `<span style="position:absolute;top:4px;left:20px;min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:${v('error')};color:${v('on-error')};font-size:11px;line-height:16px;font-weight:500;text-align:center">3</span>`)}<a href="${o.me ?? 'Account'}.dc.html" aria-label="Account, demo-alice" style="width:40px;height:40px;display:grid;place-items:center;text-decoration:none">${avatar('demo-alice', 32)}</a>
<span class="mr-wide" style="display:flex;margin-left:8px">${iconBtn('remove', 'Minimise')}${iconBtn('crop_square', 'Maximise', { is: 18 })}${iconBtn('close', 'Close window')}</span></span></header>`;
/** The app frame. nav: active page name. tabs: extra open tabs. tab: active tab. strip, rail: markup used in place of the tabs or the page links. */
export function app(o, body) {
  const pages = o.pages ?? PAGES, name = o.name ?? ((n) => n);
  const tabs = o.allTabs ?? ['Home', 'Repositories', 'Inbox', ...(o.tabs ?? []), 'Nodes', 'Settings'];
  if (!tabs.includes(o.tab ?? o.nav)) tabs.push(o.tab ?? o.nav);
  const act = o.tab ?? o.nav;
  const link = ([n, i, f]) => { const four = pages.slice(0, 4).map(([x]) => x); const on = n === o.nav || (n === 'More' && !four.includes(o.nav)); return `<a class="${n === 'More' ? 'mr-more' : four.includes(n) ? 'mr-four' : ''}" href="${f && (o.pages || LINKS.has(n) || n === 'More') ? `${f}.dc.html` : '#'}"${on && n !== 'More' ? ' aria-current="page"' : ''} data-on="${on}"${CHICK.has(n) ? ' aria-label="Help with confusing parts"' : ''}>${CHICK.has(n) ? '<span aria-hidden="true" style="width:24px;font-size:20px;line-height:24px;text-align:center">🐤</span>' : `${ic(i, 24)}<span>${name(n)}</span>`}</a>`; };
  return `${titleBar(o)}
<div class="mr-shell" style="flex:1;display:flex;min-height:0;gap:0;padding:0 12px 12px 0"><nav class="mr-rail" aria-label="Main" style="width:232px;flex:none;align-self:flex-start;display:flex;flex-direction:column;gap:2px;padding:0 12px"><a class="b mr-fab" href="${o.fab ?? 'New-Repository'}.dc.html" style="height:56px;margin:0 0 14px;padding:0 20px 0 16px;align-self:flex-start;border-radius:16px;background:${v('primary-container')};color:${v('on-primary-container')}!important;font-size:16px;box-shadow:none">${ic('add', 24)}<span>New repository</span></a>${o.rail ?? [...pages, ['More', 'more_horiz', o.more ?? 'New-Tab-Catalog']].map(link).join('')}</nav>
<div style="flex:1;min-width:0;display:flex;flex-direction:column"><div style="display:flex;align-items:center;padding:0 12px 0 24px;height:40px"><div class="strip" style="display:flex;align-items:flex-end;min-width:0;overflow-x:auto;padding:0 12px;margin-left:-12px">${o.strip ?? tabs.map((n) => `<span class="tab"${n === act ? ' data-tab-on' : ''}>${shown(n, name)}${n === act ? iconBtn('close', `Close ${n}`, { size: 28, is: 18 }) : ''}</span>`).join('')}</div><a class="hit" href="${o.more ?? 'New-Tab-Catalog'}.dc.html" aria-label="New tab" style="width:32px;height:32px;margin-left:2px;flex:none;display:grid;place-items:center;border-radius:16px;color:${v('on-surface-variant')}">${ic('add', 20)}</a></div>
<div class="sheetp" style="flex:1;min-width:0;display:flex;flex-direction:column;border-radius:28px"><main class="mr-main" style="flex:1;padding:28px 32px 36px;display:flex;flex-direction:column;gap:16px;min-width:0">${body}</main></div></div></div>${o.over ?? ''}`;
}
export const head = (title, sub, actions = '') => { resetDelay(); return `<header style="display:flex;flex-wrap:wrap;align-items:center;gap:12px 16px"><div style="flex:1 1 320px;min-width:0"><h1 style="margin:0;font-size:32px;line-height:40px;font-weight:500;overflow-wrap:anywhere">${title}</h1><p style="margin:4px 0 0;font-size:16px;line-height:24px;color:${v('on-surface-variant')}">${sub}</p></div>${actions ? row(actions) : ''}</header>`; };
/** Controls that only switch what the board shows. They are not part of the product. */
export const boardOnly = (chips) => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:6px 12px;border:1px dashed ${v('outline')};border-radius:14px">${mut('On this board only')}${chips}</div>`;
export const subTabs = (aria, items, active) => `<nav aria-label="${aria}" class="strip sect" style="display:flex;max-width:100%;overflow-x:auto;border-bottom:${LINE}">${items.map(([n, i, c, f]) => `<a href="${f ? f + '.dc.html' : '#'}"${n === active ? ' aria-current="page"' : ''}>${ic(i, 20, n === active ? 1 : 0)}${n}${c ? `<span style="min-width:16px;padding:0 5px;border-radius:8px;background:${v('secondary-container')};color:${v('on-secondary-container')};font-size:11px;line-height:16px;text-align:center">${c}</span>` : ''}</a>`).join('')}</nav>`;
export const repoHead = (active, actions = '') => `${head('demo-garden', 'A tiny static site generator', actions || btn('Clone', { icon: 'content_copy' }) + btn('Watch', { kind: 'text', icon: 'notifications_active' }) + btn('Fork', { kind: 'text', icon: 'fork_right' }))}
${row(`${idc('rad:z3dem…Zr4L')}${badge('Public')}${mut('42 seeding')}${mut('Delegates')}${person('demo-alice')}${person('demo-bo')}${mut('Threshold 1')}`, { gap: 12, style: 'font-size:13px' })}
${subTabs('Repository sections', [['Source', 'code', 0, 'Source'], ['Commits', 'commit'], ['Issues', 'adjust', 2, 'Issues'], ['Patches', 'merge', 1, 'Patches'], ['Peers', 'group'], ['Activity', 'bolt'], ['Network', 'sync', 0, 'Repository-Network'], ['Git', 'account_tree', 0, 'Git']], active)}`;
export const gitHead = (active, actions) => `${head('demo-garden', `Working copy on the host. On ${code('main')}, tracks ${code('rad/main')}, 2 ahead, 0 behind.`, actions)}
${subTabs('Git sections', [['Changes', 'edit_note', 5, 'Git'], ['History', 'timeline', 0, 'Git-Graph'], ['Branches', 'account_tree'], ['Stash, tags and more', 'inventory_2'], ['Cheap LFS', 'cloud_upload', 0, 'Cheap-LFS'], ['Radicle', 'hub']], active)}`;
/** A centred dialog over the page. */
export const dialog = (title, body, actions, o = {}) => `<div class="mr-over" style="position:absolute;inset:0;z-index:20;background:rgb(0 0 0 / .32);display:flex;align-items:flex-start;justify-content:center;padding:${o.top ?? 120}px 12px 12px"><div role="dialog" aria-modal="true" aria-label="${esc(title)}" class="float" style="width:min(${o.w ?? 480}px,100%);border-radius:28px;animation:pop .4s var(--spring) backwards;overflow:hidden"><div style="padding:24px;display:grid;grid-template-columns:minmax(0,1fr);gap:16px"><h2 style="margin:0;font-size:24px;line-height:32px;font-weight:500">${title}</h2>${body}${actions ? row(actions, { style: 'justify-content:flex-end;padding-top:8px' }) : ''}</div></div></div>`;
/** A page with no app frame: setup, sign in, appliance console. */
export const plainFrame = (body, o = {}) => `<header style="min-height:64px;display:flex;align-items:center;gap:12px;padding:8px 24px">${BRAND}<span style="flex:1"></span>${o.right ?? ''}</header><main class="mr-main" style="flex:1;display:flex;flex-direction:column;align-items:center;padding:40px 24px">${body}</main>`;

/** Wraps a body in the full board file. */
export function file(b, h) {
  const props = { accent: { editor: 'color', default: ACCENT, section: 'Look' }, motion: { editor: 'boolean', default: true, section: 'Look' }, dark: { editor: 'boolean', default: false, section: 'Look' }, ...(b.props ?? {}), $preview: { width: b.w ?? 1440, height: h } };
  const size = b.phone ? `width:${b.w}px;height:${h}px;overflow:hidden` : `min-height:${b.min ?? 860}px`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(b.title)}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
${HELMET.replace('</style>', `${LISTBOX_CSS}\n${b.css ?? ''}</style>`)}
<div class="mr" ref="{{ rootRef }}" data-motion="{{ motionState }}" data-dark="{{ darkState }}" style="${size};position:relative;display:flex;flex-direction:column;color:${v('on-surface')};font-family:'Google Sans Flex','Google Sans',system-ui,sans-serif;font-size:14px">
${onScale(listboxes(b.body))}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='${JSON.stringify(props)}'>
class Component extends DCLogic {
  state = ${b.state ?? '{}'};
  rootRef = (el) => { this.root = el; this.paint(); };
  paint() { if (this.root) { const c = this.state.tint || (this.props.accent ?? '${ACCENT}'); this.root.style.setProperty('--accent', c); this.root.dataset.own = c.toLowerCase() === '${ACCENT}' ? 'off' : 'on'; } this.lists(); }
${LISTBOX_JS}  componentDidMount() { this.paint(); this.root?.querySelectorAll('[data-tab-on]').forEach((t) => { const s = t.parentElement; s.scrollLeft = t.offsetLeft - s.offsetLeft - (s.clientWidth - t.offsetWidth) / 2; }); }
  componentDidUpdate() { this.paint();${b.methods ? ' this.settle();' : ''} }
${b.methods ?? ''}  renderVals() {
    const s = this.state;
    const set = (patch) => () => this.setState(patch);
    const flip = (key) => () => this.setState({ [key]: !this.state[key] });
    return {
      rootRef: this.rootRef,
      motionState: (this.props.motion ?? true) ? 'on' : 'off',
      darkState: (this.props.dark ?? false) ? 'on' : 'off',
${(b.vals ?? '').trim().split('\n').filter(Boolean).map((l) => '      ' + l.trim()).join('\n')}
    };
  }
}
</script>
</body>
</html>
`;
}

/** The two-key confirmation: typing the word and turning a switch free the slider, and only the whole way does it. State needs typed, turned and slid. */
export const twoKeys = (word, action) => {
  const line = (n, on, label, control) => `<div style="display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:16px;background:{{ ${on}Bg }}"><span aria-hidden="true" style="flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:${v('surface-container-highest')};font-weight:600">{{ ${on}Mark }}</span><div style="flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px"><span>${label}</span>${control}</div></div>`;
  return `${line(1, 'k1', `First key: type ${word}`, `<input aria-label="First key: type ${word}" value="{{ typed }}" onInput="{{ setTyped }}" onChange="{{ setTyped }}" autocomplete="off" style="flex:1 1 160px;min-width:0;min-height:44px;padding:0 12px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};color:${v('on-surface')};font:inherit">`)}
${line(2, 'k2', 'Second key: turn it on', `<button type="button" role="switch" aria-label="Second key: turn it on" aria-checked="{{ turned }}" onClick="{{ turn }}" style="width:52px;height:32px;min-height:32px;padding:0;border:2px solid ${v('outline')};border-radius:16px;background:{{ turnBg }};position:relative"><span aria-hidden="true" style="position:absolute;top:4px;left:{{ turnX }};width:20px;height:20px;border-radius:50%;background:{{ turnDot }};transition:left .18s"></span></button>`)}
<div style="position:relative;height:56px;border-radius:28px;overflow:hidden;display:grid;place-items:center;font-weight:500;background:${v('error-container')};color:${v('on-error-container')};opacity:{{ slideDim }}"><span aria-hidden="true" style="position:absolute;inset:0 auto 0 0;width:{{ slideW }};border-radius:28px;background:color-mix(in srgb, ${v('error')} 45%, transparent)"></span><span aria-hidden="true" style="position:relative;padding:0 60px;text-align:center">Slide all the way to ${action}</span><span aria-hidden="true" style="position:absolute;top:4px;left:{{ slideX }};width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:${v('error')};color:${v('on-error')}">${ic('chevron_right', 28)}</span><input type="range" min="0" max="100" value="{{ slid }}" disabled="{{ locked2 }}" aria-label="Slide all the way to ${action}" onInput="{{ slide }}" onChange="{{ slide }}" onPointerUp="{{ slideBack }}" style="position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0"></div>`;
};
export const twoKeyVals = (word, done) => String.raw`typed: s.typed, setTyped: (e) => this.setState({ typed: e.target.value, slid: 0 }), turned: s.turned, turn: () => this.setState({ turned: !s.turned, slid: 0 }), k1Mark: s.typed === '${word}' ? '✓' : '1', k2Mark: s.turned ? '✓' : '2', k1Bg: s.typed === '${word}' ? 'var(--md-sys-color-secondary-container)' : 'var(--md-sys-color-surface-container-low)', k2Bg: s.turned ? 'var(--md-sys-color-secondary-container)' : 'var(--md-sys-color-surface-container-low)', turnBg: s.turned ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-surface-container-highest)', turnDot: s.turned ? 'var(--md-sys-color-on-primary)' : 'var(--md-sys-color-outline)', turnX: s.turned ? '24px' : '4px', slid: s.slid, locked2: s.typed !== '${word}' || !s.turned, slideDim: s.typed === '${word}' && s.turned ? 1 : 0.5, slideW: 'calc(56px + (100% - 56px) * ' + s.slid / 100 + ')', slideX: 'calc(4px + (100% - 56px) * ' + s.slid / 100 + ')', slideBack: () => { if (this.state.slid < 100) this.setState({ slid: 0 }); }, slide: (e) => { const slid = Number(e.target.value); if (slid < 100) return this.setState({ slid }); ${done} },`;
