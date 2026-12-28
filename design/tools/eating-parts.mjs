// The copy progress bar and its small relatives, shared by the boards on the page "Who holds a copy".
// A bar has one segment per node. A segment is full only when that node is confirmed to have the
// newest version. While a node is saving its copy the segment moves and never shows a percentage.
import { badge, btn, code, dot, ic, iff, mut, row, v } from './lib.mjs';

const LINE = `1px solid ${v('outline-variant')}`;
/** state: [icon, word, tone of the badge] */
export const STATE = {
  waiting: ['schedule', 'Waiting', 'plain'], eating: ['restaurant', 'Eating now', 'open'], done: ['check_circle', 'Eaten', 'ok'],
  stalled: ['cloud_off', 'Offline', 'warn'], old: ['history', 'Has an older version', 'warn'], refused: ['block', 'Refuses it', 'bad'],
};

export const EAT_CSS = `
@property --m{syntax:'<angle>';inherits:false;initial-value:38deg}
@keyframes chew{0%,100%{--m:42deg}50%{--m:6deg}}
@keyframes crumbs{to{background-position:18px 50%}}
@keyframes gulp{40%{transform:scale(1.35)}}
@keyframes settle{35%{transform:scaleY(1.12)}}
@keyframes carry{from{left:0;opacity:0}12%,88%{opacity:1}to{left:calc(100% - 30px);opacity:0}}
@keyframes fresh{from{background:var(--md-sys-color-primary-container)}}
.eat{display:flex;gap:4px;height:44px}
.eat.all[data-full="yes"]{animation:settle .5s cubic-bezier(.2,0,0,1)}
.es{flex:1 1 0;min-width:0;position:relative;overflow:hidden;border-radius:5px;display:flex;align-items:center;gap:10px;padding:0 10px 0 14px;font-size:14px;font-weight:600;background-color:var(--md-sys-color-surface-container-highest);color:var(--md-sys-color-on-surface)}
.eat>.es:first-child{border-radius:14px 5px 5px 14px}.eat>.es:last-child{border-radius:5px 14px 14px 5px}.eat>.es:only-child{border-radius:18px}
.es>*{position:relative}
.es::before{content:'';position:absolute;inset:0;background:var(--md-sys-color-primary);transform:scaleX(0);transform-origin:left;transition:transform .6s cubic-bezier(.3,0,.1,1)}
.es[data-s="done"]{color:var(--md-sys-color-on-primary)}.es[data-s="done"]::before{transform:none}
.es[data-s="done"] .nm,.es[data-s="done"] .mo{background-color:var(--md-sys-color-primary)}
.es[data-s="waiting"]{background-color:transparent;box-shadow:inset 0 0 0 1.5px var(--md-sys-color-outline-variant);color:var(--md-sys-color-on-surface-variant)}
.es[data-s="eating"]{background-color:var(--md-sys-color-primary-container);color:var(--md-sys-color-on-primary-container)}
.es[data-s="stalled"],.es[data-s="old"]{color:var(--warn);background:repeating-linear-gradient(120deg,var(--warn-bg) 0 10px,color-mix(in srgb,var(--warn-bg) 72%,var(--warn)) 10px 12px)}
.es[data-s="refused"]{color:var(--del);background-color:var(--del-bg)}
.es .nm{flex:none;max-width:60%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.es[data-s="stalled"] .nm,.es[data-s="old"] .nm{background:var(--warn-bg);padding:1px 6px;margin-left:-6px;border-radius:5px}
.es .cr{flex:1;height:8px;min-width:0}
.es[data-s="eating"] .cr{background:radial-gradient(circle,var(--md-sys-color-primary) 2.6px,transparent 3.1px) 0 50%/18px 8px repeat-x;-webkit-mask:linear-gradient(90deg,transparent,#000 40%);mask:linear-gradient(90deg,transparent,#000 40%);animation:crumbs .7s linear infinite}
.es .mo{width:24px;height:24px;flex:none;border-radius:999px;display:grid;place-items:center}
.es[data-s="eating"] .mo{margin-left:-14px;background:conic-gradient(from 270deg,transparent var(--m),var(--md-sys-color-primary) var(--m) calc(360deg - var(--m)),transparent 0);animation:chew .7s ease-in-out infinite}
.es[data-s="eating"] .mo .ms{display:none}
.es[data-s="done"] .mo{animation:gulp .45s cubic-bezier(.2,0,0,1)}
.es[data-s="stalled"] .mo,.es[data-s="old"] .mo{background:var(--warn-bg)}
.eat.sm{height:12px;gap:3px}.eat.sm .es{padding:0;border-radius:3px}.eat.sm>.es:first-child{border-radius:6px 3px 3px 6px}.eat.sm>.es:last-child{border-radius:3px 6px 6px 3px}.eat.sm>.es:only-child{border-radius:6px}
.eat.sm .es .nm,.eat.sm .es .mo{display:none}.eat.sm .es .cr{height:12px}.eat.sm .es[data-s="eating"] .cr{background-size:12px 12px;background-image:radial-gradient(circle,var(--md-sys-color-primary) 2.1px,transparent 2.6px)}
.eat.sm .es[data-s="stalled"],.eat.sm .es[data-s="old"]{background:repeating-linear-gradient(120deg,var(--warn-bg) 0 4px,var(--warn) 4px 6px)}
.el{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px}
.el>div{padding:0 8px 0 14px;min-width:0}.el .nm2{display:none}
.lane{display:flex;align-items:center;min-height:76px}
.wire{flex:1 1 90px;min-width:48px;height:30px;position:relative}
.wire::before{content:'';position:absolute;left:0;right:0;top:14px;border-top:2px dashed var(--md-sys-color-outline-variant)}
.lane[data-s="eating"] .wire::before,.lane[data-s="done"] .wire::before{border-top:2px solid var(--md-sys-color-primary)}
.lane[data-s="stalled"] .wire::before{border-color:var(--warn)}
.wire .pk{display:none;position:absolute;top:0;left:calc(50% - 15px);width:30px;height:30px;border-radius:12px;place-items:center;background:var(--md-sys-color-primary);color:var(--md-sys-color-on-primary)}
.lane[data-s="eating"] .pk{display:grid;animation:carry 1.9s cubic-bezier(.4,0,.4,1) infinite}
.nodecard{flex:0 1 480px;min-width:0;display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px solid var(--md-sys-color-outline-variant);border-radius:20px;background:var(--md-sys-color-surface)}
.lane[data-s="done"] .nodecard{border-color:var(--md-sys-color-primary)}
.ans[data-new="yes"]{animation:fresh 1.6s ease-out}
@media (max-width:700px){.eat:not(.sm) .es{padding:0 8px;justify-content:flex-end}.eat:not(.sm) .es .nm{display:none}.el{grid-auto-flow:row;gap:10px}.el>div{padding:0}.el .nm2{display:inline}.lanes{flex-direction:column!important;align-items:stretch!important}.lanes>.host{width:auto!important}.lane{gap:0}.cp-toast{bottom:92px!important}.cact{justify-content:flex-start!important;margin-left:-10px}.wire{flex:0 0 48px}.nodecard{flex:1}}
`;

