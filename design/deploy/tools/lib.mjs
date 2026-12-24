// Shared parts for the deploy app boards. Every function returns markup with inline styles, so any
// element can still be selected and restyled on the canvas. Token names match the main app.
export const v = (n) => `var(--md-sys-color-${n})`;
export const LINE = `1px solid ${v('outline-variant')}`;
export const MONO = `font-family:'Roboto Mono',ui-monospace,monospace`;
const EASE = 'cubic-bezier(.2,0,0,1)';
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `
body{margin:0}
a{color:#4d4fc5}a:hover{color:#1b1b21}
.mr{--accent:#4d4fc5;--md-sys-color-primary:var(--accent);--md-sys-color-on-primary:#fff;--md-sys-color-primary-container:color-mix(in oklab,var(--accent) 18%,#fff);--md-sys-color-on-primary-container:color-mix(in oklab,var(--accent) 55%,#000);--md-sys-color-secondary-container:color-mix(in oklab,var(--accent) 15%,#f4f2f8);--md-sys-color-on-secondary-container:color-mix(in oklab,var(--accent) 30%,#14141c);--md-sys-color-surface:#fcf8ff;--md-sys-color-surface-container-low:#f6f2fc;--md-sys-color-surface-container:#f0ecf6;--md-sys-color-surface-container-high:#eae6f0;--md-sys-color-surface-container-highest:#e5e1eb;--md-sys-color-on-surface:#1b1b21;--md-sys-color-on-surface-variant:#47464f;--md-sys-color-outline:#777680;--md-sys-color-outline-variant:#c8c5d0;--md-sys-color-error:#ba1a1a;--md-sys-color-on-error:#fff;--ok:#1a5e2a;--ok-bg:#d9f0dc;--bad:#a3140f;--bad-bg:#ffe3e0;--warn:#6b4a00;--warn-bg:#ffe9b8}
.mr[data-dark="on"]{color-scheme:dark;--md-sys-color-primary:color-mix(in oklab,var(--accent) 42%,#fff);--md-sys-color-on-primary:color-mix(in oklab,var(--accent) 45%,#000);--md-sys-color-primary-container:color-mix(in oklab,var(--accent) 70%,#000);--md-sys-color-on-primary-container:color-mix(in oklab,var(--accent) 18%,#fff);--md-sys-color-secondary-container:color-mix(in oklab,var(--accent) 34%,#2a2933);--md-sys-color-on-secondary-container:#e6e2f4;--md-sys-color-surface:#131318;--md-sys-color-surface-container-low:#1b1b21;--md-sys-color-surface-container:#1f1f25;--md-sys-color-surface-container-high:#2a292f;--md-sys-color-surface-container-highest:#35343a;--md-sys-color-on-surface:#e5e1e9;--md-sys-color-on-surface-variant:#c8c5d0;--md-sys-color-outline:#928f9a;--md-sys-color-outline-variant:#47464f;--md-sys-color-error:#ffb4ab;--md-sys-color-on-error:#690005;--ok:#a5dcae;--ok-bg:#17351d;--bad:#ffb4ab;--bad-bg:#4a1512;--warn:#f5cf7a;--warn-bg:#4a3500}
.mr *{box-sizing:border-box}
.scroll>*,.side>*{flex-shrink:0}
.mr a{color:${v('primary')}}.mr a:hover{color:${v('on-surface')}}
.mr a.fill{color:${v('on-primary')}}
.ms{font-family:'Material Symbols Rounded';font-weight:500;line-height:1;font-feature-settings:'liga';display:inline-block;width:1em;height:1em;overflow:hidden;flex:none;white-space:nowrap}
.mr button:not(:disabled),.mr summary,.mr label.opt{cursor:pointer}
.mr button:disabled{opacity:.55;cursor:not-allowed}
.mr :focus-visible{outline:3px solid ${v('primary')};outline-offset:2px}
.mr button:not(:disabled):hover,.mr .opt:hover,.mr tr.row:hover{filter:brightness(.97)}.mr[data-dark="on"] button:hover,.mr[data-dark="on"] .opt:hover{filter:brightness(1.12)}
.mr button,.mr .opt,.mr .bar{transition:background .18s ${EASE},border-color .18s ${EASE},width .5s ${EASE}}
.mr input[type=radio],.mr input[type=checkbox]{accent-color:${v('primary')};width:18px;height:18px;margin:0;flex:none}
.opt:has(>input:checked){border-color:${v('primary')}!important;background:${v('secondary-container')}!important}
.opt:has(>input:focus-visible){outline:3px solid ${v('primary')};outline-offset:2px}
.opt:has(>input:disabled){cursor:not-allowed}
.sw{width:42px;height:24px;border-radius:999px;flex:none;position:relative;background:${v('surface-container-highest')};border:2px solid ${v('outline')}}
.sw::after{content:'';position:absolute;left:4px;top:4px;width:12px;height:12px;border-radius:999px;background:${v('outline')};transition:transform .2s ${EASE}}
[aria-checked="true"]>.sw{background:${v('primary')};border-color:${v('primary')}}[aria-checked="true"]>.sw::after{transform:translateX(18px);background:${v('on-primary')}}
.shine{position:relative;overflow:hidden}.shine::after{content:'';position:absolute;inset:0;background:linear-gradient(110deg,transparent 35%,rgba(255,255,255,.3) 50%,transparent 65%);transform:translateX(120%);animation:shine 6s ${EASE} infinite;pointer-events:none}
.box>:last-child,.t tbody tr:last-child td{border-bottom:0!important}
.t{border-collapse:separate;border-spacing:0;width:100%}
@keyframes rise{from{opacity:0;transform:translateY(8px)}}
@keyframes pop{from{opacity:0;transform:scale(.94)}}
@keyframes grow{from{transform:scaleX(0)}}
@keyframes down{from{transform:scaleY(0)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{50%{transform:scale(1.7);opacity:.45}}
@keyframes shine{0%{transform:translateX(-120%)}22%,100%{transform:translateX(120%)}}
.mr[data-motion="off"] *,.mr[data-motion="off"] *::after{animation:none!important;transition:none!important}
@media (prefers-reduced-motion:reduce){.mr *,.mr *::after{animation:none!important;transition:none!important}}
@media (max-width:980px){.nav{width:84px!important;padding:8px 4px!important}.nav a{flex-direction:column!important;gap:3px!important;padding:6px 0!important;font-size:12px!important;text-align:center;line-height:14px}.nav .wide{display:none!important}.side{width:236px!important;padding:14px!important}.pad{padding-left:20px!important;padding-right:20px!important}}
@media (max-height:700px){.short{display:none!important}.head{padding-top:12px!important;padding-bottom:10px!important}.tight{min-height:44px!important}.foot{min-height:56px!important}}
@media (max-width:680px){.box:has(table){overflow-x:auto!important}.t{min-width:640px}.shell{flex-direction:column!important}.nav{width:100%!important;flex-direction:row!important;overflow-x:auto;border-right:0!important;border-bottom:${LINE}}.nav a{flex:1 0 84px}.work{display:block!important;overflow:auto}.lead{display:block!important}.work .scroll{overflow:visible!important}.side{width:auto!important;border-left:0!important;border-top:${LINE}}.mr button,.mr input:not([type=radio]):not([type=checkbox]),.mr select{min-height:44px}.wide2{display:none!important}.pad{padding-left:14px!important;padding-right:14px!important}}
@media (max-height:420px){.mr{height:auto!important;min-height:100vh;overflow:visible!important}.work,.scroll,.shell{overflow:visible!important}}
`;
export const HELMET = `<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto+Flex:opsz,wght@8..144,300..900&amp;family=Roboto+Mono:wght@400;500;600&amp;family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,400..600,0..1,0&amp;display=block">
<style>${CSS}/*board*/</style>
</helmet>`;

