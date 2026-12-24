// Shared parts for the boards. Every function returns markup with inline styles, so a person can
// still select and restyle any element on the canvas.
export const v = (n) => `var(--md-sys-color-${n})`;
const LINE = `1px solid ${v('outline-variant')}`;
export const MONO = `font-family:'Roboto Mono',ui-monospace,monospace`;
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const HELMET = `<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto+Flex:opsz,wght@8..144,300..900&amp;family=Roboto+Mono:wght@400;500;600&amp;family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,400..600,0..1,0&amp;display=block">
<style>
body{margin:0}
.mr{--accent:#4d4fc5;--md-sys-color-primary:var(--accent);--md-sys-color-on-primary:#fff;--md-sys-color-primary-container:color-mix(in srgb,var(--accent) 18%,#fff);--md-sys-color-on-primary-container:color-mix(in oklab,var(--accent) 55%,#000);--md-sys-color-secondary-container:color-mix(in srgb,var(--accent) 15%,#f4f2f8);--md-sys-color-on-secondary-container:color-mix(in oklab,var(--accent) 30%,#14141c);--md-sys-color-tertiary-container:#ffd8e9;--md-sys-color-on-tertiary-container:#5c1e44;--md-sys-color-surface:#fcf8ff;--md-sys-color-surface-container-low:#f6f2fc;--md-sys-color-surface-container:#f0ecf6;--md-sys-color-surface-container-high:#eae6f0;--md-sys-color-surface-container-highest:#e5e1eb;--md-sys-color-on-surface:#1b1b21;--md-sys-color-on-surface-variant:#47464f;--md-sys-color-outline:#777680;--md-sys-color-outline-variant:#c8c5d0;--md-sys-color-error:#ba1a1a;--md-sys-color-on-error:#fff;--md-sys-color-error-container:#ffdad6;--md-sys-color-on-error-container:#690005;--md-sys-color-inverse-surface:#303036;--md-sys-color-inverse-on-surface:#f3eff7;--add:#1a5e2a;--add-bg:#d9f0dc;--del:#a3140f;--del-bg:#ffe3e0;--warn:#6b4a00;--warn-bg:#ffe9b8}
.mr[data-dark="on"]{color-scheme:dark;--md-sys-color-primary:color-mix(in oklab,var(--accent) 42%,#fff);--md-sys-color-on-primary:color-mix(in oklab,var(--accent) 45%,#000);--md-sys-color-primary-container:color-mix(in oklab,var(--accent) 70%,#000);--md-sys-color-on-primary-container:color-mix(in oklab,var(--accent) 18%,#fff);--md-sys-color-secondary-container:color-mix(in oklab,var(--accent) 34%,#2a2933);--md-sys-color-on-secondary-container:#e6e2f4;--md-sys-color-tertiary-container:#5c1e44;--md-sys-color-on-tertiary-container:#ffd8e9;--md-sys-color-surface:#131318;--md-sys-color-surface-container-low:#1b1b21;--md-sys-color-surface-container:#1f1f25;--md-sys-color-surface-container-high:#2a292f;--md-sys-color-surface-container-highest:#35343a;--md-sys-color-on-surface:#e5e1e9;--md-sys-color-on-surface-variant:#c8c5d0;--md-sys-color-outline:#928f9a;--md-sys-color-outline-variant:#47464f;--md-sys-color-error:#ffb4ab;--md-sys-color-on-error:#690005;--md-sys-color-error-container:#93000a;--md-sys-color-on-error-container:#ffdad6;--md-sys-color-inverse-surface:#e5e1e9;--md-sys-color-inverse-on-surface:#303036;--add:#a5dcae;--add-bg:#17351d;--del:#ffb4ab;--del-bg:#4a1512;--warn:#f5cf7a;--warn-bg:#4a3500}
.mr *{box-sizing:border-box}
.mr a{color:var(--md-sys-color-primary)}.mr a:hover{color:var(--md-sys-color-on-surface)}
.ms{font-family:'Material Symbols Rounded';font-weight:500;line-height:1;font-feature-settings:'liga';display:inline-block;width:1em;height:1em;overflow:hidden;flex:none;white-space:nowrap}
.mr button,.mr summary,.mr label{-webkit-tap-highlight-color:transparent}
.mr button:not(:disabled),.mr summary{cursor:pointer}
.mr button:disabled{opacity:.55;cursor:not-allowed}
.mr :focus-visible{outline:3px solid var(--md-sys-color-primary);outline-offset:2px}
.mr button:not(:disabled):hover,.mr .row:hover{filter:brightness(.97)}.mr[data-dark="on"] button:hover,.mr[data-dark="on"] .row:hover{filter:brightness(1.12)}
.mr [aria-pressed="true"],.mr [aria-selected="true"],.mr .row[data-on="true"]{background:var(--md-sys-color-secondary-container)!important;color:var(--md-sys-color-on-secondary-container)!important}
.mr button,.mr .row,.mr .bar{transition:background .18s cubic-bezier(.2,0,0,1),width .5s cubic-bezier(.2,0,0,1),transform .25s cubic-bezier(.2,0,0,1)}
/* The main action: a glow that breathes, a sheen over the label kept faint enough to read through, and a bright rim. */
.shine{position:relative;overflow:hidden;animation:glow 2.6s ease-in-out infinite}.shine:not(:disabled):hover{transform:translateY(-1px)}.shine:not(:disabled):active{transform:scale(.98)}
.shine::after{content:'';position:absolute;inset:0 auto 0 0;width:38%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.16),transparent);transform:translateX(-160%) skewX(-20deg);animation:shine 3.6s cubic-bezier(.4,0,.2,1) infinite;pointer-events:none}
.shine::before{content:'';position:absolute;inset:0;padding:1.5px;border-radius:inherit;background:linear-gradient(110deg,transparent 42%,rgba(255,255,255,.75) 50%,transparent 58%) 100% 0/300% 100% no-repeat;-webkit-mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);animation:rim 3.6s cubic-bezier(.4,0,.2,1) infinite;pointer-events:none}
.shine:disabled,.shine:disabled::before,.shine:disabled::after{animation:none}
@keyframes rise{from{opacity:0;transform:translateY(8px)}}
@keyframes pop{from{opacity:0;transform:scale(.95)}}
@keyframes sheet{from{transform:translateY(40%);opacity:0}}
@keyframes grow{from{transform:scaleX(0)}}
@keyframes draw{from{stroke-dashoffset:1}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{50%{transform:scale(1.7);opacity:.45}}
@keyframes shine{0%{transform:translateX(-160%) skewX(-20deg)}56%,100%{transform:translateX(330%) skewX(-20deg)}}
@keyframes rim{0%{background-position:100% 0}56%,100%{background-position:0 0}}
@keyframes glow{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--md-sys-color-primary) 0%,transparent)}50%{box-shadow:0 2px 14px 1px color-mix(in srgb,var(--md-sys-color-primary) 42%,transparent)}}
.strip{scrollbar-width:none}.strip::-webkit-scrollbar{display:none}
.mr[data-motion="off"] *,.mr[data-motion="off"] *::before,.mr[data-motion="off"] *::after{animation:none!important;transition:none!important}
@media (prefers-reduced-motion:reduce){.mr *,.mr *::before,.mr *::after{animation:none!important;transition:none!important}}
.mr-narrow{display:none!important}@media (max-width:700px){.mr-narrow{display:grid!important}.c-main{flex:1 1 calc(100% - 100px)!important}.c-end{width:auto!important;text-align:left!important}.c-end[data-l]::after{content:' ' attr(data-l)}.c-two{display:grid;grid-template-columns:1fr 1fr}}
.mr-more{display:none!important}
@media (max-width:700px){.mr-more{display:flex!important}.mr-rail a:not(.mr-four,.mr-more){display:none!important}.mr:has(>.mr-over) .mr-shell{display:none!important}.mr-over{position:static!important;flex:1;padding:12px!important}.mr-shell{flex-direction:column-reverse!important}.mr-rail{position:sticky;bottom:0;z-index:3;width:100%!important;flex-direction:row!important;overflow-x:auto;padding:4px!important;border-right:0!important;border-top:1px solid var(--md-sys-color-outline-variant)}.mr-rail a{flex:1;width:auto!important;min-width:0!important;min-height:52px}.mr-wide{display:none!important}.mr-main{padding:16px!important}.mr button,.mr select,.mr input:not([type=checkbox]),.mr nav a,.mr header a,.mr a[style*="border-radius:999px"],.mr .hit{min-height:48px!important}.mr header a,.mr button[aria-label]{min-width:48px}.mr .inline{min-height:0!important}}
</style>
</helmet>`;

