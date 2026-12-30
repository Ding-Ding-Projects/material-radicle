// Shared parts for the deploy app boards. Every function returns markup with inline styles, so any
// element can still be selected and restyled on the canvas. Token names match the main app.
import { LISTBOX_CSS, LISTBOX_JS, listboxes } from '../../tools/listbox.mjs';
import { MATERIAL_CSS, ACCENT, FONTS, KIND, MONO, buttonStyle, notch, onScale, v } from '../../tools/material.mjs';
export { MONO, v };
export const LINE = `1px solid ${v('outline-variant')}`;
const EASE = 'cubic-bezier(.2,0,0,1)';
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `
body{margin:0}
${MATERIAL_CSS}
.mr *{box-sizing:border-box}
.scroll>*,.side>*{flex-shrink:0}
.mr a{color:${v('primary')}}
.mr .bar{transition:width .5s var(--fade)}
.mr a.fill{color:${v('on-primary')}}
.mr button:not(:disabled),.mr summary,.mr label.opt{cursor:pointer}
.opt:has(>input:focus-visible){outline:3px solid ${v('primary')};outline-offset:2px}
.opt:has(>input:disabled){cursor:not-allowed}
.box>:first-child{border-top-left-radius:16px!important;border-top-right-radius:16px!important}.box>:last-child{border-bottom-left-radius:16px!important;border-bottom-right-radius:16px!important}.box table{background:var(--row);border-radius:16px}
.box>:last-child,.t tbody tr:last-child td{border-bottom:0!important}
.t{border-collapse:separate;border-spacing:0;width:100%}
@keyframes rise{from{opacity:0;transform:translateY(8px)}}
@keyframes pop{from{opacity:0;transform:scale(.9)}}
@keyframes grow{from{transform:scaleX(0)}}
@keyframes down{from{transform:scaleY(0)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{50%{transform:scale(1.7);opacity:.45}}
.mr[data-motion="off"] *,.mr[data-motion="off"] *::after{animation:none!important;transition:none!important}
@media (prefers-reduced-motion:reduce){.mr *,.mr *::after{animation:none!important;transition:none!important}}
@media (max-width:980px){.nav{width:88px!important;padding:4px!important}.nav a{flex-direction:column!important;gap:4px!important;padding:8px 0!important;border-radius:16px!important;font-size:12px!important;text-align:center;line-height:14px}.nav .wide{display:none!important}.side{width:236px!important;padding:14px!important}.pad{padding-left:20px!important;padding-right:20px!important}}
@media (max-height:700px){.short{display:none!important}.head{padding-top:12px!important;padding-bottom:10px!important}.tight{min-height:44px!important}.foot{min-height:56px!important}}
@media (max-width:680px){.box:has(table){overflow-x:auto!important}.t{min-width:640px}.shell{flex-direction:column!important}.nav{width:100%!important;flex-direction:row!important;overflow-x:auto;border-right:0!important}.nav a{flex:1 0 84px}.work{display:block!important;overflow:auto}.lead{display:block!important}.work .scroll{overflow:visible!important}.side{width:auto!important}.mr button,.mr input:not([type=radio]):not([type=checkbox]),.mr select{min-height:44px}.wide2{display:none!important}.pad{padding-left:14px!important;padding-right:14px!important}}
@media (max-height:420px){.mr{height:auto!important;min-height:100vh;overflow:visible!important}.work,.scroll,.shell{overflow:visible!important}}
`;
export const HELMET = `<helmet>
<link rel="stylesheet" href="${FONTS}">
<style>${CSS}/*board*/</style>
</helmet>`;