const seg = (s, name) => `<span class="es" data-s="${s}"><span class="nm">${name}</span><i class="cr"></i><span class="mo">`;
const segEnd = (icon) => `${ic(icon, 20, 1)}</span></span>`;
const segIcon = { waiting: 'schedule', eating: 'restaurant', done: 'check_circle', stalled: 'cloud_off', old: 'history', refused: 'block' };
/** What a screen reader hears. It says "saved a full copy", not "eaten". */
export const plain = (segs) => { const n = segs.filter((g) => g[1] === 'done').length; return `${n} of ${segs.length} nodes have saved a full copy of the newest version. ${segs.filter((g) => g[1] !== 'done').map((g) => `${g[0]}: ${({ waiting: 'waiting to start', eating: 'saving its copy now', stalled: 'offline', old: 'has an older version', refused: 'refuses this repository' })[g[1]]}`).join(', ')}`.trim(); };
/** A fixed bar. segs: [[name, state], ...]. */
export const eatBar = (repo, segs, o = {}) => `<div class="eat${o.sm ? ' sm' : ' all'}" role="progressbar" aria-label="Copies of ${repo} on other nodes" aria-valuemin="0" aria-valuemax="${segs.length}" aria-valuenow="${segs.filter((g) => g[1] === 'done').length}" aria-valuetext="${plain(segs)}">${segs.map(([n, s]) => seg(s, n) + segEnd(segIcon[s])).join('')}</div>`;
/** The same bar fed by the board. name: a value with { segs: [{ n, s, i }], done, total, plain, full }. */
export const eatBarLive = (repo, name, o = {}) => `<div class="eat${o.sm ? ' sm' : ' all'}" role="progressbar" aria-label="Copies of ${repo} on other nodes" aria-valuemin="0" aria-valuemax="{{ ${name}.total }}" aria-valuenow="{{ ${name}.done }}" aria-valuetext="{{ ${name}.plain }}" data-full="{{ ${name}.full }}"><sc-for list="{{ ${name}.segs }}" as="g">${seg('{{ g.s }}', '{{ g.n }}')}${segEnd('{{ g.i }}')}</sc-for></div>`;
const labBody = (n, w, d) => `<div style="font-size:13px;font-weight:600;line-height:18px"><span class="nm2">${n}: </span>${w}</div><div style="font-size:12.5px;line-height:17px;color:${v('on-surface-variant')}">${d}</div>`;
const retry = (n) => row(btn('Try now', { kind: 'text', aria: `Try ${n} now`, style: 'margin-left:-10px;' }) + btn('Stop retrying', { kind: 'text', aria: `Stop retrying ${n}` }), { gap: 0 });
/** Lines under a fixed bar. items: [[name, word, detail, action?], ...]. */
export const eatLabels = (items) => `<div class="el">${items.map(([n, w, d, a]) => `<div>${labBody(n, w, d)}${a === 'retry' ? retry(n) : a ?? ''}</div>`).join('')}</div>`;
export const eatLabelsLive = (name) => `<div class="el"><sc-for list="{{ ${name}.segs }}" as="g"><div>${labBody('{{ g.n }}', '{{ g.w }}', '{{ g.d }}')}${iff('g.retry', retry('this node'), false)}</div></sc-for></div>`;
/** Board script: turns [name, state, word, detail] rows into the value both live parts read. */
export const BAR_JS = `const BAR = (rows) => { const I = ${JSON.stringify(segIcon)}, P = { waiting: 'waiting to start', eating: 'saving its copy now', stalled: 'offline', old: 'has an older version', refused: 'refuses this repository' }; const done = rows.filter((r) => r[1] === 'done').length; return { total: rows.length, done, full: done === rows.length ? 'yes' : 'no', plain: done + ' of ' + rows.length + ' nodes have saved a full copy of the newest version. ' + rows.filter((r) => r[1] !== 'done').map((r) => r[0] + ': ' + P[r[1]]).join(', '), segs: rows.map(([n, s, w, d]) => ({ n, s, i: I[s], w, d, retry: s === 'stalled' })) }; };`;