export const ic = (n, size = 20, fill = 0, extra = '') => `<span class="ms" aria-hidden="true" style="font-size:${size}px;font-variation-settings:'FILL' ${fill};${extra}">${n}</span>`;

const KIND = {
  filled: `background:${v('primary')};color:${v('on-primary')};border:0`,
  tonal: `background:${v('secondary-container')};color:${v('on-secondary-container')};border:0`,
  outlined: `background:transparent;color:${v('primary')};border:1px solid ${v('outline')}`,
  text: `background:transparent;color:${v('primary')};border:0`,
  danger: `background:${v('error')};color:${v('on-error')};border:0`,
};
/** o: icon, kind, on (handler name), off (disabled), aria, big (48px), href, pressed, full */
export function btn(label, o = {}) {
  const kind = o.kind ?? 'tonal';
  const h = o.big ? 48 : 38;
  const st = `${kind === 'filled' ? '' : ''}min-height:${h}px;padding:0 ${kind === 'text' ? 10 : 16}px 0 ${o.icon ? (kind === 'text' ? 8 : 12) : (kind === 'text' ? 10 : 16)}px;border-radius:999px;${KIND[kind]};font:inherit;font-size:14px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;text-decoration:none;${o.full ? 'width:100%;' : ''}${o.style ?? ''}`;
  const cls = kind === 'filled' && !o.off ? ' class="shine"' : '';
  const inner = `${o.icon ? ic(o.icon, 18) : ''}${label}`;
  if (o.href) return `<a${cls} href="${o.href}" style="${st}color:${kind === 'filled' ? v('on-primary') : kind === 'tonal' ? v('on-secondary-container') : v('primary')}">${inner}</a>`;
  return `<button type="button"${cls}${o.on ? ` onClick="{{ ${o.on} }}"` : ''}${o.off ? ' disabled="{{ true }}"' : ''}${o.offIf ? ` disabled="{{ ${o.offIf} }}"` : ''}${o.pressed ? ` aria-pressed="{{ ${o.pressed} }}"` : ''}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''} style="${st}">${inner}</button>`;
}
export const iconBtn = (icon, aria, o = {}) => `<button type="button" aria-label="${esc(aria)}"${o.on ? ` onClick="{{ ${o.on} }}"` : ''}${o.pressed ? ` aria-pressed="{{ ${o.pressed} }}"` : ''} style="width:${o.size ?? 38}px;height:${o.size ?? 38}px;border:0;border-radius:999px;background:transparent;color:${v('on-surface-variant')};display:inline-grid;place-items:center;flex:none;padding:0">${ic(icon, o.is ?? 20, o.fill ?? 0)}</button>`;
/** A filter. pressed is a value name from renderVals, or true/false for a fixed state. */
export const chip = (label, pressed, on, o = {}) => `<button type="button" aria-pressed="${typeof pressed === 'string' ? `{{ ${pressed} }}` : pressed}"${on ? ` onClick="{{ ${on} }}"` : ''} style="min-height:${o.big ? 48 : 34}px;padding:0 12px;border-radius:8px;border:1px solid ${v('outline-variant')};background:transparent;color:${v('on-surface-variant')};font:inherit;font-size:13px;font-weight:500;display:inline-flex;align-items:center;gap:6px;white-space:nowrap">${o.icon ? ic(o.icon, 16) : ''}${label}</button>`;
const TONE = {
  plain: `background:${v('surface-container-highest')};color:${v('on-surface-variant')}`,
  open: `background:${v('primary-container')};color:${v('on-primary-container')}`,
  merged: `background:${v('tertiary-container')};color:${v('on-tertiary-container')}`,
  ok: 'background:var(--add-bg);color:var(--add)', bad: 'background:var(--del-bg);color:var(--del)', warn: 'background:var(--warn-bg);color:var(--warn)',
};
export const badge = (t, tone = 'plain', icon) => `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:6px;font-size:12px;font-weight:600;line-height:18px;white-space:nowrap;${TONE[tone]}">${icon ? ic(icon, 14) : ''}${t}</span>`;
export const label = (t) => `<span style="padding:1px 8px;border-radius:6px;border:1px solid ${v('outline-variant')};font-size:12px;line-height:18px;white-space:nowrap">${t}</span>`;
export const code = (t, extra = '') => `<code style="${MONO};font-size:13px;overflow-wrap:anywhere;${extra}">${t}</code>`;
export const mut = (t, extra = '') => `<span style="color:${v('on-surface-variant')};font-size:13px;${extra}">${t}</span>`;
export const p = (t, extra = '') => `<p style="margin:0;font-size:14px;line-height:1.5;${extra}">${t}</p>`;
export const help = (t, extra = '') => p(t, `color:${v('on-surface-variant')};font-size:13px;${extra}`);
const HUE = { 'demo-alice': 255, 'demo-bo': 30, 'demo-chen': 160, you: 320 };
export const avatar = (n, s = 22) => `<span aria-hidden="true" style="width:${s}px;height:${s}px;border-radius:999px;display:inline-grid;place-items:center;flex:none;font-size:${Math.round(s / 2)}px;font-weight:700;color:#fff;background:hsl(${HUE[n] ?? 210} 50% 30%)">${n.replace('demo-', '')[0].toUpperCase()}</span>`;
export const person = (n) => `<span style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap">${avatar(n)}${n}</span>`;
export const idc = (t) => `<button type="button" aria-label="Copy ${t}" style="min-height:30px;padding:0 8px;border:0;border-radius:6px;background:${v('surface-container-highest')};color:${v('on-surface')};${MONO};font-size:12.5px;display:inline-flex;align-items:center;gap:6px;white-space:nowrap">${t}${ic('content_copy', 14)}</button>`;

