// History, exports, bulk actions and where the data lives.
import { app, badge, bar, boardOnly, btn, check, chip, code, cols, dialog, dl, dot, facts, field, grow, head, help, ic, iconBtn, idc, iff, li, list, mut, note, p, panel, pre, radio, row, select, split, table, toggle, v } from '../lib.mjs';

/** `is_x` and `to_x` for each value one state key can take. */
export const pick = (key, names) => names.map((n) => `is_${n}: s.${key} === '${n}', to_${n}: set({ ${key}: '${n}' }),`).join(' ');
/** The dashed strip that switches what the board shows. */
export const states = (names) => boardOnly(names.map(([n, l]) => chip(l, `is_${n}`, `to_${n}`)).join(''));

const LOG = [
  ['Today, 2026-12-23', [
    [1, '14:12', 'setting', 'Turned on compact rows', 'Row height', 'comfortable', 'compact'],
    [2, '14:05', 'issue', 'Opened "Dark theme loses the focus ring"', 'Issue 4f2a91c', '', 'open'],
    [3, '13:30', 'follow', 'Followed demo-chen', 'People you follow', '6 people', '7 people'],
  ]],
  ['Yesterday, 2026-12-22', [
    [4, '19:48', 'setting', 'Changed the accent colour', 'Accent colour', '#5b5bd6', '#0b6e63'],
    [5, '18:20', 'export', 'Exported issues as CSV', 'demo-garden, 14 rows', '', 'issues.csv'],
    [6, '18:02', 'restore', 'Restored quiet hours', 'Schedules', 'none', '22:00 to 07:00'],
    [7, '17:59', 'delete', 'Deleted the quiet hours schedule', 'Schedules', '22:00 to 07:00', 'none'],
  ]],
];
const KINDS = [['setting', 'Settings', 2, 'tune'], ['issue', 'Issues', 1, 'adjust'], ['follow', 'People', 1, 'person_add'], ['delete', 'Deleted', 1, 'delete'], ['restore', 'Restored', 1, 'settings_backup_restore'], ['export', 'Exports', 1, 'download']];

const FORMATS = [
  ['json', 'JSON', 'Keeps everything. Can be imported again.', '', '[\n  {\n    "id": "4f2a91c",\n    "title": "Dark theme loses the focus ring",\n    "state": "open",\n    "labels": ["bug", "theme"],\n    "comments": [{ "by": "demo-chen", "body": "Only on tabs." }]\n  }\n]'],
  ['jsonl', 'JSON Lines', 'Keeps everything, one record per line.', '', '{"id":"4f2a91c","title":"Dark theme loses the focus ring","state":"open"}\n{"id":"b07e3d2","title":"Support very long README files","state":"open"}\n{"id":"19cc0a4","title":"Add a changelog","state":"open"}\n{"id":"e55d871","title":"Images in issues do not load","state":"open"}\n…'],
  ['yaml', 'YAML', 'Keeps everything. Easier to read.', '', '- id: 4f2a91c\n  title: Dark theme loses the focus ring\n  state: open\n  labels: [bug, theme]\n  comments:\n    - by: demo-chen\n      body: Only on tabs.'],
  ['csv', 'CSV', 'One row per issue, for a spreadsheet.', 'Leaves out 31 comments. Labels are joined with a semicolon.', 'id,title,state,labels\n4f2a91c,Dark theme loses the focus ring,open,bug;theme\nb07e3d2,Support very long README files,open,\n19cc0a4,Add a changelog,open,docs\ne55d871,Images in issues do not load,open,bug\n77a1f0e,Fork button does nothing offline,open,bug\nc3b96d5,Sort peers by last seen,open,\n0aa83f1,Rename the default branch,open,\n…'],
  ['md', 'Markdown', 'A table to paste into an issue or a README.', 'Leaves out 31 comments and every field after the eighth.', '| id | title | state |\n| --- | --- | --- |\n| 4f2a91c | Dark theme loses the focus ring | open |'],
  ['html', 'HTML', 'A page that opens in any browser.', 'Leaves out 31 comments.', '<!doctype html>\n<meta charset="utf-8">\n<title>demo-garden issues</title>\n<table>…</table>'],
  ['sql', 'SQL', 'Two tables: issues and comments.', 'Reactions become counts.', "CREATE TABLE issues (id TEXT PRIMARY KEY, title TEXT, state TEXT);\nINSERT INTO issues VALUES ('4f2a91c', 'Dark theme loses the focus ring', 'open');"],
];