export const ic = (n, size = 20, extra = '') => `<span class="ms" aria-hidden="true" style="font-size:${size}px;${extra}">${n}</span>`;
/** o: icon, kind, on (handler), offIf (value name), off, href, aria, show (value name for the label) */
export function btn(label, o = {}) {
  const kind = o.kind ?? 'tonal';
  const st = buttonStyle(kind, o) + (o.style ?? '');
  const cls = ` class="b${kind === 'filled' ? ` shine${o.href ? ' fill' : ''}` : ''}"`;
  const inner = `${o.icon ? ic(o.icon, o.big ? 24 : 20) : ''}<span>${label}</span>`;
  if (o.href && o.offIf) throw new Error(`${label}: a link cannot be locked, so give it no href`);
  if (o.href) return `<a${cls} href="${o.href}" style="${st}">${inner}</a>`;
  return `<button type="button"${cls}${o.on ? ` onClick="{{ ${o.on} }}"` : ''}${o.off ? ' disabled="{{ true }}"' : ''}${o.offIf ? ` disabled="{{ ${o.offIf} }}"` : ''}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''} style="${st}">${inner}</button>`;
}
export const iconBtn = (icon, aria, o = {}) => `<button type="button" class="b" aria-label="${esc(aria)}"${o.on ? ` onClick="{{ ${o.on} }}"` : ''} style="width:${o.size ?? 40}px;height:${o.size ?? 40}px;border:0;border-radius:${(o.size ?? 40) / 2}px;background:transparent;color:${v('on-surface-variant')};display:inline-grid;place-items:center;flex:none;padding:0">${ic(icon, o.is ?? 20)}</button>`;
export const TONE = {
  plain: `background:${v('surface-container-highest')};color:${v('on-surface-variant')}`,
  info: `background:${v('primary-container')};color:${v('on-primary-container')}`,
  ok: 'background:var(--ok-bg);color:var(--ok)', bad: 'background:var(--bad-bg);color:var(--bad)', warn: 'background:var(--warn-bg);color:var(--warn)',
};
export const badge = (t, tone = 'plain', icon) => `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:8px;font-size:12px;font-weight:500;line-height:20px;white-space:nowrap;${TONE[tone]}">${icon ? ic(icon, 15) : ''}${t}</span>`;
export const code = (t, extra = '') => `<code style="${MONO};font-size:13px;overflow-wrap:anywhere;${extra}">${t}</code>`;
export const mut = (t, extra = '') => `<span style="color:${v('on-surface-variant')};font-size:13px;line-height:1.45;${extra}">${t}</span>`;
export const p = (t, extra = '') => `<p style="margin:0;font-size:14px;line-height:1.5;text-wrap:pretty;${extra}">${t}</p>`;
export const help = (t, extra = '') => p(t, `color:${v('on-surface-variant')};font-size:13px;${extra}`);
export const row = (inner, o = {}) => `<div style="display:flex;flex-wrap:${o.nowrap ? 'nowrap' : 'wrap'};align-items:${o.align ?? 'center'};gap:${o.gap ?? 8}px;${o.style ?? ''}">${inner}</div>`;
export const col = (inner, gap = 12, extra = '') => `<div style="display:flex;flex-direction:column;gap:${gap}px;min-width:0;${extra}">${inner}</div>`;
export const grid = (inner, min = 260, gap = 16) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(${min}px,100%),1fr));gap:${gap}px;align-items:start">${inner}</div>`;
export const h2 = (t, extra = '') => `<h2 style="margin:0;font-size:16px;line-height:24px;font-weight:500;${extra}">${t}</h2>`;
/** A titled group on the page: a heading, then its controls. No box, so forms stay quiet. */
export const group = (title, body, o = {}) => `<section style="display:flex;flex-direction:column;gap:${o.gap ?? 10}px;min-width:0"><div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:24px">${h2(title)}${o.side ? `<span style="flex:1"></span>${o.side}` : ''}</div>${o.help ? help(o.help, 'margin-top:-6px') : ''}${body}</section>`;
/** A bordered surface for lists and logs. */
export const box = (inner, extra = '') => `<div class="box pane" style="border-radius:20px;padding:4px;display:flex;flex-direction:column;gap:2px;overflow:hidden;min-width:0;${extra}">${inner}</div>`;
let id = 0;
export function field(l, value = '', o = {}) {
  const n = `f${++id}`;
  const val = o.bind ? ` value="{{ ${o.bind} }}" onInput="{{ ${o.on} }}" onChange="{{ ${o.on} }}"` : ` value="${esc(value)}"`;
  const ctl = `<input id="${n}" type="${o.type ?? 'text'}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.help || o.error ? ` aria-describedby="${n}h"` : ''}${val} spellcheck="false" style="${o.mono ? `${MONO};font-size:14px` : ''}">`;
  return `<div style="min-width:0;display:flex;flex-direction:column;gap:4px;padding-top:6px;${o.style ?? ''}"><div style="display:flex;align-items:center;gap:8px"><div style="flex:1;min-width:0">${notch(n, l, ctl, o.error)}</div>${o.after ?? ''}</div>${o.error ? `<span id="${n}h" style="padding:0 16px;font-size:12px;line-height:16px;color:${v('error')};display:flex;gap:4px;align-items:center">${ic('error', 16)}${o.error}</span>` : o.help ? `<span id="${n}h" style="padding:0 16px;font-size:12px;line-height:16px;color:${v('on-surface-variant')}">${o.help}</span>` : ''}</div>`;
}
export function select(l, options, o = {}) {
  const n = `f${++id}`;
  return `<div style="min-width:0;display:flex;flex-direction:column;gap:4px;padding-top:6px">${notch(n, l, `<select id="${n}">${options.map((x) => `<option>${x}</option>`).join('')}</select>`)}${o.help ? `<span style="padding:0 16px;font-size:12px;line-height:16px;color:${v('on-surface-variant')}">${o.help}</span>` : ''}</div>`;
}
/** A native radio with a title and one line. on: value name; pick: handler name. o.off disables it. */
export const radio = (name, title, desc, on, pick, o = {}) => `<label class="opt" style="display:flex;align-items:flex-start;gap:16px;min-height:56px;padding:12px 16px;border-radius:16px;background:${v('surface-container')}"><input type="radio" name="${name}" ${o.off ? 'disabled="{{ true }}"' : `checked="{{ ${on} }}" onChange="{{ ${pick} }}"`} style="margin-top:1px"><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px"><span style="display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:14px;font-weight:600;line-height:20px">${title}</span><span style="font-size:13px;line-height:1.4;color:${v('on-surface-variant')}">${desc}</span></span></label>`;
export const checkbox = (title, desc, on, flip) => `<label class="opt" style="display:flex;align-items:flex-start;gap:16px;min-height:56px;padding:12px 16px;border-radius:16px;background:${v('surface-container')}"><input type="checkbox" checked="{{ ${on} }}" onChange="{{ ${flip} }}" style="margin-top:1px"><span style="display:flex;flex-direction:column;gap:2px;font-size:14px;line-height:20px"><span style="font-weight:600">${title}</span>${desc ? mut(desc) : ''}</span></label>`;
export const toggle = (title, desc, on, flip) => `<button type="button" role="switch" aria-checked="{{ ${on} }}" onClick="{{ ${flip} }}" style="width:100%;min-height:48px;padding:6px 0;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;text-align:left;display:flex;align-items:center;gap:12px"><span style="flex:1;min-width:0"><span style="font-weight:600">${title}</span>${desc ? `<span style="display:block;font-size:13px;line-height:1.4;color:${v('on-surface-variant')}">${desc}</span>` : ''}</span><span class="sw" aria-hidden="true"></span></button>`;
export const facts = (pairs, w = 104) => `<dl style="display:grid;grid-template-columns:minmax(${w}px,max-content) minmax(0,1fr);gap:7px 16px;margin:0;font-size:14px;line-height:20px">${pairs.map(([k, x]) => `<dt style="color:${v('on-surface-variant')};font-size:13px">${k}</dt><dd style="margin:0;min-width:0;overflow-wrap:anywhere">${x}</dd>`).join('')}</dl>`;
export const pre = (t, extra = '') => `<pre tabindex="0" style="margin:0;padding:10px 14px;border-radius:12px;background:${v('surface-container-high')};${MONO};font-size:12.5px;line-height:1.6;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;${extra}">${t}</pre>`;
export const note = (icon, t, tone = 'plain', actions = '') => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 14px;border-radius:14px;font-size:14px;line-height:1.45;${TONE[tone]}">${ic(icon, 20)}<span style="flex:1 1 150px;text-wrap:pretty">${t}</span>${actions}</div>`;
export const bar = (pct, tone = 'primary') => `<div style="display:flex;align-items:center;gap:4px;height:10px"><div class="bar wavy" style="width:${pct};flex:none;max-width:100%;${tone === 'primary' ? '' : `background:${v(tone)}`}"></div><div style="flex:1;min-width:0;height:4px;border-radius:2px;background:${v('secondary-container')};display:flex;justify-content:flex-end;overflow:hidden"><span style="width:4px;height:4px;border-radius:2px;background:${v(tone)}"></span></div></div>`;
export const iff = (name, html, show = true) => `<sc-if value="{{ ${name} }}" hint-placeholder-val="{{ ${show} }}">${html}</sc-if>`;
export const spin = (size = 18) => `<span class="busy" aria-hidden="true" style="font-size:${size}px"></span>`;
/** A list row inside box(). */
export const line = (inner, extra = '') => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;min-height:52px;padding:8px 16px;background:var(--row);border-radius:4px;${extra}">${inner}</div>`;