export const row = (inner, o = {}) => `<div style="display:flex;flex-wrap:${o.nowrap ? 'nowrap' : 'wrap'};align-items:${o.align ?? 'center'};gap:${o.gap ?? 8}px;${o.style ?? ''}">${inner}</div>`;
export const col = (inner, gap = 12, extra = '') => `<div style="display:grid;grid-template-columns:minmax(0,1fr);gap:${gap}px;min-width:0;${extra}">${inner}</div>`;
export const cols = (inner, min = 320, gap = 16) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(${min}px,100%),1fr));gap:${gap}px;align-items:start">${inner}</div>`;
export const split = (main, side, o = {}) => `<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start"><div style="flex:999 1 ${o.main ?? 520}px;min-width:0;display:flex;flex-direction:column;gap:16px">${main}</div><aside style="flex:1 1 ${o.side ?? 300}px;min-width:0;display:flex;flex-direction:column;gap:16px">${side}</aside></div>`;
let delay = 0;
export const resetDelay = () => { delay = 0; };
/** A panel. o: actions (right of the title), flush (no body padding), sub */
export function panel(title, body, o = {}) {
  const d = Math.min(delay++, 7) * 40;
  const head = title ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:48px;padding:6px 12px 6px 16px;${o.flush ? `border-bottom:${LINE}` : ''}"><h2 style="margin:0;font-size:16px;line-height:22px;font-weight:600">${title}</h2>${o.count != null ? mut(o.count) : ''}<span style="flex:1"></span>${o.actions ?? ''}</div>` : '';
  return `<section style="min-width:0;border:${LINE};border-radius:12px;background:${v('surface-container-low')};overflow:hidden;animation:rise .32s cubic-bezier(.2,0,0,1) ${d}ms backwards;${o.style ?? ''}">${head}<div style="${o.flush ? '' : `padding:${title ? '2px' : '16px'} 16px 16px;display:grid;grid-template-columns:minmax(0,1fr);gap:${o.gap ?? 12}px`}">${body}</div></section>`;
}
export const li = (inner, o = {}) => `<li class="row"${o.on ? ` data-on="{{ ${o.on} }}"` : ''} style="display:flex;flex-wrap:${o.nowrap ? 'nowrap' : 'wrap'};align-items:center;gap:6px 12px;min-height:${o.h ?? 48}px;padding:6px 16px;background:${v('surface-container-low')};border-top:${LINE};${o.style ?? ''}">${inner}</li>`;
export const list = (items) => `<ul style="list-style:none;margin:0;padding:0;margin-top:-1px">${items.join('')}</ul>`;
export const grow = (inner, basis = 240) => `<div style="flex:1 1 ${basis}px;min-width:0">${inner}</div>`;
export const facts = (pairs) => `<dl style="display:grid;grid-template-columns:minmax(84px,max-content) minmax(0,1fr);gap:8px 16px;margin:0;font-size:14px;align-items:center">${pairs.map(([k, x]) => `<dt style="color:${v('on-surface-variant')};font-size:13px">${k}</dt><dd style="margin:0;min-width:0;overflow-wrap:anywhere">${x}</dd>`).join('')}</dl>`;
export const table = (heads, rows, min = 560) => `<div style="overflow-x:auto"><table style="width:100%;min-width:${min}px;border-collapse:collapse;font-size:14px"><thead><tr>${heads.map((h) => `<th scope="col" style="padding:8px 16px;text-align:left;font-size:12px;font-weight:600;color:${v('on-surface-variant')};background:${v('surface-container')};white-space:nowrap">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td style="padding:7px 16px;height:46px;border-top:${LINE}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
let fid = 0;
/** Moves the counter behind field ids and says where it was. */
export const fieldBase = (n) => { const was = fid; fid = n; return was; };
/** A labelled input. o: help, error, type, icon, rows, on (onInput), bind (value name), ph */
export function field(l, value = '', o = {}) {
  const id = `f${++fid}`;
  const st = `width:100%;min-height:${o.big ? 48 : 42}px;padding:${o.rows ? '10px 12px' : '0 12px'};border:1px solid ${o.error ? v('error') : v('outline')};border-radius:8px;background:${v('surface')};color:${v('on-surface')};font:inherit;font-size:14px;${o.mono ? MONO + ';' : ''}`;
  const val = o.bind ? ` value="{{ ${o.bind} }}" onInput="{{ ${o.on} }}" onChange="{{ ${o.on} }}"` : '';
  const d = o.help || o.error ? ` aria-describedby="${id}h"` : '';
  const ctl = o.rows ? `<textarea id="${id}" rows="${o.rows}"${d}${o.bind ? val : ''} style="${st}resize:vertical;line-height:1.5">${o.bind ? '' : esc(value)}</textarea>`
    : `<input id="${id}" type="${o.type ?? 'text'}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.auto ? ` autocomplete="${o.auto}"` : ''}${d}${o.bind ? val : ` value="${esc(value)}"`} style="${st}">`;
  return `<div style="flex:1 1 ${o.w ?? 220}px;min-width:0;display:flex;flex-direction:column;gap:4px"><label for="${id}" style="font-size:13px;font-weight:600">${l}</label>${ctl}${o.error ? `<span id="${id}h" style="font-size:12.5px;color:${v('error')};display:flex;gap:4px;align-items:center">${ic('error', 16)}${o.error}</span>` : o.help ? `<span id="${id}h" style="font-size:12.5px;line-height:1.4;color:${v('on-surface-variant')}">${o.help}</span>` : ''}</div>`;
}
export function select(l, options, o = {}) {
  const id = `f${++fid}`;
  return `<div style="flex:1 1 ${o.w ?? 180}px;min-width:0;display:flex;flex-direction:column;gap:4px"><label for="${id}" style="font-size:13px;font-weight:600">${l}</label><select id="${id}" style="width:100%;min-height:42px;padding:0 10px;border:1px solid ${v('outline')};border-radius:8px;background:${v('surface')};color:${v('on-surface')};font:inherit;font-size:14px">${options.map((x) => `<option>${x}</option>`).join('')}</select>${o.help ? `<span style="font-size:12.5px;color:${v('on-surface-variant')}">${o.help}</span>` : ''}</div>`;
}
/** A switch row bound to a boolean value name, or fixed with true/false. */
export const toggle = (l, on, o = {}) => `<button type="button" role="switch" aria-checked="${typeof on === 'string' ? `{{ ${on} }}` : on}"${o.on ? ` onClick="{{ ${o.on} }}"` : ''} style="width:100%;min-height:48px;padding:6px 0;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;text-align:left;display:flex;align-items:center;gap:12px"><span style="flex:1;min-width:0"><span style="font-weight:500">${l}</span>${o.help ? `<span style="display:block;font-size:12.5px;line-height:1.4;color:${v('on-surface-variant')}">${o.help}</span>` : ''}</span><span class="sw" aria-hidden="true"></span></button>`;
export const SWITCH_CSS = `.sw{width:44px;height:26px;border-radius:999px;flex:none;position:relative;background:var(--md-sys-color-surface-container-highest);border:2px solid var(--md-sys-color-outline);transition:background .2s}.sw::after{content:'';position:absolute;left:4px;top:4px;width:14px;height:14px;border-radius:999px;background:var(--md-sys-color-outline);transition:transform .2s cubic-bezier(.2,0,0,1)}[aria-checked="true"]>.sw{background:var(--md-sys-color-primary);border-color:var(--md-sys-color-primary)}[aria-checked="true"]>.sw::after{transform:translateX(18px);background:var(--md-sys-color-on-primary)}`;
/** One choice of several. on is a boolean value name. */
export const radio = (l, d, on, pick, extra = '') => `<button type="button" role="radio" aria-checked="{{ ${on} }}" onClick="{{ ${pick} }}" class="opt" style="width:100%;text-align:left;min-height:48px;padding:10px 14px;border:1px solid ${v('outline-variant')};border-radius:10px;background:${v('surface')};color:inherit;font:inherit;display:flex;gap:12px;align-items:flex-start"><span class="rd" aria-hidden="true"></span><span style="flex:1;min-width:0"><span style="font-size:14px;font-weight:600">${l}</span><span style="display:block;margin-top:2px;font-size:13px;line-height:1.4;color:${v('on-surface-variant')}">${d}</span>${extra}</span></button>`;
export const RADIO_CSS = `.rd{width:18px;height:18px;margin-top:1px;flex:none;border-radius:999px;border:2px solid var(--md-sys-color-outline)}.opt[aria-checked="true"]{border-color:var(--md-sys-color-primary)!important;background:var(--md-sys-color-secondary-container)!important}.opt[aria-checked="true"]>.rd{border:6px solid var(--md-sys-color-primary)}`;
export const check = (aria, on, click, style = '') => `<input type="checkbox" aria-label="${esc(aria)}"${typeof on === 'string' ? ` checked="{{ ${on} }}" onChange="{{ ${click} }}"` : on ? ' checked="{{ true }}"' : ''} style="width:18px;height:18px;margin:0;flex:none;accent-color:${v('primary')};${style}">`;
export const bar = (pct, tone = 'primary', bind) => `<div style="height:6px;border-radius:3px;background:${v('surface-container-highest')};overflow:hidden"><div class="bar" style="height:100%;width:${bind ? `{{ ${bind} }}` : pct + '%'};border-radius:3px;background:${v(tone)};transform-origin:left;animation:grow .7s cubic-bezier(.2,0,0,1) backwards"></div></div>`;
export const dot = (tone = 'ok', live) => `<span aria-hidden="true" style="width:8px;height:8px;border-radius:999px;flex:none;background:${tone === 'ok' ? 'var(--add)' : tone === 'bad' ? 'var(--del)' : tone === 'warn' ? 'var(--warn)' : v('outline')};${live ? 'animation:pulse 1.8s ease-in-out infinite' : ''}"></span>`;
export const pre = (t, extra = '') => `<pre style="margin:0;padding:12px 14px;border-radius:8px;background:${v('surface-container-high')};${MONO};font-size:12.5px;line-height:1.6;overflow-x:auto;white-space:pre;${extra}">${t}</pre>`;
export const note = (icon, t, tone = 'plain', actions = '') => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 14px;border-radius:10px;font-size:14px;line-height:1.45;${TONE[tone]}">${ic(icon, 20)}<span style="flex:1 1 160px">${t}</span>${actions}</div>`;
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