export const ic = (n, size = 20, extra = '') => `<span class="ms" aria-hidden="true" style="font-size:${size}px;${extra}">${n}</span>`;
const KIND = {
  filled: `background:${v('primary')};color:${v('on-primary')};border:0`,
  tonal: `background:${v('secondary-container')};color:${v('on-secondary-container')};border:0`,
  outlined: `background:transparent;color:${v('primary')};border:1px solid ${v('outline')}`,
  text: `background:transparent;color:${v('primary')};border:0`,
  danger: `background:${v('error')};color:${v('on-error')};border:0`,
};
/** o: icon, kind, on (handler), offIf (value name), off, href, aria, show (value name for the label) */
export function btn(label, o = {}) {
  const kind = o.kind ?? 'tonal';
  const st = `min-height:40px;padding:0 ${kind === 'text' ? 10 : 18}px;border-radius:999px;${KIND[kind]};font:inherit;font-size:14px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap;text-decoration:none;${o.style ?? ''}`;
  const cls = kind === 'filled' ? ` class="shine${o.href ? ' fill' : ''}"` : '';
  const inner = `${o.icon ? ic(o.icon, 18) : ''}<span>${label}</span>`;
  if (o.href && o.offIf) throw new Error(`${label}: a link cannot be locked, so give it no href`);
  if (o.href) return `<a${cls} href="${o.href}" style="${st}">${inner}</a>`;
  return `<button type="button"${cls}${o.on ? ` onClick="{{ ${o.on} }}"` : ''}${o.off ? ' disabled="{{ true }}"' : ''}${o.offIf ? ` disabled="{{ ${o.offIf} }}"` : ''}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''} style="${st}">${inner}</button>`;
}
export const iconBtn = (icon, aria, o = {}) => `<button type="button" aria-label="${esc(aria)}"${o.on ? ` onClick="{{ ${o.on} }}"` : ''} style="width:${o.size ?? 40}px;height:${o.size ?? 40}px;border:0;border-radius:999px;background:transparent;color:${v('on-surface-variant')};display:inline-grid;place-items:center;flex:none;padding:0">${ic(icon, o.is ?? 20)}</button>`;
export const TONE = {
  plain: `background:${v('surface-container-highest')};color:${v('on-surface-variant')}`,
  info: `background:${v('primary-container')};color:${v('on-primary-container')}`,
  ok: 'background:var(--ok-bg);color:var(--ok)', bad: 'background:var(--bad-bg);color:var(--bad)', warn: 'background:var(--warn-bg);color:var(--warn)',
};
export const badge = (t, tone = 'plain', icon) => `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:6px;font-size:12.5px;font-weight:600;line-height:18px;white-space:nowrap;${TONE[tone]}">${icon ? ic(icon, 15) : ''}${t}</span>`;
export const code = (t, extra = '') => `<code style="${MONO};font-size:13px;overflow-wrap:anywhere;${extra}">${t}</code>`;
export const mut = (t, extra = '') => `<span style="color:${v('on-surface-variant')};font-size:13px;line-height:1.45;${extra}">${t}</span>`;
export const p = (t, extra = '') => `<p style="margin:0;font-size:14px;line-height:1.5;text-wrap:pretty;${extra}">${t}</p>`;
export const help = (t, extra = '') => p(t, `color:${v('on-surface-variant')};font-size:13px;${extra}`);
export const row = (inner, o = {}) => `<div style="display:flex;flex-wrap:${o.nowrap ? 'nowrap' : 'wrap'};align-items:${o.align ?? 'center'};gap:${o.gap ?? 8}px;${o.style ?? ''}">${inner}</div>`;
export const col = (inner, gap = 12, extra = '') => `<div style="display:flex;flex-direction:column;gap:${gap}px;min-width:0;${extra}">${inner}</div>`;
export const grid = (inner, min = 260, gap = 16) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(${min}px,100%),1fr));gap:${gap}px;align-items:start">${inner}</div>`;
export const h2 = (t, extra = '') => `<h2 style="margin:0;font-size:15px;line-height:22px;font-weight:650;${extra}">${t}</h2>`;
/** A titled group on the page: a heading, then its controls. No box, so forms stay quiet. */
export const group = (title, body, o = {}) => `<section style="display:flex;flex-direction:column;gap:${o.gap ?? 10}px;min-width:0"><div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:24px">${h2(title)}${o.side ? `<span style="flex:1"></span>${o.side}` : ''}</div>${o.help ? help(o.help, 'margin-top:-6px') : ''}${body}</section>`;
/** A bordered surface for lists and logs. */
export const box = (inner, extra = '') => `<div class="box" style="border:${LINE};border-radius:12px;background:${v('surface-container-low')};overflow:hidden;min-width:0;${extra}">${inner}</div>`;
let id = 0;
export function field(l, value = '', o = {}) {
  const n = `f${++id}`;
  const val = o.bind ? ` value="{{ ${o.bind} }}" onInput="{{ ${o.on} }}" onChange="{{ ${o.on} }}"` : ` value="${esc(value)}"`;
  return `<div style="min-width:0;display:flex;flex-direction:column;gap:4px;${o.style ?? ''}"><label for="${n}" style="font-size:13px;font-weight:600">${l}</label><div style="display:flex;gap:8px"><input id="${n}" type="${o.type ?? 'text'}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.help || o.error ? ` aria-describedby="${n}h"` : ''}${val} spellcheck="false" style="flex:1;min-width:0;width:100%;min-height:40px;padding:0 12px;border:1px solid ${o.error ? v('error') : v('outline')};border-radius:8px;background:${v('surface')};color:${v('on-surface')};font:inherit;font-size:14px;${o.mono ? MONO : ''}">${o.after ?? ''}</div>${o.error ? `<span id="${n}h" style="font-size:12.5px;line-height:1.4;color:${v('error')};display:flex;gap:4px;align-items:center">${ic('error', 16)}${o.error}</span>` : o.help ? `<span id="${n}h" style="font-size:12.5px;line-height:1.4;color:${v('on-surface-variant')}">${o.help}</span>` : ''}</div>`;
}
export function select(l, options, o = {}) {
  const n = `f${++id}`;
  return `<div style="min-width:0;display:flex;flex-direction:column;gap:4px"><label for="${n}" style="font-size:13px;font-weight:600">${l}</label><select id="${n}" style="width:100%;min-height:40px;padding:0 10px;border:1px solid ${v('outline')};border-radius:8px;background:${v('surface')};color:${v('on-surface')};font:inherit;font-size:14px">${options.map((x) => `<option>${x}</option>`).join('')}</select>${o.help ? `<span style="font-size:12.5px;line-height:1.4;color:${v('on-surface-variant')}">${o.help}</span>` : ''}</div>`;
}
/** A native radio with a title and one line. on: value name; pick: handler name. o.off disables it. */
export const radio = (name, title, desc, on, pick, o = {}) => `<label class="opt" style="display:flex;align-items:flex-start;gap:12px;min-height:44px;padding:10px 14px;border:${LINE};border-radius:10px;background:${v('surface')}"><input type="radio" name="${name}" ${o.off ? 'disabled="{{ true }}"' : `checked="{{ ${on} }}" onChange="{{ ${pick} }}"`} style="margin-top:1px"><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px"><span style="display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:14px;font-weight:600;line-height:20px">${title}</span><span style="font-size:13px;line-height:1.4;color:${v('on-surface-variant')}">${desc}</span></span></label>`;
export const checkbox = (title, desc, on, flip) => `<label class="opt" style="display:flex;align-items:flex-start;gap:12px;min-height:44px;padding:10px 14px;border:${LINE};border-radius:10px;background:${v('surface')}"><input type="checkbox" checked="{{ ${on} }}" onChange="{{ ${flip} }}" style="margin-top:1px"><span style="display:flex;flex-direction:column;gap:2px;font-size:14px;line-height:20px"><span style="font-weight:600">${title}</span>${desc ? mut(desc) : ''}</span></label>`;
export const toggle = (title, desc, on, flip) => `<button type="button" role="switch" aria-checked="{{ ${on} }}" onClick="{{ ${flip} }}" style="width:100%;min-height:48px;padding:6px 0;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;text-align:left;display:flex;align-items:center;gap:12px"><span style="flex:1;min-width:0"><span style="font-weight:600">${title}</span>${desc ? `<span style="display:block;font-size:13px;line-height:1.4;color:${v('on-surface-variant')}">${desc}</span>` : ''}</span><span class="sw" aria-hidden="true"></span></button>`;
export const facts = (pairs, w = 104) => `<dl style="display:grid;grid-template-columns:minmax(${w}px,max-content) minmax(0,1fr);gap:7px 16px;margin:0;font-size:14px;line-height:20px">${pairs.map(([k, x]) => `<dt style="color:${v('on-surface-variant')};font-size:13px">${k}</dt><dd style="margin:0;min-width:0;overflow-wrap:anywhere">${x}</dd>`).join('')}</dl>`;
export const pre = (t, extra = '') => `<pre tabindex="0" style="margin:0;padding:10px 14px;border-radius:8px;background:${v('surface-container-high')};${MONO};font-size:12.5px;line-height:1.6;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;${extra}">${t}</pre>`;
export const note = (icon, t, tone = 'plain', actions = '') => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 14px;border-radius:10px;font-size:14px;line-height:1.45;${TONE[tone]}">${ic(icon, 20)}<span style="flex:1 1 150px;text-wrap:pretty">${t}</span>${actions}</div>`;
export const bar = (pct, tone = 'primary') => `<div style="height:6px;border-radius:3px;background:${v('surface-container-highest')};overflow:hidden"><div class="bar" style="height:100%;width:${pct};border-radius:3px;background:${v(tone)};transform-origin:left;animation:grow .7s ${EASE} both"></div></div>`;
export const iff = (name, html, show = true) => `<sc-if value="{{ ${name} }}" hint-placeholder-val="{{ ${show} }}">${html}</sc-if>`;
export const spin = (size = 18) => ic('progress_activity', size, `color:${v('primary')};animation:spin 1.2s linear infinite`);
/** A list row inside box(). */
export const line = (inner, extra = '') => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;min-height:44px;padding:8px 14px;border-bottom:${LINE};${extra}">${inner}</div>`;