const ISSUES = [['4f2a91c', 'Dark theme loses the focus ring on tabs', 'demo-chen', 'bug', 'yesterday'], ['b07e3d2', 'Support very long README files', 'demo-bo', '', '2 days ago'], ['19cc0a4', 'Add a changelog', 'demo-alice', 'docs', '3 days ago'], ['e55d871', 'Images in issues do not load', 'demo-bo', 'bug', '4 days ago'], ['77a1f0e', 'Fork button does nothing offline', 'demo-chen', 'bug', '6 days ago'], ['c3b96d5', 'Sort peers by last seen', 'demo-alice', '', '8 days ago']];

export default [
  {
    name: 'History', title: 'History', page: 'records',
    note: { shows: 'Everything you changed in the app, by day. Filter by date, by kind and by text together, see before and after, and put an old value back.', try: 'Press a kind, type "colour", or type a date such as 2026-12-40. Pick a row, then restore it: that adds a new line at the top. Tick a few rows for the bulk bar.', unbuilt: 'Today this is a plain list of up to 300 lines. Filters, before and after, restoring, labels and bulk actions are new.' },
    state: "{ q: '', re: false, kind: '', from: '', at: 4, sel: {}, restored: '' }",
    body: app({ nav: 'History' }, `${head('History', 'What you changed here, newest first. It stays on this device.', btn('Export what is shown', { icon: 'download', href: 'Export.dc.html' }) + btn('Clean up', { kind: 'text' }))}
${split(`${panel('', `${row(`${field('Search history', '', { bind: 'q', on: 'setQ', w: 220 })}${field('From', '', { bind: 'from', on: 'setFrom', w: 130, ph: '2026-12-01' })}${field('To', '2026-12-23', { w: 130 })}${chip('Regex', 're', 'flipRe', { icon: 'regular_expression', big: false })}`, { align: 'flex-end' })}
<div role="group" aria-label="Kind of change" style="display:flex;flex-wrap:wrap;gap:6px">${KINDS.map(([k, l, n, i]) => chip(`${l} <span style="font-weight:700">${n}</span>`, `k_${k}`, `t_${k}`, { icon: i })).join('')}</div>
${iff('badDate', note('event_busy', 'That is not a full date yet. Use year-month-day, for example 2026-12-01. The list still shows every date.', 'warn'), false)}`)}
${panel('Changes', `${iff('some', `<div style="padding:8px 16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:${v('secondary-container')};color:${v('on-secondary-container')}"><strong style="font-weight:600">{{ picked }} selected</strong><span style="flex:1"></span>${btn('Export', { kind: 'text', icon: 'download' })}${btn('Add a label', { kind: 'text', icon: 'label' })}${btn('Swap selection', { kind: 'text', on: 'invert' })}${btn('Clear', { kind: 'text', on: 'none' })}</div>`, false)}
<sc-for list="{{ days }}" as="d" hint-placeholder-count="2"><h3 style="margin:0;padding:8px 16px;font-size:13px;font-weight:600;border-top:1px solid ${v('outline-variant')};background:${v('surface-container')};color:${v('on-surface-variant')}">{{ d.name }}</h3><ul style="list-style:none;margin:0;padding:0"><sc-for list="{{ d.rows }}" as="e" hint-placeholder-count="3"><li class="row" data-on="{{ e.on }}" style="display:flex;align-items:center;gap:12px;min-height:48px;padding:0 8px 0 16px;border-top:1px solid ${v('outline-variant')}">${check('Select {{ e.title }}', 'e.sel', 'e.flip')}<button type="button" onClick="{{ e.pick }}" aria-current="{{ e.on }}" style="flex:1;min-width:0;min-height:46px;padding:0;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;text-align:left;display:flex;align-items:center;gap:12px"><span style="width:44px;flex:none;font-size:13px">{{ e.time }}</span><span class="ms" aria-hidden="true" style="font-size:20px;color:${v('primary')}">{{ e.icon }}</span><span style="flex:1;min-width:0">{{ e.title }}</span><span class="ms" aria-hidden="true" style="font-size:20px">chevron_right</span></button></li></sc-for></ul></sc-for>
${iff('empty', `<div style="padding:16px">${note('search_off', 'Nothing matches. {{ why }}', 'plain', btn('Clear the filters', { kind: 'text', on: 'reset' }))}</div>`, false)}`, { flush: true, count: '{{ shown }} of 7' })}`,
`${panel('{{ cur.title }}', `${facts([['When', '{{ cur.when }}'], ['What', '{{ cur.what }}'], ['Before', code('{{ cur.before }}')], ['After', code('{{ cur.after }}')]])}
${iff('canRestore', row(btn('Put the old value back', { kind: 'filled', icon: 'settings_backup_restore', on: 'restore' })))}
${iff('cannotRestore', help('This one cannot be put back from here. It was sent to the network, or it only made a file.'), false)}
${iff('done', note('check_circle', '{{ restored }} is back. That is a new line in the history, so you can undo it too.', 'ok'), false)}`)}
${panel('Kept on this device', `${facts([['Lines', '1,204 of 2,000'], ['Oldest', '2026-08-02'], ['Size', '310 KB']])}${help('When it is full, the oldest lines go first. Passwords and the wording file are never written here.')}`)}`)}`),
    vals: `q: s.q, re: s.re, from: s.from, setQ: (e) => this.setState({ q: e.target.value }), setFrom: (e) => this.setState({ from: e.target.value }), flipRe: flip('re'), reset: set({ q: '', kind: '', from: '' }),
      ...Object.fromEntries(${JSON.stringify(KINDS.map((k) => k[0]))}.flatMap((k) => [['k_' + k, s.kind === k], ['t_' + k, () => this.setState({ kind: s.kind === k ? '' : k })]])),
      ...(() => {
        const icons = ${JSON.stringify(Object.fromEntries(KINDS.map((k) => [k[0], k[3]])))};
        const all = ${JSON.stringify(LOG)};
        const badDate = !!s.from && (!/^\\d{4}-\\d{2}-\\d{2}$/.test(s.from) || isNaN(Date.parse(s.from)));
        let hit = (t) => t.toLowerCase().includes(s.q.toLowerCase());
        if (s.re && s.q) { try { const r = new RegExp(s.q, 'i'); hit = (t) => r.test(t); } catch { hit = () => false; } }
        const flat = all.flatMap(([d, r]) => r.map((x) => [d, ...x]));
        const days = all.map(([name, rows]) => ({ name, rows: rows.filter((r) => (!s.kind || r[2] === s.kind) && (!s.q || hit(r[3] + ' ' + r[4])) && (badDate || !s.from || name.split(', ')[1] >= s.from)).map((r) => ({ time: r[1], icon: icons[r[2]], title: r[3], on: s.at === r[0], sel: !!s.sel[r[0]], pick: set({ at: r[0], restored: '' }), flip: () => this.setState({ sel: { ...s.sel, [r[0]]: !s.sel[r[0]] } }) })) })).filter((d) => d.rows.length);
        const c = flat.find((r) => r[1] === s.at);
        const picked = Object.values(s.sel).filter(Boolean).length;
        const shown = days.reduce((n, d) => n + d.rows.length, 0);
        const can = ['setting', 'delete', 'restore', 'follow'].includes(c[3]);
        return { days, badDate, picked, some: picked > 0, shown, empty: !shown, none: set({ sel: {} }), invert: () => this.setState({ sel: Object.fromEntries(flat.map((r) => [r[1], !s.sel[r[1]]])) }),
          why: [s.q && 'Text: ' + s.q + '.', s.kind && 'Kind: ' + s.kind + '.', s.from && !badDate && 'From: ' + s.from + '.'].filter(Boolean).join(' '),
          cur: { title: c[4], when: c[0].split(', ')[1] + ' ' + c[2] + ' EST', what: c[5], before: c[6] || 'nothing', after: c[7] },
          canRestore: can && !s.restored, cannotRestore: !can, done: !!s.restored, restored: s.restored, restore: set({ restored: c[6] || 'The old value' }) };
      })(),`,
  },
  {
    name: 'Export', title: 'Export', page: 'records',
    note: { shows: 'One export dialog for every list. It says what a format leaves out before you press Export, and shows the first lines.', try: 'Choose CSV and read what it leaves out. Turn on Pack as ZIP. Use the strip on the board to see it running and failing.', unbuilt: 'JSON, CSV, Markdown and HTML exist for repositories, commits, issues and patches. The other formats, the loss line, the preview, ZIP and the choice of rows are new. 7z and encrypted archives need a library the app does not have.' },
    state: "{ f: 'csv', zip: false, scope: 'shown', st: 'choose' }",
    css: '@media (max-width:700px){.ex-side{border-left:0!important;border-top:1px solid var(--md-sys-color-outline-variant)}}',
    body: app({ nav: 'Repositories', tab: 'demo-garden', over: `<div class="mr-over" style="position:absolute;inset:0;z-index:20;background:color-mix(in srgb,var(--lit-ink) 34%,transparent);display:flex;align-items:flex-start;justify-content:center;padding:64px 12px 12px"><div role="dialog" aria-modal="true" aria-labelledby="ext" style="width:min(940px,100%);border-radius:30px;background:${v('surface')};box-shadow:0 20px 56px rgba(0,0,0,.32);animation:pop .22s cubic-bezier(.2,0,0,1) both;overflow:hidden">
<div style="padding:14px 12px 14px 24px;display:flex;align-items:center;gap:8px;border-bottom:1px solid ${v('outline-variant')}"><h2 id="ext" style="margin:0;flex:1;font-size:20px;font-weight:600">Export issues</h2>${iconBtn('close', 'Close export')}</div>
<div style="display:flex;flex-wrap:wrap"><div style="flex:1 1 380px;min-width:0;padding:16px 24px;display:flex;flex-direction:column;gap:14px">
<div role="group" aria-label="Rows" style="display:flex;flex-wrap:wrap;gap:6px">${chip('14 shown', 'is_shown', 'to_shown')}${chip('3 selected', 'is_picked', 'to_picked')}${chip('All 42', 'is_all', 'to_all')}</div>
<div role="radiogroup" aria-label="Format" style="border:1px solid ${v('outline-variant')};border-radius:14px;overflow:hidden">${FORMATS.map(([k, l, d], i) => `<button type="button" role="radio" aria-checked="{{ f_${k} }}" onClick="{{ g_${k} }}" class="opt" style="width:100%;min-height:44px;padding:4px 14px;border:0;${i ? `border-top:1px solid ${v('outline-variant')};` : ''}background:transparent;color:inherit;font:inherit;font-size:14px;text-align:left;display:flex;align-items:center;gap:12px"><span class="rd" aria-hidden="true"></span><strong style="width:84px;flex:none;font-weight:600">${l}</strong><span style="flex:1;font-size:13px">${d}</span></button>`).join('')}</div>
${toggle('Pack as ZIP', 'zip', { on: 'flipZip', help: 'Adds the format version and a list of what is inside.' })}</div>
<div class="ex-side" style="flex:1 1 380px;min-width:0;padding:16px 24px;display:flex;flex-direction:column;gap:12px;border-left:1px solid ${v('outline-variant')};background:${v('surface-container-low')}"><h3 style="margin:0;font-size:14px;font-weight:600">First lines of ${code('{{ file }}')}</h3>
<pre tabindex="0" aria-label="Preview" style="margin:0;padding:12px 14px;border-radius:12px;background:${v('surface-container-high')};font-family:'Roboto Mono',monospace;font-size:12.5px;line-height:1.6;overflow:auto;height:236px;white-space:pre">{{ sample }}</pre>
${iff('loses', note('content_cut', '{{ lost }}', 'warn'))}${iff('keeps', note('check_circle', 'Nothing is left out.', 'ok'), false)}
${mut('UTF-8, line feed endings, format version 1')}
${iff('is_run', `<div role="status" style="display:grid;gap:6px">${row(`<strong style="flex:1;font-weight:600">Reading comments</strong>${mut('9 of 14 issues')}`)}${bar(64)}</div>`, false)}
${iff('is_fail', note('error', 'The host stopped answering after 9 of 14 issues. No file was made.', 'bad', btn('Try again', { kind: 'text', on: 'to_run' })), false)}
${iff('is_done', note('download_done', 'Saved {{ file }}, 14 issues, 6 KB.', 'ok'), false)}</div></div>
<div style="padding:12px 24px;border-top:1px solid ${v('outline-variant')};display:flex;flex-wrap:wrap;gap:8px;align-items:center">${states([['choose', 'Choosing'], ['run', 'Running'], ['fail', 'Failed'], ['done', 'Saved']])}<span style="flex:1"></span>${btn('Copy instead', { kind: 'text', icon: 'content_copy' })}${btn('{{ go }}', { kind: 'filled', icon: 'download', on: 'to_run', offIf: 'is_run' })}</div></div></div>` }, `${head('Issues', 'demo-garden')}${panel('Open', list(ISSUES.map((i) => li(i[1]))), { flush: true })}<div style="height:300px"></div>`),
    vals: `zip: s.zip, flipZip: flip('zip'), ${pick('st', ['choose', 'run', 'fail', 'done'])} ${pick('scope', ['shown', 'picked', 'all'])}
      ...(() => {
        const all = ${JSON.stringify(FORMATS).replace(/</g, '\\u003c')};
        const c = all.find((x) => x[0] === s.f);
        const n = { shown: 14, picked: 3, all: 42 }[s.scope];
        return { ...Object.fromEntries(all.flatMap((x) => [['f_' + x[0], x[0] === s.f], ['g_' + x[0], set({ f: x[0], st: 'choose' })]])), sample: c[4], lost: c[3], loses: !!c[3], keeps: !c[3], file: 'demo-garden-issues.' + (s.zip ? 'zip' : c[0]), go: 'Export ' + n + ' issues' };
      })(),`,
  },
  {
    name: 'Bulk-Actions', title: 'Bulk actions', page: 'records',
    note: { shows: 'Selecting many rows, saying exactly how many will change and why some will not, and an honest result.', try: 'Tick the box at the top, then "Select all 42". Press Close issues, read what is skipped, and confirm. Then stop it and undo.', unbuilt: 'Only untracked files in Git can be selected in bulk today. Rows, the selection bar, the preview and the result are new for issues, patches, repositories, notifications and history.' },
    state: "{ sel: { 0: true, 3: true, 4: true }, every: false, st: 'pick', closed: 0, skipped: 0 }",
    body: app({ nav: 'Repositories', tab: 'demo-garden', over: iff('is_review', dialog('Close {{ will }} issues?', `${p('{{ n }} are selected. {{ will }} will be closed as solved. {{ skipText }}')}
${iff('skips', panel('', [['77a1f0e', 'Fork button does nothing offline', 'You are not a delegate and did not open it', 'r4'], ['c3b96d5', 'Sort peers by last seen', 'demo-bo closed it a minute ago', 'r5']].map(([i, t, w, on]) => iff(on, list([li(`${ic('block', 20)}${grow(`<strong style="font-weight:600">${t}</strong><br>${mut(w)}`, 180)}${idc(i)}`)]))).join(''), { flush: true }))}${help('Closed issues can be opened again, one by one or all together.')}`, btn('Back', { kind: 'text', on: 'to_pick' }) + btn('Close {{ will }} issues', { kind: 'filled', on: 'to_run' }), { w: 560 }), false) }, `${head('Issues', 'demo-garden, 42 match "is open"', btn('New issue', { icon: 'add' }))}
${iff('is_run', panel('Closing issues', `${row(`<span role="status" style="flex:1">1 of {{ will }} closed. Working on ${code('e55d871')}.</span>${btn('Stop after this one', { kind: 'outlined', on: 'finish' })}`)}${bar(48)}`), false)}
${iff('is_done', panel('Result', `${row(`${badge('{{ closed }} closed', 'ok', 'check')}${badge('1 failed', 'bad', 'error')}${badge('{{ skipped }} skipped', 'plain', 'block')}<span style="flex:1"></span>${btn('Undo, open them again', { kind: 'text', icon: 'undo', on: 'reset' })}`)}${note('error', 'Images in issues do not load: the host did not answer in time. It is still open.', 'bad', btn('Try this one again', { kind: 'text' }))}`), false)}
${panel('', `<div style="padding:4px 8px 4px 16px;min-height:52px;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;background:${v('surface-container')}">${check('Select every row on this page', 'full', 'flipAll')}<strong role="status" style="font-weight:600;margin:0 8px">{{ n }} selected</strong><span style="flex:1"></span>${btn('Close issues', { kind: 'filled', on: 'to_review', offIf: 'locked' })}${btn('Label', { kind: 'text', icon: 'label', offIf: 'zero' })}${btn('Assign', { kind: 'text', icon: 'person_add', offIf: 'zero' })}${btn('Export', { kind: 'text', icon: 'download', href: 'Export.dc.html' })}${btn('Swap', { kind: 'text', icon: 'swap_vert', on: 'swap', aria: 'Swap selection' })}</div>
${iff('offer', `<div style="padding:4px 16px;min-height:44px;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;background:${v('secondary-container')};color:${v('on-secondary-container')};font-size:14px"><span>{{ scope }}</span>${btn('{{ scopeGo }}', { kind: 'text', on: 'flipEvery', style: 'text-decoration:underline;' })}</div>`, false)}
${list(ISSUES.map(([i, t, w, l, d], k) => li(`${check(`Select ${t}`, `r${k}`, `f${k}`)}<span style="flex:1 1 260px;min-width:0;font-weight:600">${t}</span><span style="width:52px">${l ? badge(l) : ''}</span><span style="width:84px">${mut(w)}</span><span style="width:84px;text-align:right">${mut(d)}</span>`, { on: `r${k}` })))}
<div style="padding:8px 16px;border-top:1px solid ${v('outline-variant')};display:flex;flex-wrap:wrap;gap:8px;align-items:center">${mut('1 to 6 of 42')}<span style="flex:1"></span>${mut('Shift and click picks a range. Space picks the focused row, Ctrl+A the page.')}</div>`, { flush: true })}`),
    vals: `${pick('st', ['pick', 'review', 'run', 'done'])} reset: set({ st: 'pick', sel: {}, every: false }),
      ...(() => {
        const n = [0, 1, 2, 3, 4, 5].filter((i) => s.sel[i]).length;
        const total = s.every ? 42 : n, skip = [4, 5].filter((i) => s.sel[i]).length, will = total - skip;
        const o = { n: total, zero: !total, full: n === 6, will, skips: skip > 0, skipText: skip ? skip + (skip === 1 ? ' is skipped:' : ' are skipped:') : '', locked: !will || s.st === 'run', closed: s.closed, skipped: s.skipped, finish: set({ st: 'done', sel: { 3: true }, every: false, closed: Math.max(0, will - 1), skipped: skip }), offer: n === 6, scope: s.every ? 'All 42 matching issues are selected, on every page.' : 'Only the 6 on this page are selected.', scopeGo: s.every ? 'Select this page only' : 'Select all 42 that match', flipEvery: flip('every'),
          flipAll: () => this.setState({ every: false, sel: n === 6 ? {} : { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true } }),
          swap: () => this.setState({ every: false, sel: Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [i, !s.sel[i]])) }) };
        for (let i = 0; i < 6; i++) { o['r' + i] = !!s.sel[i]; o['f' + i] = () => this.setState({ every: false, sel: { ...s.sel, [i]: !s.sel[i] } }); }
        return o;
      })(),`,
  },
  {
    name: 'Data-Folder', title: 'Folders', page: 'records',
    note: { shows: 'Where the app keeps its data and your saved files, and moving them without losing anything.', try: 'Press Browse on the first row, choose what happens to the old data, then move. The strip shows a refused folder, a move that failed half way and the Docker host, where the place is fixed.', unbuilt: 'All of it. The desktop app uses the system default folder and has no setting for it. Keeping the folder in Git and the optional copy to a private repository are new too.' },
    state: "{ st: 'pick', how: 'move', git: true, remote: false }",
    body: app({ nav: 'Settings', tab: 'Settings' }, `${head('Folders', 'Settings, Data and history. Changes to these need a restart.')}
${states([['now', 'As it is'], ['pick', 'New folder chosen'], ['refused', 'Folder refused'], ['moving', 'Moving'], ['failed', 'Move failed'], ['moved', 'Moved'], ['fixed', 'On a Docker host']])}
${iff('is_fixed', panel('Where this host keeps its data', `${facts([['App data', code('/data')], ['Repositories', code('/data/radicle/storage')], ['Free', '4.7 GB of 8 GB']])}${note('info', 'This is a Docker volume, so it cannot be moved from here. Choose the volume when you start the host.', 'plain', btn('How to choose it', { kind: 'text', href: 'Start-Docker.dc.html' }))}`), false)}
${iff('local', split(`${panel('App data', `${row(`${grow(`${code('{{ where }}')}<br>${mut('Settings, history, saved hosts. 48 MB.')}`, 280)}${btn('Browse', { icon: 'folder_open', on: 'to_pick' })}${btn('Use the default', { kind: 'text', on: 'to_now' })}`)}
${iff('is_refused', note('error', 'That folder is inside the installed app, so an update would erase it. Nothing was changed. Choose another one.', 'bad'), false)}
${iff('is_pick', `<div style="border-top:1px solid ${v('outline-variant')};padding-top:14px;display:grid;gap:12px"><h3 style="margin:0;font-size:14px;font-weight:600">Change to ${code('D:\\Radicle\\app-data')}</h3>
<ul style="list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:4px 20px;font-size:13px">${['Can be written to', '210 GB free, needs 48 MB', 'Not a system folder'].map((t) => `<li style="display:flex;align-items:center;gap:6px">${ic('check', 18, 0, 'color:var(--add)')}${t}</li>`).join('')}</ul>
<div role="radiogroup" aria-label="What to do with the data that is there now" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:8px">${radio('Move it', 'The old folder stays until the copy is checked.', 'is_move', 'to_move')}${radio('Copy it', 'Both folders stay. The app uses the new one.', 'is_copy', 'to_copy')}${radio('Start fresh', 'An empty app. The old folder is not touched.', 'is_fresh', 'to_fresh')}</div>${row(btn('{{ go }}', { kind: 'filled', on: 'to_moving' }) + btn('Cancel', { kind: 'text', on: 'to_now' }))}</div>`)}
${iff('is_moving', `<div role="status" style="display:grid;gap:8px">${row(`<strong style="flex:1;font-weight:600">Copying to the new folder</strong>${mut('31 of 48 MB, 212 of 340 files')}`)}${bar(65)}${row(`${help('The old folder is still the one in use.')}<span style="flex:1"></span>${btn('Stop', { kind: 'outlined', on: 'to_now' })}`)}</div>`, false)}
${iff('is_failed', note('error', 'The drive was unplugged after 212 of 340 files. You are still using the old folder and it is complete. The part that was copied can be removed.', 'bad', btn('Try again', { kind: 'text', on: 'to_moving' }) + btn('Remove the part copy', { kind: 'text' })), false)}
${iff('is_moved', note('check_circle', 'All 340 files are there and the history is complete, 1,204 entries. Restart to use the new folder.', 'ok', btn('Restart now', { kind: 'filled' }) + btn('Later', { kind: 'text' })) + help('The old folder stays until you delete it here after the restart.'), false)}`)}
${panel('Saved files', `${row(`${grow(`${code('%USERPROFILE%\\Downloads')}<br>${mut('Exports and downloads. This is the default.')}`, 280)}${btn('Browse', { icon: 'folder_open' })}`)}`)}`,
`${panel('History of the folder', `${toggle('Keep changes in Git', 'git', { on: 'flipGit', help: 'Every saved change can be undone. Caches, logs and lock files are left out.' })}${facts([['Last saved', '14:12:08'], ['Entries', '1,204'], ['Size', '3 MB']])}`)}
${panel('Copy somewhere else', `${toggle('Send a copy to a repository', 'remote', { on: 'flipRemote', help: 'Private is chosen for you. Sign-in files stay here.' })}
${iff('remote', `${facts([['Repository', 'demo-alice/app-data'], ['Seen by', badge('Private', 'ok', 'lock')], ['Last sent', '13:58, checked']])}${note('key', '2 sign-in files are kept back. To copy those too, use a Git server on your own network.')}`, false)}`)}`))}`),
    vals: `${pick('st', ['now', 'pick', 'refused', 'moving', 'failed', 'moved', 'fixed'])} ${pick('how', ['move', 'copy', 'fresh'])} local: s.st !== 'fixed', git: s.git, flipGit: flip('git'), remote: s.remote, flipRemote: flip('remote'),
      where: s.st === 'moved' ? 'D:\\\\Radicle\\\\app-data, after the restart' : '%APPDATA%\\\\Material Radicle', go: { move: 'Move 48 MB', copy: 'Copy 48 MB', fresh: 'Start with an empty folder' }[s.how],`,
  },
  {
    name: 'Problem-Log', title: 'Private problem log', page: 'records',
    note: { shows: 'An optional, private record of what goes wrong, sent at most once an hour to a repository only you can read. You see the exact text first.', try: 'Walk through Off, Sign in and On. Then Paused: the repository became public, so sending stopped by itself.', unbuilt: 'All of it. Problems are only kept in memory today and are gone after a restart.' },
    state: "{ st: 'on' }",
    body: app({ nav: 'Settings', tab: 'Settings' }, `${head('Private problem log', 'Settings, Data and history. Off until you turn it on.')}
${states([['off', 'Off'], ['code', 'Signing in'], ['on', 'On'], ['offline', 'Waiting for a network'], ['paused', 'Paused']])}
${split(`${iff('is_off', panel('Set it up', `${p('When something fails, the app can write it to a private GitHub repository, so you can look it up later or show it to someone.')}${list([['1', 'Sign in with the GitHub command line tool', 'Installed, version 2.62'], ['2', 'Create a private repository, or choose one you own', ''], ['3', 'Turn on sending', 'Asked separately']].map(([n, t, d]) => li(`<strong style="width:16px">${n}</strong>${grow(t)}${mut(d)}`)))}${row(btn('Sign in', { kind: 'filled', on: 'to_code' }))}`), false)}
${iff('is_code', panel('Sign in to GitHub', `${p('Open the page, type this code and allow access. The app never sees your password.')}${row(`<code style="font-family:'Roboto Mono',monospace;font-size:28px;font-weight:600;letter-spacing:.08em;padding:8px 16px;border-radius:14px;background:${v('surface-container-highest')}">DEMO-1234</code>${btn('Copy', { icon: 'content_copy' })}`)}${row(btn('Open the sign-in page', { kind: 'filled', icon: 'open_in_new', on: 'to_on' }) + btn('Cancel', { kind: 'text', on: 'to_off' }))}${row(`${dot('ok', true)}${mut('Waiting for you. The code works for 14 more minutes.')}`)}`), false)}
${iff('live', `${iff('is_paused', note('lock_open', 'Sending stopped: demo-alice/problem-log is public now. Make it private again, then press Check.', 'bad', btn('Check', { kind: 'filled', on: 'to_on' })), false)}${iff('is_offline', note('cloud_off', 'No network since 13:20. 5 problems wait here and go in one batch.', 'warn'), false)}
${panel('Next batch', `${table(['Problem', 'Times', 'First', 'Last', 'Version'], [['push/rejected', '3', '13:41', '14:12', '0.1.0 build 41'], ['fetch/timeout', '1', '13:40', '13:40', '0.1.0 build 41'], ['image/not-found', '1', '12:58', '12:58', '0.1.0 build 41']].map((r) => [code(r[0]), ...r.slice(1)]), 520)}<div style="padding:12px 16px;border-top:1px solid ${v('outline-variant')}">${help('This is all that is sent. No names, addresses, paths, messages or output.')}</div>`, { flush: true, count: '5 problems in 3 groups', actions: btn('Clear', { kind: 'text' }) })}
${panel('Sent', list([['14:00', '2 problems', 'a91c04e', 'Read back and the same'], ['Yesterday 21:00', '1 problem', '5be2d77', 'Read back and the same']].map(([w, n, c, r]) => li(`${ic('check', 18, 0, 'color:var(--add)')}<span style="width:120px">${w}</span>${grow(n, 120)}${mut(r)}${idc(c)}`, { h: 44 }))), { flush: true })}`)}`,
`${panel('Sending', `${toggle('Send by itself', 'sending', { on: 'flipSend', help: 'At most once an hour, one commit each time.' })}${facts([['Account', '{{ who }}'], ['Repository', '{{ repo }}'], ['Seen by', '{{ seen }}'], ['Next try', '{{ next }}']])}${iff('live', row(btn('Send now', { icon: 'send', offIf: 'blocked' })))}`)}
${panel('Checked before each send', `<ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.7"><li>Same account as when you set it up</li><li>Same repository, still private</li><li>You can still write to it</li></ul>${help('If any of these changes, sending stops and nothing goes out.')}`)}`)}`),
    vals: `${pick('st', ['off', 'code', 'on', 'offline', 'paused'])} live: !['off', 'code'].includes(s.st), sending: s.st === 'on' || s.st === 'offline', flipSend: set({ st: s.st === 'on' ? 'off' : 'on' }), blocked: s.st !== 'on',
      who: s.st === 'off' || s.st === 'code' ? 'Not signed in' : 'demo-alice', repo: s.st === 'off' || s.st === 'code' ? 'None' : 'demo-alice/problem-log', seen: { on: 'Private', offline: 'Private when last checked', paused: 'Public' }[s.st] || 'Nobody', next: { on: '15:00', offline: 'When the network is back', paused: 'Stopped' }[s.st] || 'Never',`,
  },
];
