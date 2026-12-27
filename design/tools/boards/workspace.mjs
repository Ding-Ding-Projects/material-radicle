// The docking workspace: the default layout, a tab being moved, saved layouts and the narrow view.
import { app, badge, bar, btn, chip, code, cols, col, dot, esc, facts, field, grow, head, help, ic, iconBtn, idc, iff, kbd, label, li, list, mut, note, p, panel, row, split, v, dl } from '../lib.mjs';
import { states } from '../states.mjs';

export const pages = [['workspace', 'Workspace and docking']];

const LINE = `1px solid ${v('outline-variant')}`;
const src = ['use crate::policy::Policy;', 'use crate::node::Node;', '', '/// A site made from the files in one folder.', 'pub struct Site {', '    name: String,', '    title: Option<String>,', '}', '', 'impl Site {', '    pub fn title(&self) -> &str {', '        self.title.as_deref().unwrap_or(&self.name)', '    }', '}'];
const sub = (inner) => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:44px;padding:4px 14px;border-bottom:${LINE}">${inner}</div>`;
const PANELS = {
  source: ['Source', 'code', sub(`${code('src / <strong>site.rs</strong>')}${mut('112 lines')}<span style="flex:1"></span>${btn('Blame', { kind: 'text' })}`) + `<div style="padding:6px 0;overflow-x:auto">${src.map((t, i) => `<div style="display:flex;min-height:24px;font-family:'Roboto Mono',monospace;font-size:13px;line-height:24px"><span style="width:44px;flex:none;text-align:right;padding-right:16px;color:${v('on-surface-variant')};user-select:none">${i + 1}</span><span style="white-space:pre">${esc(t)}</span></div>`).join('')}</div>`],
  patch: ['Patch 1f3e', 'merge', sub(`${badge('Open', 'open')}<strong style="font-weight:600">Add seeding policy screen</strong>${mut('demo-bo')}<span style="flex:1"></span>${btn('Review', { kind: 'text' })}`) + `<div style="padding:6px 0;overflow-x:auto">${[[12, 12, ' ', 'pub fn policy(&self) -> Policy {'], [13, null, '-', '    Policy::All'], [null, 13, '+', '    self.policy.unwrap_or(Policy::Followed)'], [14, 14, ' ', '}']].map((x) => dl(...x)).join('')}</div>`],
  issues: ['Issues', 'adjust', list([['Clone button copies the wrong id', 'bug', '2 h'], ['Search ignores accents', 'search', '1 d'], ['Page is slow with 4,000 commits', 'speed', '3 d']].map(([t, l, w]) => li(`${ic('adjust', 18, 0, 'color:var(--add)')}${grow(t, 140)}${label(l)}${mut(w)}`, { h: 44 })))],
  changes: ['Changes', 'edit_note', list([['M', 'src/site.rs'], ['M', 'src/policy.rs'], ['A', 'docs/policy.md']].map(([s, f]) => li(`<input type="checkbox" checked="{{ true }}" aria-label="Include ${f}" style="width:18px;height:18px;margin:0;accent-color:${v('primary')}">${code(f, 'flex:1')}${badge(s === 'A' ? 'Added' : 'Changed')}`, { h: 44 }))) + `<div style="display:grid;gap:10px;padding:14px;border-top:${LINE}">${field('Commit message', 'Follow the default seeding policy')}${row(btn('Commit 3 files', { kind: 'filled' }))}</div>`],
  jobs: ['Jobs', 'pending_actions', list([li(`${grow(`<div style="display:grid;gap:6px"><span>Fetching heartwood ${mut('3 peers, 40 s')}</span>${bar(62)}</div>`, 200)}${btn('Cancel', { kind: 'text' })}`), li(`${ic('check', 18, 0, 'color:var(--add)')}${grow('Synced demo-garden', 140)}${mut('6.1 s')}`, { h: 44 }), li(`${ic('error', 18, 0, 'color:var(--del)')}${grow('Push to demo-chen did not finish', 140)}${btn('Open', { kind: 'text' })}`, { h: 44 })])],
  peers: ['Peers', 'group', list([['demo-alice', 'ok', 'Has the newest copy'], ['demo-bo', 'ok', 'Has the newest copy'], ['demo-chen', 'warn', 'One commit behind']].map(([n, t, d]) => li(`${dot(t)}${grow(n, 90)}${mut(d)}`, { h: 44 })))],
};
const ids = Object.keys(PANELS);
const menuRow = (icon, t, on, key = '', off) => `<button type="button" role="menuitem" onClick="{{ ${on} }}"${off ? ` disabled="{{ ${off} }}"` : ''} style="width:100%;min-height:40px;padding:0 12px;border:0;border-radius:12px;background:transparent;color:inherit;font:inherit;font-size:14px;text-align:left;display:flex;align-items:center;gap:10px">${ic(icon, 18)}<span style="flex:1">${t}</span>${key ? mut(key, 'font-size:12px') : ''}</button>`;
const float = `box-shadow:0 12px 32px rgba(0,0,0,.28);background:${v('surface-container-high')};border-radius:20px`;