export const PAGES = [['Home', 'home', 'Main'], ['Repositories', 'folder_open', 'Repositories'], ['Inbox', 'inbox', 'Inbox'], ['Git', 'account_tree', 'Git'], ['Nodes', 'hub', 'Network'], ['Identity', 'fingerprint', 'Identity'], ['Account', 'account_circle', 'Account'], ['Hosts', 'lan', 'Connect-Host'], ['Confusion', 'contact_support', 'Confusion'], ['History', 'history', 'History'], ['Changelog', 'update', 'Changelog'], ['Help', 'menu_book', 'Help'], ['Settings', 'settings', 'Settings']];
const LINKS = new Set(['Home', 'Repositories', 'Inbox', 'Git', 'Nodes', 'Identity', 'Account', 'Hosts', 'Confusion', 'History', 'Changelog', 'Help', 'Settings']);
const titleBar = (o = {}) => `<header style="min-height:48px;display:flex;align-items:center;gap:12px;padding:0 6px 0 16px;background:${v('surface-container')}">
<span style="display:flex;align-items:center;gap:8px;font-weight:650;font-size:15px;white-space:nowrap">${ic('hub', 22, 0, `color:${v('primary')}`)}Material Radicle</span><span class="mr-wide">${badge('Sample data', 'merged')}</span>
<a class="mr-wide" href="Command-Palette.dc.html" style="flex:1;max-width:560px;margin:0 auto;height:34px;border-radius:999px;background:${v('surface-container-highest')};display:flex;align-items:center;gap:8px;padding:0 12px;color:${v('on-surface-variant')};text-decoration:none;font-size:13.5px">${ic('search', 18)}<span style="flex:1">Search pages, settings, repositories and actions</span>${kbd('Ctrl+Shift+F')}</a>
<span style="margin-left:auto;display:flex;align-items:center;gap:2px"><a href="Confusion.dc.html" class="mr-wide" style="display:flex;align-items:center;gap:6px;padding:0 10px;font-size:13px;color:${v('on-surface-variant')};text-decoration:none;white-space:nowrap">${o.idle ? ic(o.idle, 18) : ic('progress_activity', 18, 0, `color:${v('primary')};animation:spin 1.4s linear infinite`)}${o.busy ?? '2 working'}</a><a class="mr-narrow" href="Command-Palette.dc.html" aria-label="Search" style="width:48px;height:48px;place-items:center;color:${v('on-surface-variant')}">${ic('search', 20)}</a>${o.access ?? `<a href="Accessibility-Tools.dc.html" aria-label="Accessibility tools" style="width:38px;height:38px;display:grid;place-items:center;color:${v('on-surface-variant')}">${ic('accessibility_new', 20)}</a>`}<a href="Notification-Centre.dc.html" aria-label="Notifications, 3 unread" style="width:38px;height:38px;display:grid;place-items:center;color:${v('on-surface-variant')};position:relative">${ic('notifications', 20)}<span aria-hidden="true" style="position:absolute;top:4px;right:2px;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:${v('error')};color:${v('on-error')};font-size:11px;font-weight:700;line-height:16px;text-align:center">3</span></a>
<span class="mr-wide" style="display:flex">${iconBtn('remove', 'Minimise', { is: 18 })}${iconBtn('crop_square', 'Maximise', { is: 16 })}${iconBtn('close', 'Close window', { is: 18 })}</span></span></header>`;
/** The app frame. nav: active page name. tabs: extra open tabs. tab: active tab. strip, rail: markup used in place of the tabs or the page links. */
export function app(o, body) {
  const tabs = ['Home', 'Repositories', 'Inbox', ...(o.tabs ?? []), 'Nodes', 'Settings'];
  if (!tabs.includes(o.tab ?? o.nav)) tabs.push(o.tab ?? o.nav);
  const act = o.tab ?? o.nav;
  return `${titleBar(o)}
<div class="mr-shell" style="flex:1;display:flex;min-height:0"><nav class="mr-rail" aria-label="Main" style="width:84px;flex:none;display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 0;background:${v('surface-container')};border-right:${LINE}">${o.rail ?? [...PAGES, ['More', 'more_horiz', 'New-Tab-Catalog']].map(([n, i, f]) => { const four = ['Home', 'Repositories', 'Inbox', 'Git']; const on = n === o.nav || (n === 'More' && !four.includes(o.nav)); return `<a class="${n === 'More' ? 'mr-more' : four.includes(n) ? 'mr-four' : ''}" href="${LINKS.has(n) || n === 'More' ? `${f}.dc.html` : '#'}"${on && n !== 'More' ? ' aria-current="page"' : ''} style="width:76px;min-height:50px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-decoration:none;font-size:12px;font-weight:${on ? 650 : 500};color:${on ? v('on-surface') : v('on-surface-variant')}"><span style="width:48px;height:26px;border-radius:999px;display:grid;place-items:center;${on ? `background:${v('secondary-container')};color:${v('on-secondary-container')}` : ''}">${ic(i, 20, on ? 1 : 0)}</span>${n}</a>`; }).join('')}</nav>
<div style="flex:1;min-width:0;display:flex;flex-direction:column"><div style="display:flex;align-items:flex-end;padding:4px 8px 0;background:${v('surface-container')}"><div class="strip" style="display:flex;align-items:flex-end;gap:2px;min-width:0;overflow-x:auto">${o.strip ?? tabs.map((n) => `<span${n === act ? ' data-tab-on' : ''} style="display:flex;align-items:center;flex:none;height:38px;padding:0 4px 0 14px;border-radius:10px 10px 0 0;font-size:13.5px;font-weight:500;white-space:nowrap;${n === act ? `background:${v('surface')};color:${v('primary')}` : `color:${v('on-surface-variant')};padding-right:14px`}">${n}${n === act ? iconBtn('close', `Close ${n}`, { size: 28, is: 16 }) : ''}</span>`).join('')}</div><a class="hit" href="New-Tab-Catalog.dc.html" aria-label="New tab" style="width:38px;height:38px;flex:none;display:grid;place-items:center;color:${v('on-surface-variant')}">${ic('add', 20)}</a><a class="hit" href="Shared-Look.dc.html" aria-label="All open tabs" style="width:38px;height:38px;flex:none;display:grid;place-items:center;color:${v('on-surface-variant')}">${ic('expand_more', 20)}</a></div>
<main class="mr-main" style="flex:1;padding:18px 24px 32px;display:flex;flex-direction:column;gap:16px;min-width:0">${body}</main></div></div>${o.over ?? ''}`;
}
export const head = (title, sub, actions = '') => { resetDelay(); return `<header style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px"><div style="flex:1 1 320px;min-width:0"><h1 style="margin:0;font-size:26px;line-height:32px;font-weight:600;letter-spacing:-.01em;overflow-wrap:anywhere">${title}</h1><p style="margin:2px 0 0;font-size:14px;line-height:1.45;color:${v('on-surface-variant')}">${sub}</p></div>${actions ? row(actions) : ''}</header>`; };
/** Controls that only switch what the board shows. They are not part of the product. */
export const boardOnly = (chips) => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:6px 12px;border:1px dashed ${v('outline')};border-radius:10px">${mut('On this board only')}${chips}</div>`;
export const subTabs = (aria, items, active) => `<nav aria-label="${aria}" style="display:flex;gap:2px;border-bottom:${LINE};overflow-x:auto" class="strip">${items.map(([n, i, c, f]) => `<a href="${f ? f + '.dc.html' : '#'}"${n === active ? ' aria-current="page"' : ''} style="display:flex;align-items:center;gap:6px;flex:none;height:42px;padding:0 12px;text-decoration:none;font-size:14px;font-weight:${n === active ? 650 : 500};color:${n === active ? v('primary') : v('on-surface-variant')};border-bottom:3px solid ${n === active ? v('primary') : 'transparent'};white-space:nowrap">${ic(i, 18)}${n}${c ? `<span style="padding:0 6px;border-radius:999px;background:${v('surface-container-highest')};font-size:12px;line-height:18px;color:${v('on-surface-variant')}">${c}</span>` : ''}</a>`).join('')}</nav>`;
export const repoHead = (active, actions = '') => `${head('demo-garden', 'A tiny static site generator', actions || btn('Clone', { icon: 'content_copy' }) + btn('Watch', { kind: 'text', icon: 'notifications_active' }) + btn('Fork', { kind: 'text', icon: 'fork_right' }))}
${row(`${idc('rad:z3dem…Zr4L')}${badge('Public')}${mut('42 seeding')}${mut('Delegates')}${person('demo-alice')}${person('demo-bo')}${mut('Threshold 1')}`, { gap: 12, style: 'font-size:13px' })}
${subTabs('Repository sections', [['Source', 'code', 0, 'Source'], ['Commits', 'commit'], ['Issues', 'adjust', 2, 'Issues'], ['Patches', 'merge', 1, 'Patches'], ['Peers', 'group'], ['Activity', 'bolt'], ['Network', 'sync', 0, 'Repository-Network'], ['Git', 'account_tree', 0, 'Git']], active)}`;
export const gitHead = (active, actions) => `${head('demo-garden', `Working copy on the host. On ${code('main')}, tracks ${code('rad/main')}, 2 ahead, 0 behind.`, actions)}
${subTabs('Git sections', [['Changes', 'edit_note', 5, 'Git'], ['History', 'timeline', 0, 'Git-Graph'], ['Branches', 'account_tree'], ['Stash, tags and more', 'inventory_2'], ['Cheap LFS', 'cloud_upload', 0, 'Cheap-LFS'], ['Radicle', 'hub']], active)}`;
/** A centred dialog over the page. */
export const dialog = (title, body, actions, o = {}) => `<div class="mr-over" style="position:absolute;inset:0;z-index:20;background:rgba(10,10,20,.42);display:flex;align-items:flex-start;justify-content:center;padding:${o.top ?? 120}px 12px 12px"><div role="dialog" aria-modal="true" aria-label="${esc(title)}" style="width:min(${o.w ?? 480}px,100%);border-radius:20px;background:${v('surface-container-high')};box-shadow:0 20px 56px rgba(0,0,0,.32);animation:pop .22s cubic-bezier(.2,0,0,1) backwards;overflow:hidden"><div style="padding:20px 24px 24px;display:grid;grid-template-columns:minmax(0,1fr);gap:14px"><h2 style="margin:0;font-size:20px;line-height:26px;font-weight:600">${title}</h2>${body}${actions ? row(actions, { style: 'justify-content:flex-end' }) : ''}</div></div></div>`;
/** A page with no app frame: setup, sign in, appliance console. */
export const plainFrame = (body, o = {}) => `${`<header style="min-height:48px;display:flex;align-items:center;gap:10px;padding:0 24px;background:${v('surface-container')};font-weight:650;font-size:15px">${ic('hub', 22, 0, `color:${v('primary')}`)}Material Radicle<span style="flex:1"></span>${o.right ?? ''}</header>`}<main class="mr-main" style="flex:1;display:flex;flex-direction:column;align-items:center;padding:40px 24px">${body}</main>`;