/** The route: what the deployment is made of, top to bottom, ending at the address you open.
 * stops: [icon, label, value, detail, state]; state is set, todo, active, done or fail. */
export function route(stops, o = {}) {
  const look = {
    set: [`background:${v('secondary-container')};color:${v('on-secondary-container')}`, v('outline-variant')],
    todo: [`background:transparent;color:${v('on-surface-variant')};border:2px dashed ${v('outline-variant')}`, v('outline-variant')],
    active: [`background:${v('primary-container')};color:${v('primary')}`, v('outline-variant')],
    done: [`background:${v('primary')};color:${v('on-primary')}`, v('primary')],
    fail: [`background:${v('error')};color:${v('on-error')}`, v('outline-variant')],
  };
  const word = { active: 'Working', done: 'Done', fail: 'Failed', todo: 'Not yet', set: '' };
  return `<div style="display:flex;flex-direction:column;gap:14px">${h2(o.title ?? 'What will be made')}<ol style="list-style:none;margin:0;padding:0">${stops.map(([i, l, val, sub, state = 'set'], n) => {
    const last = n === stops.length - 1;
    const d = o.play ? n * 160 : 0;
    const icon = state === 'active' ? spin(18) : ic(state === 'done' ? 'check' : state === 'fail' ? 'close' : i, 18);
    return `<li style="display:flex;gap:12px;min-height:${last ? 40 : 72}px"><span style="display:flex;flex-direction:column;align-items:center;flex:none;width:40px"><span style="width:40px;height:40px;clip-path:${state === 'todo' ? 'none' : state === 'active' ? 'var(--shape-sunny)' : 'var(--shape-cookie)'};border-radius:999px;display:grid;place-items:center;flex:none;${look[state][0]};${o.play ? `animation:pop .34s ${EASE} ${d}ms both` : ''}">${icon}</span>${last ? '' : `<span aria-hidden="true" style="width:2px;flex:1;min-height:14px;margin:4px 0;border-radius:1px;background:${look[state][1]};transform-origin:top;${o.play ? `animation:down .3s ${EASE} ${d + 120}ms both` : ''}"></span>`}</span><span style="min-width:0;flex:1;padding-bottom:12px;display:flex;flex-direction:column;gap:1px"><span style="font-size:12.5px;line-height:18px;color:${v('on-surface-variant')}">${l}${o.live && word[state] ? `, ${word[state].toLowerCase()}` : ''}</span><span style="font-size:14px;line-height:20px;font-weight:600;overflow-wrap:anywhere">${val}</span>${sub ? mut(sub, 'overflow-wrap:anywhere') : ''}</span></li>`;
  }).join('')}</ol>${o.after ?? ''}</div>`;
}