/** The route: what the deployment is made of, top to bottom, ending at the address you open.
 * stops: [icon, label, value, detail, state]; state is set, todo, active, done or fail. */
export function route(stops, o = {}) {
  const look = {
    set: [`background:${v('secondary-container')};color:${v('on-secondary-container')}`, v('outline-variant')],
    todo: [`background:transparent;color:${v('on-surface-variant')};border:2px dashed ${v('outline-variant')}`, v('outline-variant')],
    active: [`background:${v('surface')};color:${v('primary')};border:2px solid ${v('primary')}`, v('outline-variant')],
    done: [`background:${v('primary')};color:${v('on-primary')}`, v('primary')],
    fail: [`background:${v('error')};color:${v('on-error')}`, v('outline-variant')],
  };
  const word = { active: 'Working', done: 'Done', fail: 'Failed', todo: 'Not yet', set: '' };
  return `<div style="display:flex;flex-direction:column;gap:14px">${h2(o.title ?? 'What will be made')}<ol style="list-style:none;margin:0;padding:0">${stops.map(([i, l, val, sub, state = 'set'], n) => {
    const last = n === stops.length - 1;
    const d = o.play ? n * 160 : 0;
    const icon = state === 'active' ? spin(18) : ic(state === 'done' ? 'check' : state === 'fail' ? 'close' : i, 18);
    return `<li style="display:flex;gap:12px;min-height:${last ? 40 : 72}px"><span style="display:flex;flex-direction:column;align-items:center;flex:none;width:34px"><span style="width:34px;height:34px;border-radius:999px;display:grid;place-items:center;flex:none;${look[state][0]};${o.play ? `animation:pop .34s ${EASE} ${d}ms both` : ''}">${icon}</span>${last ? '' : `<span aria-hidden="true" style="width:2px;flex:1;min-height:14px;margin:4px 0;border-radius:1px;background:${look[state][1]};transform-origin:top;${o.play ? `animation:down .3s ${EASE} ${d + 120}ms both` : ''}"></span>`}</span><span style="min-width:0;flex:1;padding-bottom:12px;display:flex;flex-direction:column;gap:1px"><span style="font-size:12.5px;line-height:18px;color:${v('on-surface-variant')}">${l}${o.live && word[state] ? `, ${word[state].toLowerCase()}` : ''}</span><span style="font-size:14px;line-height:20px;font-weight:600;overflow-wrap:anywhere">${val}</span>${sub ? mut(sub, 'overflow-wrap:anywhere') : ''}</span></li>`;
  }).join('')}</ol>${o.after ?? ''}</div>`;
}