function group(g, name, extra = '') {
  return iff(`${g}Show`, `<section data-group="${g}" aria-label="${name}" style="position:relative;min-width:0;min-height:0;display:flex;flex-direction:column;border:${LINE};border-radius:20px;background:${v('surface-container-low')};${extra}">
<div style="display:flex;align-items:flex-end;min-height:42px;border-bottom:${LINE};background:${v('surface-container')};border-radius:11px 11px 0 0"><div role="tablist" aria-label="${name} tabs" style="flex:1;min-width:0;display:flex;gap:2px;padding:4px 4px 0;overflow-x:auto"><sc-for list="{{ ${g}Tabs }}" as="t" hint-placeholder-count="2"><span data-tab="{{ t.id }}" draggable="true" style="display:flex;align-items:center;flex:none;height:38px;border-radius:9px 9px 0 0;border-top:3px solid {{ t.colour }};background:{{ t.back }};color:{{ t.ink }}"><button type="button" role="tab" aria-selected="{{ t.on }}" class="tabb" onClick="{{ t.pick }}" style="height:35px;border:0;background:transparent;color:inherit;font:inherit;font-size:13.5px;font-weight:550;padding:0 10px;display:flex;align-items:center;gap:6px;white-space:nowrap"><span class="ms" aria-hidden="true" style="font-size:17px">{{ t.icon }}</span>{{ t.name }}</button><sc-if value="{{ t.closable }}" hint-placeholder-val="{{ true }}"><button type="button" aria-label="{{ t.closeName }}" onClick="{{ t.close }}" style="height:28px;margin-right:4px;border:0;border-radius:12px;background:transparent;color:inherit;font:inherit;font-size:12px;display:flex;align-items:center;gap:3px;padding:0 6px">${ic('close', 15)}Close</button></sc-if></span></sc-for></div>
<div style="display:flex;padding:2px 4px"><a class="hit" href="New-Tab-Catalog.dc.html" aria-label="Open a tab in ${name}" style="width:34px;height:34px;display:grid;place-items:center;color:${v('on-surface-variant')}">${ic('add', 20)}</a>${iconBtn('more_vert', `Actions for the open tab in ${name}`, { on: `${g}Menu`, size: 34 })}<button type="button" aria-label="Fill the workspace with ${name}" aria-pressed="{{ ${g}Max }}" onClick="{{ ${g}Fill }}" class="mr-wide" style="width:34px;height:34px;border:0;border-radius:999px;background:transparent;color:${v('on-surface-variant')};display:grid;place-items:center;padding:0">${ic('fullscreen', 20)}</button></div></div>
<div role="tabpanel" aria-label="${name} content" style="flex:1;min-height:0;overflow:auto">${ids.map((k) => iff(`${g}_${k}`, PANELS[k][2], false)).join('')}${iff(`${g}Empty`, `<div style="padding:16px">${help('Nothing is open here. Drag a tab in, or open one.')}</div>`, false)}</div>
${iff(`${g}Drop`, `<div style="position:absolute;inset:42px 0 0 0;display:flex;pointer-events:none"><div style="flex:1;margin:4px;border:2px dashed ${v('primary')};border-radius:14px;background:color-mix(in srgb,${v('primary')} 16%,transparent);display:grid;place-items:center;animation:pop .18s cubic-bezier(.2,0,0,1) both"><span style="padding:6px 12px;border-radius:12px;background:${v('primary')};color:${v('on-primary')};font-weight:600;font-size:13px">Add {{ dragName }} to this group</span></div></div>`, false)}
${iff(`${g}MenuOpen`, `<div role="menu" aria-label="Tab actions" style="position:absolute;top:44px;right:6px;z-index:6;width:min(290px,calc(100% - 12px));padding:6px;${float};animation:pop .16s cubic-bezier(.2,0,0,1) both">${menuRow('push_pin', '{{ pinText }}', 'pin')}${menuRow('splitscreen_right', 'Move to the right', 'mvSide', 'Alt+Shift+R', 'atSide')}${menuRow('splitscreen_bottom', 'Move to the bottom', 'mvBottom', 'Alt+Shift+B', 'atBottom')}${menuRow('dock_to_left', 'Move to the main area', 'mvMain', 'Alt+Shift+M', 'atMain')}${menuRow('picture_in_picture', 'Float over the page', 'mvFloat', 'Alt+Shift+F', 'atFloat')}${menuRow('undo', 'Reopen a closed tab', 'reopen', 'Alt+Shift+T', 'noneClosed')}</div>`, false)}</section>`);
}