export const EXPLAIN = 'Eating means that node is saving its own full copy.';
export const explain = (extra = '') => `<p style="margin:0;font-size:13px;line-height:1.45;color:${v('on-surface-variant')};${extra}">${EXPLAIN}</p>`;
export const live = (t = 'Live, checked 21:04:31') => `<span style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;color:${v('on-surface-variant')};white-space:nowrap">${dot('ok', true)}${t}</span>`;
export const ver = (x) => code(x, 'font-size:12.5px');
export const onlineDot = (on) => `<span style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap">${dot(on ? 'ok' : 'off')}${on ? 'Online' : 'Offline'}</span>`;
/** The switch-off answer. tone: ok, wait, private, unknown. The words are the state; the icon and colour only repeat it. */
export const answer = (tone, title, text, o = {}) => { const [i, bg, fg] = { ok: ['check_circle', 'var(--add-bg)', 'var(--add)'], wait: ['hourglass_top', 'var(--warn-bg)', 'var(--warn)'], private: ['lock', v('surface-container-highest'), v('on-surface-variant')], unknown: ['help', v('surface-container-highest'), v('on-surface-variant')] }[tone]; return `<div style="display:flex;align-items:flex-start;gap:14px"><span aria-hidden="true" style="width:44px;height:44px;border-radius:20px;flex:none;display:grid;place-items:center;background:${bg};color:${fg}">${ic(i, 26, 1)}</span><div style="flex:1;min-width:0"><p style="margin:0;font-size:20px;line-height:26px;font-weight:600">${title}</p><p style="margin:3px 0 0;font-size:14px;line-height:1.5;max-width:76ch">${text}</p>${o.more ?? ''}</div></div>`; };
export const whileOff = `<div style="border-top:${LINE};padding-top:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px 24px">${[['outbox', 'New pushes from here wait', 'They go out when this computer is on again.'], ['web_asset_off', 'This page cannot be opened', 'The app runs on the same computer.'], ['handshake', 'Other nodes make no promise', 'They can stop keeping a copy at any time.']].map(([i, t, d]) => `<div style="display:flex;gap:10px">${ic(i, 20, 0, `color:${v('on-surface-variant')};margin-top:1px`)}<div style="font-size:13px;line-height:18px"><strong style="font-weight:600">${t}</strong><br>${mut(d)}</div></div>`).join('')}</div>`;
export { badge };