const NAV = [['Instances', 'dns', 'Instances'], ['New deployment', 'add_circle', 'Main'], ['Settings', 'settings', 'Settings'], ['Included source', 'folder_zip', 'Included-Source'], ['Personal settings', 'tune', ''], ['Codex reset meter', 'timelapse', ''], ['Questions', 'quiz', ''], ['🐤', '', '']];
const titleBar = () => `<header style="height:64px;flex:none;display:flex;align-items:center;gap:10px;padding:0 12px 0 20px"><span aria-hidden="true" style="width:32px;height:32px;clip-path:var(--shape-cookie);background:${v('primary')};color:${v('on-primary')};display:grid;place-items:center">${ic('rocket_launch', 18)}</span><span style="font-weight:500;font-size:22px;line-height:28px;white-space:nowrap;color:${v('on-surface-variant')}">Radicle Deploy</span>${badge('Sample data', 'info')}<span class="wide2" style="flex:1;min-width:0;display:flex;justify-content:center"><span style="min-width:0;overflow:hidden;height:40px;padding:0 16px;border-radius:20px;background:${v('surface-container-high')};color:${v('on-surface-variant')};display:flex;align-items:center;gap:10px;font-size:14px;white-space:nowrap">${ic('search', 20)}Search pages, settings, repositories and actions<kbd style="font:inherit;font-size:12px">Ctrl+Shift+F</kbd></span></span>${iconBtn('accessibility_new', 'Accessibility tools', { is: 22 })}<span class="wide2" style="display:flex">${iconBtn('remove', 'Minimise')}${iconBtn('crop_square', 'Maximise', { is: 18 })}${iconBtn('close', 'Close window')}</span></header>`;
/** The app frame. o: nav (active entry), top (header), side (right column), foot, over (dialog). */
export const app = (o, body) => `${titleBar()}
<div class="shell" style="flex:1;min-height:0;display:flex;padding:0 12px 12px 0"><nav class="nav" aria-label="Main" style="width:216px;flex:none;display:flex;flex-direction:column;gap:2px;padding:4px 12px">${NAV.map(([n, i, f]) => { const on = n === o.nav; return `<a class="b" href="${f ? `${f}.dc.html` : '#'}"${i ? '' : ' aria-label="Help with confusing parts"'}${on ? ' aria-current="page"' : ''} style="min-height:48px;display:flex;align-items:center;gap:12px;padding:0 16px;border-radius:24px;text-decoration:none;font-size:14px;font-weight:500;color:${on ? 'var(--on-chosen)' : v('on-surface-variant')};${on ? 'background:var(--chosen)' : ''}">${i ? `${ic(i, 24, on ? "font-variation-settings:'FILL' 1" : '')}<span>${n}</span>` : `<span aria-hidden="true" style="font-size:20px">${n}</span>`}</a>`; }).join('')}<span class="wide" style="flex:1"></span><span class="wide" style="padding:8px 16px;font-size:12px;line-height:16px;color:${v('on-surface-variant')}">Version 0.1.0<br>Source ${code('63044ceffdac', 'font-size:12px')}</span></nav>
<main style="flex:1;min-width:0;min-height:0;display:flex;flex-direction:column"><div class="work" style="flex:1;min-height:0;display:flex;gap:12px"><div class="lead sheetp" style="flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;border-radius:28px;overflow:hidden">${o.top ?? ''}
<div class="scroll pad" style="flex:1;min-width:0;min-height:0;overflow:auto;padding:4px 32px 28px;display:flex;flex-direction:column;gap:${o.gap ?? 24}px;animation:rise .4s var(--fade) both">${body}</div></div>${o.side ? `<aside class="side sheetp" style="width:320px;flex:none;overflow:auto;padding:24px;border-radius:28px;display:flex;flex-direction:column;gap:20px">${o.side}</aside>` : ''}</div>
${o.foot ? `<footer class="foot" style="flex:none;min-height:64px;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:8px;padding:8px 12px 0 24px">${o.foot}</footer>` : ''}</main></div>${o.over ?? ''}`;
export const head = (title, sub, actions = '') => `<div class="head pad" style="flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;padding:24px 32px 16px"><div style="flex:1 1 280px;min-width:0"><h1 style="margin:0;font-size:28px;line-height:36px;font-weight:500;overflow-wrap:anywhere">${title}</h1>${sub ? `<p style="margin:2px 0 0;font-size:14px;line-height:1.45;color:${v('on-surface-variant')};text-wrap:pretty">${sub}</p>` : ''}</div>${actions ? row(actions) : ''}</div>`;
const STEPS = ['Target', 'Options', 'Review', 'Deploy'];
/** Wizard header: where you are, then the question this screen asks. */
export const wizard = (step, title, sub) => `<ol class="pad" aria-label="Steps" style="flex:none;list-style:none;margin:0;padding:20px 32px 0;display:flex;align-items:center;gap:8px;font-size:13px">${STEPS.map((s, i) => `<li${i === step ? ' aria-current="step"' : ''} style="display:flex;align-items:center;gap:8px;color:${i === step ? v('primary') : v('on-surface-variant')};font-weight:${i === step ? 650 : 500}">${i ? `<span aria-hidden="true" style="width:20px;height:2px;border-radius:1px;background:${i <= step ? v('primary') : v('outline-variant')}"></span>` : ''}${i < step ? ic('check_circle', 17, `color:${v('primary')}`) : ''}<span>${s}</span></li>`).join('')}</ol>${head(title, sub).replace('padding:24px 32px 16px', 'padding:8px 32px 16px')}`;
export const foot = (left, right) => `${left}<span style="flex:1"></span>${right}`;
export const dialog = (title, body, actions, w = 480) => `<div style="position:absolute;inset:0;z-index:20;background:rgb(0 0 0 / .32);display:grid;place-items:center;padding:16px;overflow:auto"><div class="float" role="dialog" aria-modal="true" aria-label="${esc(title)}" style="width:min(${w}px,100%);padding:24px;border-radius:28px;display:flex;flex-direction:column;gap:14px;animation:pop .4s var(--spring) both"><h2 style="margin:0;font-size:24px;line-height:32px;font-weight:500">${title}</h2>${body}${row(actions, { style: 'justify-content:flex-end;margin-top:4px' })}</div></div>`;

