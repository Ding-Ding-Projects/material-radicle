// Parts shared by the API client and Ollama boards. Look rules come from design/README.md.
import { app, badge, btn, chip, code, esc, head, ic, iff, mut, PAGES, panel, row, subTabs, v } from './lib.mjs';

const LINE = `1px solid ${v('outline-variant')}`;
const MONO = `font-family:'Google Sans Code',ui-monospace,monospace`;

/** A variable as people write it: two braces, a name, two braces. The braces are split so the canvas does not read them as a hole. */
export const hv = (n, bad) => `<span style="${MONO};font-size:.95em;padding:1px 4px;border-radius:5px;white-space:nowrap;background:${bad ? 'var(--del-bg)' : v('primary-container')};color:${bad ? 'var(--del)' : v('on-primary-container')}">{<span>{</span>${n}}<span>}</span></span>`;
/** The same inside a code block, with no box. */
export const bv = (n) => `<span style="color:${v('primary')}">{<span>{</span>${n}}<span>}</span></span>`;

const VERB = { GET: 'var(--add)', POST: 'var(--warn)', DEL: 'var(--del)', PUT: v('primary') };
export const verb = (m, w = 44) => `<span style="${MONO};font-size:12px;font-weight:600;flex:none;width:${w}px;color:${VERB[m] ?? v('primary')}">${m}</span>`;
export const status = (n, t = '') => badge(`${n}${t ? ` ${t}` : ''}`, n < 300 ? 'ok' : n < 500 ? 'warn' : 'bad');
export const spin = (size = 18) => ic('progress_activity', size, 0, `color:${v('primary')};animation:spin 1.2s linear infinite`);
export const done = (size = 18) => ic('check_circle', size, 1, 'color:var(--add)');
export const fail = (size = 18) => ic('cancel', size, 1, 'color:var(--del)');