const MAPS = {
  Default: '<rect x="1" y="1" width="58" height="46" rx="4"/><rect x="63" y="1" width="32" height="46" rx="4"/><rect x="1" y="51" width="94" height="16" rx="4"/>',
  Review: '<rect x="1" y="1" width="46" height="66" rx="4"/><rect x="51" y="1" width="44" height="66" rx="4"/>',
  Writing: '<rect x="1" y="1" width="94" height="66" rx="4"/><rect x="58" y="36" width="32" height="26" rx="4" data-f="1"/>',
};
const map = (n) => `<svg aria-hidden="true" width="96" height="68" viewBox="0 0 96 68" style="flex:none" fill="${v('surface-container-highest')}" stroke="${v('outline')}" stroke-width="1.5">${MAPS[n].replace('data-f="1"', `fill="${v('primary-container')}" stroke="${v('primary')}"`)}</svg>`;
const L = states([['ready', 'Three saved'], ['empty', 'None saved'], ['busy', 'Restoring'], ['bad', 'Would not load']]);

export default [
  {
    name: 'Workspace-Layout', title: 'Docked workspace', page: 'workspace',
    note: { shows: 'The page area as movable groups of tabs. The tabs keep everything they have today: close, pin, menus with shortcuts, reopening and one tab per repository.', try: 'Drag a tab onto another group, or use the three dots to move, float or pin it. Drag the bars between groups, or focus one and press the arrow keys. Press Reset layout. Narrow the window: all tabs join one group.', unbuilt: 'All of the docking. Today there is one tab strip and one page. The app would use the public dockview-core package, pinned, with these tokens as its theme.' },
    css: `.mr-shell>div>div:first-child{display:none!important}.mr-main{padding:10px 12px 12px!important;gap:10px!important}.mr .tabb[aria-selected]{background:transparent!important;color:inherit!important}.sash{flex:none;border:0;background:transparent;position:relative;touch-action:none}.sash::after{content:'';position:absolute;border-radius:3px;background:var(--md-sys-color-outline)}.sash:hover::after,.sash:focus-visible::after{background:var(--md-sys-color-primary)}.sx{cursor:col-resize}.sx::after{left:4px;width:3px;top:calc(50% - 16px);height:32px}.sy{cursor:row-resize}.sy::after{top:4px;height:3px;left:calc(50% - 16px);width:32px}@media (max-width:700px){.sash{display:none}.dock{display:flex!important;flex-direction:column}.dock>section{flex:1;min-height:520px}}`,
    state: `{ g: { main: ['source', 'patch'], side: ['changes', 'issues'], bottom: ['jobs', 'peers'], float: [] }, act: { main: 'source', side: 'changes', bottom: 'jobs', float: '' }, pins: ['source'], closed: [], menu: '', max: '', w: 36, h: 30, drag: '', over: '', find: false, q: '' }`,
    body: app({ nav: 'Repositories' }, `<header style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px"><h1 style="margin:0 6px 0 4px;font-size:20px;line-height:28px;font-weight:600">demo-garden</h1>${badge('2 ahead')}${mut('main')}<span style="flex:1"></span>${btn('Find a tab', { kind: 'text', icon: 'tab_search', on: 'flipFind' })}<span class="mr-wide">${btn('Layouts', { kind: 'text', icon: 'dashboard', href: 'Workspace-Saved-Layouts.dc.html' })}</span>${btn('Reset layout', { kind: 'outlined', on: 'reset' })}</header>
${iff('find', `<div style="padding:12px;${float};box-shadow:none;border:${LINE};animation:pop .18s cubic-bezier(.2,0,0,1) both;display:grid;gap:6px">${field('Find an open or closed tab', '', { bind: 'q', on: 'setQ' })}<ul style="list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px"><sc-for list="{{ found }}" as="f" hint-placeholder-count="6"><li><button type="button" onClick="{{ f.go }}" class="row" style="min-height:38px;padding:0 12px;border:${LINE};border-radius:12px;background:${v('surface')};color:inherit;font:inherit;font-size:14px;display:flex;align-items:center;gap:8px">{{ f.name }}<span style="font-size:12px;color:${v('on-surface-variant')}">{{ f.where }}</span></button></li></sc-for></ul>${iff('noFound', help('No tab has that name.'), false)}</div>`, false)}
<div class="mr-wide">${`<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:4px 10px;border:1px dashed ${v('outline')};border-radius:14px">${mut('On this board only')}${chip('Default', 'isPlain', 'reset')}${chip('Dragging a tab', 'isDrag', 'showDrag')}${chip('Floating group', 'isFloat', 'showFloat')}</div>`}</div>
<div class="dock" ref="{{ dock }}" style="position:relative;flex:1;min-height:640px;display:grid;grid-template-columns:{{ colsT }};grid-template-rows:{{ rowsT }}">
${group('main', 'Main area')}
${iff('sideSash', `<button type="button" role="separator" aria-orientation="vertical" aria-label="Width of the right group" aria-valuenow="{{ w }}" data-sash="w" onKeyDown="{{ keyW }}" class="sash sx" style="width:11px;padding:0"></button>`)}
${group('side', 'Right group')}
${iff('botSash', `<button type="button" role="separator" aria-orientation="horizontal" aria-label="Height of the bottom group" aria-valuenow="{{ h }}" data-sash="h" onKeyDown="{{ keyH }}" class="sash sy" style="height:11px;padding:0;grid-column:1/-1"></button>`)}
${group('bottom', 'Bottom group', 'grid-column:1/-1')}
${group('float', 'Floating group', 'position:absolute;right:38%;top:36%;width:min(460px,92%);height:220px;z-index:5;border-color:transparent;box-shadow:0 14px 40px rgba(0,0,0,.32);animation:pop .22s cubic-bezier(.2,0,0,1) both')}
</div><span role="status" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)" class="sr">{{ said }}</span>`),
    vals: `...(() => {
        const META = ${JSON.stringify(Object.fromEntries(ids.map((k) => [k, PANELS[k].slice(0, 2)])))};
        const AREA = { main: 'Main area', side: 'Right', bottom: 'Bottom', float: 'Floating' };
        const narrow = typeof innerWidth === 'number' && innerWidth <= 700;
        const first = { g: { main: ['source', 'patch'], side: ['changes', 'issues'], bottom: ['jobs', 'peers'], float: [] }, act: { main: 'source', side: 'changes', bottom: 'jobs', float: '' }, closed: [], menu: '', max: '', w: 36, h: 30, drag: '', over: '', said: 'Layout reset' };
        const groupOf = (st, id) => Object.keys(st.g).find((k) => st.g[k].includes(id));
        const move = (id, to) => this.setState((st) => {
          const from = groupOf(st, id); if (!to || from === to) return { drag: '', over: '', menu: '' };
          const g = { ...st.g }; if (from) g[from] = g[from].filter((x) => x !== id); g[to] = [...g[to], id];
          return { g, act: { ...st.act, ...(from ? { [from]: g[from][0] ?? '' } : {}), [to]: id }, closed: st.closed.filter((x) => x !== id), drag: '', over: '', menu: '', max: '', said: META[id][0] + ' moved to ' + AREA[to] };
        });
        const close = (id) => this.setState((st) => { const k = groupOf(st, id); if (!k || st.pins.includes(id)) return {}; const list = st.g[k].filter((x) => x !== id); return { g: { ...st.g, [k]: list }, act: { ...st.act, [k]: st.act[k] === id ? list[0] ?? '' : st.act[k] }, closed: [...st.closed, id], menu: '', said: META[id][0] + ' closed' }; });
        const real = narrow ? { main: Object.values(s.g).flat(), side: [], bottom: [], float: [] } : s.g;
        const o = { find: s.find, q: s.q, w: s.w, h: s.h, said: s.said ?? '', flipFind: flip('find'), setQ: (e) => this.setState({ q: e.target.value }), reset: set(first) };
        for (const k of ['main', 'side', 'bottom', 'float']) {
          const act = narrow && k === 'main' ? (real.main.includes(s.act.main) ? s.act.main : real.main[0]) : s.act[k];
          o[k + 'Show'] = s.max ? s.max === k : k === 'main' || real[k].length > 0;
          o[k + 'Empty'] = !real[k].length;
          o[k + 'Max'] = s.max === k; o[k + 'Fill'] = set({ max: s.max === k ? '' : k, menu: '' });
          o[k + 'Menu'] = set({ menu: s.menu === k ? '' : k }); o[k + 'MenuOpen'] = s.menu === k && !!act;
          o[k + 'Drop'] = !!s.drag && s.over === k;
          for (const id of Object.keys(META)) o[k + '_' + id] = act === id && real[k].includes(id);
          o[k + 'Tabs'] = real[k].map((id) => { const on = id === act, pin = s.pins.includes(id); return { id, name: META[id][0], icon: pin ? 'push_pin' : META[id][1], on, closable: on && !pin, closeName: 'Close ' + META[id][0], colour: on ? 'var(--md-sys-color-primary)' : 'transparent', back: on ? 'var(--md-sys-color-surface-container-low)' : 'transparent', ink: on ? 'var(--md-sys-color-on-surface)' : 'var(--md-sys-color-on-surface-variant)', pick: () => this.setState((st) => ({ act: { ...st.act, [k]: id }, menu: '' })), close: () => close(id) }; });
        }
        const mine = s.menu ? (narrow ? s.act.main : s.act[s.menu]) : '';
        const at = mine ? groupOf(s, mine) : '';
        const name = (k) => k[0].toUpperCase() + k.slice(1);
        for (const k of ['main', 'side', 'bottom', 'float']) { o['mv' + name(k)] = () => mine && move(mine, k); o['at' + name(k)] = at === k; }
        o.pinText = s.pins.includes(mine) ? 'Unpin' : 'Pin'; o.pin = set({ pins: s.pins.includes(mine) ? s.pins.filter((x) => x !== mine) : [...s.pins, mine], menu: '' });
        o.noneClosed = !s.closed.length; o.reopen = () => s.closed.length && move(s.closed[s.closed.length - 1], 'main');
        const hits = Object.keys(META).filter((id) => META[id][0].toLowerCase().includes(s.q.toLowerCase()));
        o.found = hits.map((id) => ({ name: META[id][0], where: groupOf(s, id) ? AREA[groupOf(s, id)] : 'Closed', go: () => { const k = groupOf(s, id); k ? this.setState({ act: { ...s.act, [narrow ? 'main' : k]: id }, max: '' }) : move(id, 'main'); } }));
        o.noFound = !hits.length;
        o.isFloat = s.g.float.length > 0; o.isDrag = !!s.drag; o.isPlain = !o.isFloat && !o.isDrag; o.dragName = s.drag ? META[s.drag][0] : '';
        o.showDrag = set({ ...first, drag: 'patch', over: 'side' }); o.showFloat = set({ ...first, g: { ...first.g, side: ['changes'], float: ['issues'] }, act: { ...first.act, float: 'issues' } });
        const side = o.sideShow && o.mainShow, bot = o.bottomShow && !s.max;
        o.sideSash = side; o.botSash = bot; o.colsT = side ? 'minmax(0,1fr) 11px minmax(0,' + s.w + '%)' : 'minmax(0,1fr)'; o.rowsT = bot ? 'minmax(0,1fr) 11px minmax(0,' + s.h + '%)' : 'minmax(0,1fr)';
        const step = (key, more, less) => (e) => { const d = e.key === more ? 4 : e.key === less ? -4 : 0; if (d) { e.preventDefault(); this.setState((st) => ({ [key]: Math.max(18, Math.min(66, st[key] + d)) })); } };
        o.keyW = step('w', 'ArrowLeft', 'ArrowRight'); o.keyH = step('h', 'ArrowUp', 'ArrowDown');
        this.move = move;
        o.dock = (el) => {
          if (!el || el.__dock) return; el.__dock = true;
          addEventListener('resize', () => this.forceUpdate());
          let size = '';
          el.addEventListener('pointerdown', (e) => { size = e.target.closest('[data-sash]')?.dataset.sash ?? ''; if (size) e.target.setPointerCapture(e.pointerId); });
          el.addEventListener('pointermove', (e) => { if (!size) return; const r = el.getBoundingClientRect(); const x = size === 'w' ? (r.right - e.clientX) / r.width : (r.bottom - e.clientY) / r.height; this.setState({ [size]: Math.round(Math.max(18, Math.min(66, x * 100))) }); });
          el.addEventListener('pointerup', () => { size = ''; });
          el.addEventListener('dragstart', (e) => { const id = e.target.closest?.('[data-tab]')?.dataset.tab; if (id) { e.dataTransfer.setData('text/plain', id); setTimeout(() => this.setState({ drag: id, menu: '' })); } });
          el.addEventListener('dragover', (e) => { if (!this.state.drag) return; e.preventDefault(); const k = e.target.closest?.('[data-group]')?.dataset.group ?? ''; if (k !== this.state.over) this.setState({ over: k }); });
          el.addEventListener('drop', (e) => { e.preventDefault(); if (this.state.drag) this.move(this.state.drag, this.state.over); });
          el.addEventListener('dragend', () => this.setState({ drag: '', over: '' }));
        };
        return o;
      })(),`,
  },
  {
    name: 'Workspace-Saved-Layouts', title: 'Saved layouts', page: 'workspace',
    note: { shows: 'The layouts a person has saved, what each one holds, and what happens when one cannot be restored.', try: 'Use another layout. Switch to "Would not load" to see the fallback, and to "None saved" for a new account.', unbuilt: 'Everything here. The app only remembers the order of the tab strip and which tabs are pinned.' },
    state: `{ st: 'ready', use: 'Default', name: '' }`,
    body: app({ nav: 'Settings', tab: 'Settings' }, `${head('Layouts', 'Where your tabs and groups sit. Saved for your account on this host.', iff('not_busy', btn('Save the layout on screen', { kind: 'filled', icon: 'bookmark_add' })))}
${L.chips}
${iff('is_bad', note('error', '<strong>Review could not be restored.</strong> It names a page this version no longer has. The default layout is on screen and your saved copy is untouched.', 'bad', btn('Try again', { kind: 'text' }) + btn('Delete Review', { kind: 'text' })), false)}
${iff('is_busy', note('progress_activity', 'Restoring Review: 4 of 6 tabs are open.', 'plain', btn('Stop and keep Default', { kind: 'text' })), false)}
${split(panel('Your layouts', iff('some', list([['Default', 'Source and patch, changes on the right, jobs below', 'Built in'], ['Review', 'Patch beside its discussion', 'Saved 12 December, 14:10'], ['Writing', 'One page with issues floating over it', 'Saved 3 December, 09:42']].map(([n, d, w]) => li(`${map(n)}${grow(`<strong style="font-weight:600">${n}</strong> ${iff(`on${n}`, badge('In use', 'open'), n === 'Default')}<br>${mut(d)}<br>${mut(w, 'font-size:12.5px')}`, 170)}${iff(`off${n}`, btn('Use', { on: `use${n}` }), n !== 'Default')}${n === 'Default' ? '' : iconBtn('edit', `Rename ${n}`) + iconBtn('save', `Save what is on screen as ${n}`) + iconBtn('delete', `Delete ${n}, asks first`)}`, { style: 'padding:12px 16px' })))) + iff('is_empty', `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:16px;padding:16px">${map('Default')}${grow(p('You are using the default layout.', 'font-weight:600') + help('Move some tabs, then save what you have under a name. You can go back to the default at any time.'), 240)}</div>`, false), { flush: true }),
panel('At start', `<div>${[['Restore where I left off', 'restore', 1], ['Always start with Default', 'home', 0]].map(([l, k]) => `<button type="button" role="radio" aria-checked="{{ start_${k} }}" onClick="{{ pick_${k} }}" class="opt" style="width:100%;min-height:44px;margin-bottom:8px;padding:8px 12px;border:${LINE};border-radius:14px;background:${v('surface')};color:inherit;font:inherit;font-size:14px;text-align:left;display:flex;align-items:center;gap:10px"><span class="rd" style="margin:0" aria-hidden="true"></span>${l}</button>`).join('')}</div>${row(btn('Reset to Default', { kind: 'outlined', on: 'useDefault' }))}`)
+ panel('Keys', facts([['Next group', `${kbd('F6')}`], ['Next tab', kbd('Ctrl+Tab')], ['Move a tab', `${kbd('Alt+Shift')} and an arrow`], ['Resize a group', 'Arrow keys on its bar'], ['Fill the page', kbd('Alt+Shift+Enter')]])))}`),
    vals: `${L.vals}
      some: s.st !== 'empty', start_restore: s.start !== 'home', start_home: s.start === 'home', pick_restore: set({ start: 'restore' }), pick_home: set({ start: 'home' }),
      ...Object.fromEntries(['Default', 'Review', 'Writing'].flatMap((n) => [['on' + n, s.use === n], ['off' + n, s.use !== n], ['use' + n, set({ use: n })]])),`,
  },
  {
    name: 'Workspace-Phone', title: 'Workspace on a phone', page: 'workspace', phone: true, w: 360, h: 780,
    note: { shows: 'The same workspace at 360px: one group, with every tab one press away.', try: 'Open the tab button to see all tabs by where they sit on a wide window, then pick one.', unbuilt: 'Today the tab strip scrolls sideways on a phone and there is no list of tabs.' },
    state: `{ open: true, tab: 'source' }`,
    body: `<header style="min-height:56px;display:flex;align-items:center;gap:4px;padding:0 4px 0 16px;background:${v('surface-container')}"><h1 style="margin:0;flex:1;font-size:18px;font-weight:600">demo-garden</h1>${iconBtn('search', 'Search', { size: 48 })}${iconBtn('more_vert', 'More actions', { size: 48 })}</header>
<button type="button" aria-expanded="{{ open }}" onClick="{{ flipOpen }}" style="min-height:52px;padding:0 16px;border:0;border-bottom:${LINE};background:${v('surface')};color:inherit;font:inherit;font-size:15px;font-weight:600;display:flex;align-items:center;gap:10px;text-align:left"><span style="flex:1">{{ tabName }}</span>${mut('{{ tabAt }} of 6')}${ic('unfold_more', 20)}</button>
<main style="flex:1;min-height:0;overflow:auto">${ids.map((k) => iff(`p_${k}`, PANELS[k][2].replace(/min-height:38px/g, 'min-height:48px').replace(/min-height:42px/g, 'min-height:48px'), k === 'source')).join('')}</main>
${iff('open', `<div style="position:absolute;inset:0;background:color-mix(in srgb,var(--lit-ink) 34%,transparent);display:flex;align-items:flex-end;z-index:4"><div role="dialog" aria-modal="true" aria-label="Tabs" style="width:100%;border-radius:20px 20px 0 0;background:${v('surface-container-high')};padding:8px 8px 16px;animation:sheet .3s cubic-bezier(.2,0,0,1) both"><div style="display:flex;align-items:center;padding:0 4px 0 12px"><h2 style="margin:0;flex:1;font-size:18px;font-weight:600">Tabs</h2>${iconBtn('close', 'Close the list of tabs', { size: 48, on: 'flipOpen' })}</div>${[['Main area', ['source', 'patch']], ['Right group', ['changes', 'issues']], ['Bottom group', ['jobs', 'peers']]].map(([g, xs]) => `<h3 style="margin:6px 12px 2px;font-size:12.5px;font-weight:600;color:${v('on-surface-variant')}">${g}</h3>${xs.map((k) => `<button type="button" aria-pressed="{{ p_${k} }}" onClick="{{ go_${k} }}" style="width:100%;min-height:48px;padding:0 12px;border:0;border-radius:14px;background:transparent;color:inherit;font:inherit;font-size:15px;text-align:left;display:flex;align-items:center;gap:12px">${ic(PANELS[k][1], 20)}${PANELS[k][0]}</button>`).join('')}`).join('')}<div style="padding:10px 8px 0">${btn('Open another tab', { big: true, full: true, icon: 'add' })}</div></div></div>`)}`,
    vals: `open: s.open, flipOpen: flip('open'), tabName: ${JSON.stringify(Object.fromEntries(ids.map((k) => [k, PANELS[k][0]])))}[s.tab], tabAt: ${JSON.stringify(['source', 'patch', 'changes', 'issues', 'jobs', 'peers'])}.indexOf(s.tab) + 1,
      ...Object.fromEntries(${JSON.stringify(ids)}.flatMap((k) => [['p_' + k, s.tab === k], ['go_' + k, set({ tab: k, open: false })]])),`,
  },
];