/** Wraps a body in the full board file. b.props adds tweaks for this board only. */
export function file(b) {
  const props = { accent: { editor: 'color', default: ACCENT, section: 'Look' }, motion: { editor: 'boolean', default: true, section: 'Look' }, dark: { editor: 'boolean', default: false, section: 'Look' }, ...(b.props ?? {}), $preview: { width: b.w, height: b.h } };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(b.title)}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
${HELMET.replace('/*board*/', () => `${LISTBOX_CSS}\n${b.css ?? ''}`)}
<div class="mr" ref="{{ rootRef }}" data-motion="{{ motionState }}" data-dark="{{ darkState }}" style="height:100vh;position:relative;overflow:hidden;display:flex;flex-direction:column;color:${v('on-surface')};font-family:'Google Sans Flex','Google Sans',system-ui,sans-serif;font-size:14px">
${onScale(listboxes(b.body))}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='${JSON.stringify(props).replace(/'/g, '&#39;')}'>
class Component extends DCLogic {
  state = ${b.state ?? '{}'};
  rootRef = (el) => { this.root = el; this.paint(); };
  paint() { if (this.root) { const c = this.props.accent ?? '${ACCENT}'; this.root.style.setProperty('--accent', c); this.root.dataset.own = c.toLowerCase() === '${ACCENT}' ? 'off' : 'on'; } this.lists(); }
${LISTBOX_JS}  componentDidMount() { this.paint(); }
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