/** JSON, HTTP or script text with light colouring and line numbers. */
export function codeView(text, o = {}) {
  const words = o.lang === 'js' ? /(\/\/.*$)|('(?:[^'\\]|\\.)*')|\b(const|let|function|return|if|else|await|async|for|of|new|import|from|print|with|as)\b|\b(\d+)\b/gm : /("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null|-?\d+(?:\.\d+)?)\b/g;
  const paint = (line) => {
    let out = '', at = 0;
    for (const m of line.matchAll(words)) {
      out += esc(line.slice(at, m.index)); at = m.index + m[0].length;
      const c = o.lang === 'js' ? (m[1] ? v('on-surface-variant') : m[2] ? 'var(--add)' : m[3] ? v('primary') : 'var(--warn)') : (m[2] ? v('primary') : m[1] ? 'var(--add)' : 'color-mix(in srgb,var(--warn) 86%,var(--md-sys-color-on-surface))');
      out += `<span style="color:${c}">${esc(m[0])}</span>`;
    }
    out += esc(line.slice(at));
    return out.replace(/\{\{(\w+)\}\}/g, (_, n) => bv(n)).replace(/\{\{/g, '{<span>{</span>');
  };
  return `<div tabindex="0" role="region" aria-label="${esc(o.label ?? 'Text')}" style="overflow:auto;${o.max ? `max-height:${o.max}px;` : ''}background:var(--row);border-radius:${o.square ? 0 : 14}px;padding:8px 0;${MONO};font-size:12.5px;line-height:20px">${text.split('\n').map((l, i) => `<div style="display:flex;min-width:max-content;${o.mark?.includes(i + 1) ? `background:color-mix(in srgb,var(--md-sys-color-primary) 10%,transparent)` : ''}"><span aria-hidden="true" style="width:40px;flex:none;padding-right:12px;text-align:right;color:${v('on-surface-variant')};user-select:none">${i + 1}</span><span style="white-space:pre;padding-right:16px">${paint(l) || ' '}</span></div>`).join('')}</div>`;
}

/** A line of a search box and its filters, all on one middle line. */
export const toolLine = (inner) => `<div class="tools" style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px">${inner}</div>`;
/** One choice of several, as a row of chips. Pair with pickVals. */
export const pick = (key, items, o = {}) => `<div role="group" aria-label="${o.aria ?? key}" style="display:flex;flex-wrap:wrap;gap:6px">${items.map(([id, l, icon]) => chip(l, `${key}_${id}`, `go_${key}_${id}`, { icon, big: o.big })).join('')}</div>`;
export const pickVals = (key, ids) => ids.map((id) => `${key}_${id}: s.${key} === '${id}', go_${key}_${id}: set({ ${key}: '${id}' }),`).join(' ');

/** A table cell row: columns keep their width in every row. cells: [html, css] */
export const cells = (xs, o = {}) => `<li class="row"${o.on ? ` data-on="{{ ${o.on} }}"` : ''} style="display:flex;flex-wrap:${o.wrap ? 'wrap' : 'nowrap'};align-items:center;gap:4px 12px;min-height:${o.h ?? 44}px;padding:4px 16px;border-top:${LINE};background:${v('surface-container-low')};font-size:14px">${xs.map(([h, st = 'flex:1;min-width:0']) => `<span style="${st}">${h}</span>`).join('')}</li>`;
export const wrapWide = (inner, min) => `<div style="overflow-x:auto"><div style="min-width:${min}px">${inner}</div></div>`;
export const headRow = (xs) => `<div style="display:flex;align-items:center;gap:12px;min-height:34px;padding:0 16px;font-size:12px;font-weight:600;color:${v('on-surface-variant')};background:${v('surface-container')}">${xs.map(([h, st = 'flex:1;min-width:0']) => `<span style="${st}">${h}</span>`).join('')}</div>`;

const treeRow = (o) => {
  const on = o.on;
  return `<${o.href ? `a href="${o.href}.dc.html"` : 'button type="button"'} class="row"${on ? ' aria-current="true"' : ''}${o.open != null ? ` aria-expanded="${o.open}"` : ''} style="width:100%;min-height:34px;padding:0 8px 0 ${8 + (o.depth ?? 0) * 14}px;border:0;border-radius:12px;background:${on ? v('secondary-container') : 'transparent'};color:${on ? v('on-secondary-container') : v('on-surface')};font:inherit;font-size:13.5px;font-weight:${o.bold ? 600 : 400};text-align:left;text-decoration:none;display:flex;align-items:center;gap:6px">${o.open != null ? ic(o.open ? 'expand_more' : 'chevron_right', 18) : ''}${o.verb ? verb(o.verb, 36) : ''}<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${o.t}</span>${o.end ?? ''}</${o.href ? 'a' : 'button'}>`;
};
const lock = ic('lock', 15, 0, `color:${v('on-surface-variant')}`);
/** The collection list at the left of the request pages. */
export function tree(active, o = {}) {
  const r = (verbName, t, depth = 2, href) => treeRow({ verb: verbName, t, depth, on: t === active, href, end: t === active && o.unsaved ? `<span aria-label="Not saved" style="width:8px;height:8px;border-radius:12px;background:${v('primary')}"></span>` : '' });
  return `<aside class="api-tree" aria-label="Collections" style="flex:1 1 248px;max-width:100%;min-width:0">${panel('Collections', `<div style="padding:0 0 2px"><input aria-label="Find a request" placeholder="Find a request" style="width:100%;min-height:36px;padding:0 12px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};color:${v('on-surface')};font:inherit;font-size:13.5px"></div><div style="display:grid;grid-template-columns:minmax(0,1fr);gap:1px;margin:0 -8px">
${treeRow({ t: 'Material Radicle', open: true, bold: true, end: lock })}
${treeRow({ t: 'This host', open: false, depth: 1, end: mut('4') })}
${treeRow({ t: 'Repositories', open: true, depth: 1, end: mut('9') })}
${r('GET', 'List repositories', 2, 'Api-Request')}${r('GET', 'One repository')}${r('GET', 'Commits')}${r('GET', 'Read a file')}
${treeRow({ t: 'Issues and patches', open: false, depth: 1, end: mut('4') })}
${treeRow({ t: 'People and nodes', open: false, depth: 1, end: mut('3') })}
${treeRow({ t: 'Sign in', open: false, depth: 1, end: mut('6') })}
${treeRow({ t: 'Actions', open: true, depth: 1, end: mut('2') })}
${r('GET', 'What the host can do')}${r('POST', 'Run an action', 2, 'Api-Body')}
${o.own === false ? '' : `${treeRow({ t: 'My checks', open: true, bold: true, on: active === 'My checks', href: active === 'My checks' ? undefined : 'Api-Collections' })}${r('GET', 'Node is healthy', 1)}${r('GET', 'Open patches', 1)}${r('POST', 'Tell the team', 1)}${o.extra ? r('POST', o.extra, 1) : ''}`}
</div>`, { actions: btn('New', { kind: 'text', icon: 'add' }), gap: 8 })}</aside>`;
}
/** Tree on the left, work on the right. On a phone the tree drops under the work. */
export const bench = (left, work) => `<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">${left}<div style="flex:999 1 560px;min-width:0;display:flex;flex-direction:column;gap:16px">${work}</div></div>`;
export const API_CSS = `.api-tree button[aria-current],.api-tree a[aria-current]{font-weight:600!important}
@media (max-width:700px){.api-tree{order:9}.api-tree input{min-height:48px}.api-tree .row{min-height:48px!important}}
@media (min-width:701px){.tools>div:not(:first-child),.tools>button,.tools>a{min-height:42px!important;align-items:center}}
.mr [role="status"]:empty{display:none!important}
.mr nav[aria-label$="sections"] a[aria-current="page"]{scroll-initial-target:nearest}
@keyframes come{from{opacity:0;transform:translateX(-10px)}}`;

/** Any suite under Tools. The Tools item joins the rail here until the shared page list has it. */
function toolApp(o, body) {
  const has = PAGES.some((p) => p[0] === 'Tools');
  if (!has) PAGES.splice(4, 0, ['Tools', 'construction', 'Api-Request']);
  const out = app({ nav: 'Tools', tab: o.tab, over: o.over, busy: o.busy }, body);
  if (!has) PAGES.splice(4, 1);
  return out;
}
const env = (name) => `<button type="button" style="min-height:38px;padding:0 10px 0 12px;border:1px solid ${v('outline')};border-radius:999px;background:transparent;color:${v('on-surface')};font:inherit;font-size:14px;display:inline-flex;align-items:center;gap:6px;white-space:nowrap">${ic('data_object', 18)}<span style="font-size:13px;color:${v('on-surface-variant')}">Environment</span>${name}${ic('expand_more', 18)}</button>`;
export function apiPage(active, body, o = {}) {
  return toolApp({ tab: 'API client', over: o.over }, `${head(o.title ?? 'API client', o.sub ?? 'Build, send and test web requests. Everything stays on this device.', o.actions ?? env('This host'))}
${subTabs('API client sections', [['Requests', 'send', 0, 'Api-Request'], ['Variables', 'data_object', 0, 'Api-Variables'], ['Runs', 'playlist_play', 0, 'Api-Runner'], ['Live', 'sync_alt', 0, 'Api-Live'], ['Mocks', 'dns', 0, 'Api-Mocks'], ['Import and export', 'swap_horiz', 0, 'Api-Import'], ['Documentation', 'article', 0, 'Api-Docs'], ['History', 'history', 0, 'Api-History'], ['Allowed addresses', 'shield', 0, 'Api-Allowed']], active)}
${body}`);
}
export function ollamaPage(active, body, o = {}) {
  return toolApp({ tab: 'Local models', over: o.over }, `${head(o.title ?? 'Local models', o.sub ?? 'Models that run on this computer with Ollama. Nothing you type leaves it.', o.actions ?? '')}
${subTabs('Local model sections', [['Runtime', 'memory', 0, 'Ollama-Runtime'], ['Find a model', 'search', 0, 'Ollama-Find'], ['Downloads', 'download', 3, 'Ollama-Downloads'], ['Chat', 'chat', 0, 'Ollama-Chat'], ['Start a program', 'rocket_launch', 0, 'Ollama-Launch']], active)}
${body}`);
}
/** The address line: method, address, Send. */
export const urlBar = (m, url, action) => `<section aria-label="Request address" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px"><button type="button" aria-label="Method, ${m}" style="min-height:44px;padding:0 8px 0 14px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};color:${VERB[m] ?? v('primary')};${MONO};font-size:13.5px;font-weight:600;display:inline-flex;align-items:center;gap:4px">${m}${ic('expand_more', 18)}</button><div role="textbox" tabindex="0" aria-label="Address" style="flex:1 1 300px;min-width:0;min-height:44px;padding:10px 12px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};${MONO};font-size:13.5px;line-height:22px;overflow-wrap:anywhere">${url}</div>${action}</section>`;
export const reqTabs = (o) => `<div style="padding:8px 12px;border-bottom:${LINE}">${o}</div>`;
export const kv = (rows, o = {}) => wrapWide(headRow([['', 'width:18px'], ['Name', 'flex:1 1 0;min-width:0'], ['Value', 'flex:1.4 1 0;min-width:0'], [o.third ?? 'About', 'flex:1.2 1 0;min-width:0']]) + `<ul style="list-style:none;margin:-1px 0 0;padding:0">${rows.map(([on, a, b, c]) => cells([[`<input type="checkbox" aria-label="Send ${esc(a)}"${on ? ' checked="{{ true }}"' : ''} style="width:18px;height:18px;margin:0;accent-color:${v('primary')}">`, 'width:18px;display:flex'], [code(a), 'flex:1 1 0;min-width:0'], [b, `flex:1.4 1 0;min-width:0;${MONO};font-size:13px;overflow-wrap:anywhere`], [mut(c), 'flex:1.2 1 0;min-width:0']])).join('')}</ul>`, o.min ?? 440);
export { row, iff };
