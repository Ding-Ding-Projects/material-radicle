// Accounts on other Git hosts, and publishing a repository there.
import { app, avatar, badge, bar, btn, chip, code, dialog, facts, field, grow, head, help, ic, iconBtn, iff, li, list, mut, note, p, panel, radio, row, select, split, toggle, v } from '../lib.mjs';
import { states } from '../states.mjs';

export const pages = [['publishing', 'Publishing elsewhere']];

const A = states([['ok', 'Three accounts'], ['busy', 'Signing in'], ['old', 'Sign-in ran out'], ['none', 'No accounts']]);
const ACC = [['demo-alice', 'github.com', 'demo-alice, demo-garden-club'], ['demo-work', 'github.com', 'demo-work, demo-lantern-co'], ['alice', 'codeberg.org', 'alice']];
const B = states([['ready', 'Ready'], ['busy', 'Publishing'], ['done', 'Published'], ['bad', 'Refused']]);
const OWN = [['demo-alice', 'demo-alice, github.com', 1], ['club', 'demo-garden-club, github.com', 1], ['alice', 'alice, codeberg.org', 1], ['self', 'team, git.demo.test', 0]];

export default [
  {
    name: 'Forge-Accounts', title: 'Accounts on other Git hosts', page: 'publishing',
    css: `.acc[aria-selected="true"]{background:var(--md-sys-color-secondary-container)!important}`,
    note: { shows: 'Every account used to publish outside Radicle, in one searchable list. One is active, and each can be refreshed or signed out alone.', try: 'Search, choose an account, make it active. Look at "Signing in" and "Sign-in ran out".', unbuilt: 'All of it. Today a remote is added by address and Git asks for the rest. On a Docker host there is no system password store, so accounts can only be added in the desktop app.' },
    state: `{ st: 'ok', q: '', sel: 0, act: 0, re: false }`,
    body: app({ nav: 'Settings', over: iff('is_busy', dialog('Sign in to github.com', `${p('Open the page, type this code, and say yes there. Your password is never typed here.')}<div style="display:flex;align-items:center;gap:8px"><output aria-label="Code" style="flex:1;padding:10px 14px;border-radius:14px;background:${v('surface')};font-family:'Google Sans Code',monospace;font-size:24px;letter-spacing:.12em;text-align:center">DEMO-1234</output>${iconBtn('content_copy', 'Copy the code', { size: 44 })}</div><div role="status" style="display:flex;align-items:center;gap:10px;font-size:13.5px">${ic('progress_activity', 18, 0, 'animation:spin 1.4s linear infinite')}Waiting for github.com. The code works for 14 more minutes.</div>`, btn('Cancel', { kind: 'text', on: 'to_ok' }) + btn('Open github.com', { icon: 'open_in_new', on: 'to_ok' })), false) }, `${head('Git accounts', 'For publishing a copy outside Radicle. Your Radicle identity is separate.', btn('Add an account', { kind: 'filled', icon: 'person_add', on: 'to_busy' }))}
${A.chips}
${iff('is_old', note('warning', '<strong>demo-work has to sign in again.</strong> github.com no longer accepts what was saved. The other accounts still work.', 'warn', btn('Sign in again', { kind: 'text', on: 'to_busy' })), false)}
${iff('is_none', panel('No accounts yet', `${p('Add one to put a copy of a repository on GitHub, Codeberg or your own server.')}${help('You can also publish without an account by adding a remote address on the Git page.')}${row(btn('Add a remote address', { kind: 'text', href: 'Git.dc.html' }))}`), false)}
${iff('not_none', split(panel('Signed in', `<div style="padding:10px 16px 12px;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end">${field('Search accounts, hosts and owners', '', { bind: 'q', on: 'setQ', w: 260 })}${chip('Regex', 're', 'flipRe', { icon: 'regular_expression' })}${btn('Regex builder', { kind: 'text', href: 'Regex-Builder.dc.html' })}</div><div role="listbox" aria-label="Accounts">${ACC.map(([n, h, o], i) => iff(`show${i}`, `<div role="option" tabindex="0" aria-selected="{{ sel${i} }}" onClick="{{ pick${i} }}" onKeyDown="{{ key${i} }}" class="acc" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;min-height:60px;padding:6px 16px;border-top:1px solid ${v('outline-variant')};cursor:pointer">${avatar(n, 34)}<span style="flex:1 1 170px;min-width:0"><strong style="font-weight:600">${n}</strong> ${mut(h)}<br>${mut(`Can publish as ${o}`)}</span>${iff(`act${i}`, badge('Active', 'open', 'check'), i === 0)}${i === 1 ? iff('is_old', badge('Sign in again', 'warn', 'warning'), false) : ''}</div>`)).join('')}</div>${iff('noHit', `<div style="padding:12px 16px;border-top:1px solid ${v('outline-variant')}">${p('No account matches. Your text stays as it is.')}</div>`, false)}`, { flush: true, count: 3 }),
panel('{{ selName }}', `${facts([['Host', '{{ selHost }}'], ['Signed in', '{{ selWhen }}'], ['May', 'Make repositories and push'], ['Kept in', 'System password store']])}${row(btn('Make active', { on: 'makeAct', offIf: 'isAct' }) + btn('Refresh', { kind: 'text', icon: 'refresh' }) + btn('Sign out', { kind: 'text', icon: 'logout' }))}${help('Signing out removes it from this computer. Published copies stay.')}`)
+ panel('Kept safe', help('What proves who you are stays in the system password store, one entry for each account. It is never in a settings file, an export or a log.'))))}`),
    vals: `${A.vals}
      q: s.q, setQ: (e) => this.setState({ q: e.target.value }), re: s.re, flipRe: flip('re'),
      ...(() => {
        const L = ${JSON.stringify(ACC)}; let ok = (t) => t.toLowerCase().includes(s.q.toLowerCase());
        if (s.re && s.q.length < 200) { try { const r = new RegExp(s.q, 'i'); ok = (t) => r.test(t); } catch { ok = () => false; } }
        const o = { noHit: !L.some((a) => ok(a.join(' '))), selName: L[s.sel][0], selHost: L[s.sel][1], selWhen: ['2 December, 10:12', '14 November, 16:40', '9 December, 08:55'][s.sel], isAct: s.sel === s.act, makeAct: set({ act: s.sel }) };
        L.forEach((a, i) => { o['show' + i] = ok(a.join(' ')); o['sel' + i] = s.sel === i; o['act' + i] = s.act === i; o['pick' + i] = set({ sel: i }); o['key' + i] = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.setState({ sel: i }); } }; });
        return o;
      })(),`,
  },
  {
    name: 'Forge-Publish', title: 'Publish a copy', page: 'publishing',
    note: { shows: 'Putting a repository on another Git host: which owner, how, and what came of it. The page always says which way was used.', try: 'Choose the last owner to see a server that cannot fork. Then look at Publishing, Published and Refused.', unbuilt: 'Choosing an owner, forking there, and the result page. Adding a remote and pushing to it already work on the Git page.' },
    state: `{ st: 'ready', own: 'demo-alice', way: 'copy', priv: false, name: 'demo-garden' }`,
    body: app({ nav: 'Git', tab: 'demo-garden', tabs: ['demo-garden'] }, `${head('Publish a copy', 'demo-garden, main and 3 tags. The Radicle repository stays the original.', `${btn('Cancel', { kind: 'text', href: 'Git.dc.html' })}${btn('{{ go }}', { kind: 'filled', icon: 'publish', on: 'to_busy', offIf: 'notReady' })}`)}
${B.chips}
${iff('is_bad', note('error', '<strong>{{ host }} refused the push.</strong> A repository named {{ name }} already exists there and has other work in it. Nothing there was changed.', 'bad', btn('Use another name', { kind: 'text', on: 'rename' }) + btn('Compare', { kind: 'text' })), false)}
${iff('is_done', panel('Published', `${facts([['Where', `<a href="#" class="hit" style="color:inherit">{{ address }}</a>`], ['Way used', '<strong style="font-weight:600">{{ wayName }}</strong>'], ['Sent', 'main and 3 tags, 412 commits'], ['Remote added', code('{{ remote }}')]])}${row(btn('Copy the address', { icon: 'content_copy' }) + btn('Push there after each commit', { kind: 'text' }))}`), false)}
${iff('is_busy', panel('Publishing', `${bar(0, 'primary', 'pct')}${list([li(`${ic('check', 20, 0, 'color:var(--add)')}<span style="flex:1">{{ firstStep }}</span>${mut('1.2 s')}`, { h: 42 }), li(`${ic('progress_activity', 20, 0, `color:${v('primary')};animation:spin 1.4s linear infinite`)}<span style="flex:1">Sending main</span>${mut('268 of 412 commits')}`, { h: 42 }), li(`${ic('radio_button_unchecked', 20, 0, `color:${v('on-surface-variant')}`)}<span style="flex:1">Sending 3 tags</span>`, { h: 42 })])}${row(btn('Stop', { kind: 'text', on: 'to_ready' }) + mut('What was sent stays there'))}`), false)}
${iff('editing', split(panel('Owner', `<div role="radiogroup" aria-label="Owner" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(330px,100%),1fr));gap:8px">${OWN.map(([k, l]) => { const [n, h] = l.split(', '); return radio(n, h, `o_${k}`, `po_${k}`); }).join('')}</div>${row(btn('Manage accounts', { kind: 'text', href: 'Forge-Accounts.dc.html' }))}`)
+ panel('How', `<div role="radiogroup" aria-label="How" style="display:grid;gap:8px">${radio('Copy and push', 'Makes a new repository there and sends everything. Works on every host.', 'w_copy', 'pw_copy')}${iff('canFork', radio('Fork the one already there', 'Keeps the link to demo-garden-club/demo-garden, then sends what is new.', 'w_fork', 'pw_fork'))}</div>${iff('cantFork', note('info', 'git.demo.test cannot fork, so only copy and push is offered.', 'plain'), false)}`),
panel('There', `${field('Name', '', { bind: 'name', on: 'setName', mono: true })}${toggle('Private', 'priv', { on: 'flipPriv', help: '{{ privT }}' })}`) + panel('What goes', facts([['Branch', code('main')], ['Tags', '3'], ['Commits', '412'], ['Issues, patches', 'Stay on Radicle']]))))}`),
    vals: `${B.vals}
      name: s.name, setName: (e) => this.setState({ name: e.target.value }), rename: set({ st: 'ready', name: s.name + '-mirror' }), priv: s.priv, flipPriv: flip('priv'), privT: s.priv ? 'Only you and people you add' : 'Anyone can read it', pct: '65%',
      ...(() => {
        const O = { 'demo-alice': ['github.com', 'demo-alice'], club: ['github.com', 'demo-garden-club'], alice: ['codeberg.org', 'alice'], self: ['git.demo.test', 'team'] };
        const canFork = s.own === 'demo-alice', way = canFork ? s.way : 'copy', [host, who] = O[s.own];
        const o = { editing: s.st === 'ready' || s.st === 'bad', host, canFork, cantFork: s.own === 'self', w_copy: way === 'copy', w_fork: way === 'fork', pw_copy: set({ way: 'copy' }), pw_fork: set({ way: 'fork' }), wayName: way === 'fork' ? 'Fork, then push' : 'Copy and push', go: way === 'fork' ? 'Fork and push' : 'Copy and push', firstStep: way === 'fork' ? 'Forked demo-garden-club/demo-garden' : 'Made ' + who + '/' + s.name, address: host + '/' + who + '/' + s.name, remote: host.split('.')[0] === 'git' ? 'team' : host.split('.')[0], notReady: s.st === 'busy' || s.st === 'done' || !s.name.trim() };
        for (const k in O) { o['o_' + k] = s.own === k; o['po_' + k] = set({ own: k, st: 'ready' }); }
        return o;
      })(),`,
  },
];