/** Wraps a body in the full board file. */
export function file(b, h) {
  const props = { accent: { editor: 'color', default: '#4d4fc5', section: 'Look' }, motion: { editor: 'boolean', default: true, section: 'Look' }, dark: { editor: 'boolean', default: false, section: 'Look' }, $preview: { width: b.w ?? 1440, height: h } };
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
${HELMET.replace('</style>', `${SWITCH_CSS}\n${RADIO_CSS}\n${b.css ?? ''}</style>`)}
<div class="mr" ref="{{ rootRef }}" data-motion="{{ motionState }}" data-dark="{{ darkState }}" style="${size};position:relative;display:flex;flex-direction:column;background:${v('surface')};color:${v('on-surface')};font-family:'Roboto Flex',system-ui,sans-serif;font-size:14px">
${b.body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='${JSON.stringify(props)}'>
class Component extends DCLogic {
  state = ${b.state ?? '{}'};
  rootRef = (el) => { this.root = el; this.paint(); };
  paint() { if (this.root) this.root.style.setProperty('--accent', this.state.tint || (this.props.accent ?? '#4d4fc5')); }
  componentDidMount() { this.paint(); this.root?.querySelectorAll('[data-tab-on]').forEach((t) => { const s = t.parentElement; s.scrollLeft = t.offsetLeft - s.offsetLeft - (s.clientWidth - t.offsetWidth) / 2; }); }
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