const NAV = [['Instances', 'dns', 'Instances'], ['New deployment', 'add_circle', 'Main'], ['Settings', 'settings', 'Settings'], ['Included source', 'folder_zip', 'Included-Source']];
const titleBar = () => `<header style="height:40px;flex:none;display:flex;align-items:center;gap:10px;padding:0 2px 0 14px;background:${v('surface-container')}">${ic('rocket_launch', 19, `color:${v('primary')}`)}<span style="font-weight:650;font-size:14px;white-space:nowrap">Material Radicle Deploy</span>${badge('Sample data', 'info')}<span style="flex:1"></span><span class="wide2" style="display:flex">${iconBtn('remove', 'Minimise', { is: 17 })}${iconBtn('crop_square', 'Maximise', { is: 15 })}${iconBtn('close', 'Close window', { is: 17 })}</span></header>`;
/** The app frame. o: nav (active entry), top (header), side (right column), foot, over (dialog). */
export const app = (o, body) => `${titleBar()}
<div class="shell" style="flex:1;min-height:0;display:flex"><nav class="nav" aria-label="Main" style="width:188px;flex:none;display:flex;flex-direction:column;gap:2px;padding:10px 8px;background:${v('surface-container')};border-right:${LINE}">${NAV.map(([n, i, f]) => { const on = n === o.nav; return `<a href="${f}.dc.html"${on ? ' aria-current="page"' : ''} style="min-height:44px;display:flex;align-items:center;gap:12px;padding:0 12px;border-radius:10px;text-decoration:none;font-size:14px;font-weight:${on ? 650 : 500};color:${on ? v('on-secondary-container') : v('on-surface-variant')};background:${on ? v('secondary-container') : 'transparent'}">${ic(i, 20)}<span>${n}</span></a>`; }).join('')}<span class="wide" style="flex:1"></span><span class="wide" style="padding:8px 12px;font-size:12.5px;line-height:18px;color:${v('on-surface-variant')}">Version 0.1.0<br>Source ${code('63044ceffdac', 'font-size:12.5px')}</span></nav>
<main style="flex:1;min-width:0;min-height:0;display:flex;flex-direction:column"><div class="work" style="flex:1;min-height:0;display:flex"><div class="lead" style="flex:1;min-width:0;min-height:0;display:flex;flex-direction:column">${o.top ?? ''}
<div class="scroll pad" style="flex:1;min-width:0;min-height:0;overflow:auto;padding:4px 28px 24px;display:flex;flex-direction:column;gap:${o.gap ?? 22}px;animation:rise .3s ${EASE} both">${body}</div></div>${o.side ? `<aside class="side" style="width:292px;flex:none;overflow:auto;padding:18px 20px;border-left:${LINE};background:${v('surface-container-low')};display:flex;flex-direction:column;gap:18px">${o.side}</aside>` : ''}</div>
${o.foot ? `<footer class="foot pad" style="flex:none;min-height:64px;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 28px;border-top:${LINE};background:${v('surface')}">${o.foot}</footer>` : ''}</main></div>${o.over ?? ''}`;
export const head = (title, sub, actions = '') => `<div class="head pad" style="flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;padding:20px 28px 14px"><div style="flex:1 1 280px;min-width:0"><h1 style="margin:0;font-size:24px;line-height:30px;font-weight:600;letter-spacing:-.01em;overflow-wrap:anywhere">${title}</h1>${sub ? `<p style="margin:2px 0 0;font-size:14px;line-height:1.45;color:${v('on-surface-variant')};text-wrap:pretty">${sub}</p>` : ''}</div>${actions ? row(actions) : ''}</div>`;
const STEPS = ['Target', 'Options', 'Review', 'Deploy'];
/** Wizard header: where you are, then the question this screen asks. */
export const wizard = (step, title, sub) => `<ol class="pad" aria-label="Steps" style="flex:none;list-style:none;margin:0;padding:14px 28px 0;display:flex;align-items:center;gap:8px;font-size:13px">${STEPS.map((s, i) => `<li${i === step ? ' aria-current="step"' : ''} style="display:flex;align-items:center;gap:8px;color:${i === step ? v('primary') : v('on-surface-variant')};font-weight:${i === step ? 650 : 500}">${i ? `<span aria-hidden="true" style="width:20px;height:2px;border-radius:1px;background:${i <= step ? v('primary') : v('outline-variant')}"></span>` : ''}${i < step ? ic('check_circle', 17, `color:${v('primary')}`) : ''}<span>${s}</span></li>`).join('')}</ol>${head(title, sub).replace('padding:20px 28px 14px', 'padding:8px 28px 14px')}`;
export const foot = (left, right) => `${left}<span style="flex:1"></span>${right}`;
export const dialog = (title, body, actions, w = 480) => `<div style="position:absolute;inset:0;z-index:20;background:rgba(10,10,20,.46);display:grid;place-items:center;padding:16px;overflow:auto"><div role="dialog" aria-modal="true" aria-label="${esc(title)}" style="width:min(${w}px,100%);padding:22px 24px;border-radius:20px;background:${v('surface-container-high')};box-shadow:0 20px 56px rgba(0,0,0,.32);display:flex;flex-direction:column;gap:14px;animation:pop .22s ${EASE} both"><h2 style="margin:0;font-size:20px;line-height:26px;font-weight:600">${title}</h2>${body}${row(actions, { style: 'justify-content:flex-end;margin-top:4px' })}</div></div>`;

/** Wraps a body in the full board file. b.props adds tweaks for this board only. */
export function file(b) {
  const props = { accent: { editor: 'color', default: '#4d4fc5', section: 'Look' }, motion: { editor: 'boolean', default: true, section: 'Look' }, dark: { editor: 'boolean', default: false, section: 'Look' }, ...(b.props ?? {}), $preview: { width: b.w, height: b.h } };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(b.title)}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
${HELMET.replace('/*board*/', b.css ?? '')}
<div class="mr" ref="{{ rootRef }}" data-motion="{{ motionState }}" data-dark="{{ darkState }}" style="height:100vh;position:relative;overflow:hidden;display:flex;flex-direction:column;background:${v('surface')};color:${v('on-surface')};font-family:'Roboto Flex',system-ui,sans-serif;font-size:14px">
${b.body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='${JSON.stringify(props).replace(/'/g, '&#39;')}'>
class Component extends DCLogic {
  state = ${b.state ?? '{}'};
  rootRef = (el) => { this.root = el; this.paint(); };
  paint() { if (this.root) this.root.style.setProperty('--accent', this.props.accent ?? '#4d4fc5'); }
  componentDidMount() { this.paint(); }
  componentDidUpdate() { this.paint(); }
  renderVals() {
    const s = this.state;
    const set = (patch) => () => this.setState(patch);
    const type = (key) => (e) => this.setState({ [key]: e.target.value });
    const flip = (key) => () => this.setState({ [key]: !this.state[key] });
    ${(b.pre ?? '').trim()}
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
