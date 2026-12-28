import { app, badge, bar, btn, check, chip, code, col, cols, dl, dot, facts, field, fileHead, gitHead, head, help, hunk, ic, iconBtn, idc, iff, label, li, list, more, mut, note, p, panel, person, pre, row, select, split, table, toggle, v } from '../lib.mjs';

const main = btn('Push to Radicle', { kind: 'filled', icon: 'upload' });
const quiet = btn('Fetch', { icon: 'sync' }) + btn('Pull', { icon: 'download' });
const gitApp = (body) => app({ nav: 'Git', tabs: ['demo-garden (Git)'], tab: 'demo-garden (Git)' }, body);

// The graph: lane, id, message, refs, author, time, parents by lane.
const G = [
  [0, 'e90d114', 'Merge patch p1a2b3c: Add the seeding policy screen', ['main'], 'demo-alice', '2 min', 'M20 26 V52 M20 26 C20 44 40 34 40 52'],
  [1, 'c77e0b1', 'Explain what each scope keeps', ['patch/p1a2b3c'], 'demo-bo', '3 h', 'M20 0 V52 M40 0 V52'],
  [1, '9f01aa2', 'Add seeding policy screen', [], 'demo-bo', '2 days', 'M20 0 V52 M40 0 V26 M40 26 C40 44 40 40 40 52'],
  [0, 'd3m0be1', 'Render patch revisions side by side', ['rad/main', 'v0.3.0'], 'demo-alice', '6 days', 'M20 0 V52 M40 0 C40 30 20 20 20 52 M60 26 C60 44 20 34 20 52'],
  [2, 'a40c9d7', 'Try a faster diff parser', ['parser'], 'demo-chen', '7 days', 'M20 0 V52 M60 26 C60 44 20 34 20 52'],
  [0, '7be2201', 'Read very long files in parts', [], 'demo-chen', '9 days', 'M20 0 V52'],
  [0, '1f6d0e3', 'Keep the focus ring in the dark theme', [], 'demo-bo', '12 days', 'M20 0 V52'],
  [0, '0a1b2c3', 'Initial commit', [], 'demo-alice', '3 weeks', 'M20 0 V26'],
];
G[2][6] = 'M20 0 V52 M40 0 V52';
G[3][6] = 'M20 0 V52 M40 0 C40 22 20 8 20 26';
const LANE = ['var(--md-sys-color-primary)', '#b3541e', '#0b7a75'];
const files = { e90d114: ['M src/site.rs', 'A src/policy.rs', 'M CHANGELOG.md'], c77e0b1: ['M src/site.rs', 'M CHANGELOG.md'], '9f01aa2': ['M src/site.rs', 'A src/policy.rs'], d3m0be1: ['M src/diff.rs', 'M assets/diff.css'], a40c9d7: ['M src/diff.rs'], '7be2201': ['M src/readme.rs'], '1f6d0e3': ['M assets/theme.css'], '0a1b2c3': ['A README.md', 'A src/main.rs'] };

const change = (xy, path, n, staged, on) => li(`${check(`Select ${path}`, on)}${badge(xy, xy === '??' ? 'plain' : xy === 'D' ? 'bad' : 'open')}<span style="flex:1 1 180px;min-width:0">${code(path)}</span>${mut(n)}${btn(staged ? 'Unstage' : 'Stage', { kind: 'text' })}`, { h: 44 });

const H = [
  { id: 'h1', head: '@@ -12,6 +12,8 @@ impl Site', lines: [[12, 12, ' ', '    pub fn title(&self) -> &str {'], [13, null, '-', '        &self.name'], [null, 13, '+', '        self.title.as_deref()'], [null, 14, '+', '            .unwrap_or(&self.name)'], [14, 15, ' ', '    }']] },
  { id: 'h2', head: '@@ -40,5 +42,6 @@ fn build', lines: [[40, 42, ' ', '    let pages = read(&dir)?;'], [null, 43, '+', '    dbg!(&pages);'], [41, 44, ' ', '    for page in pages {']] },
  { id: 'h3', head: '@@ -66,4 +69,4 @@ fn feed', lines: [[66, 69, ' ', '    let mut feed = Feed::new();'], [67, null, '-', '    feed.limit(10);'], [null, 70, '+', '    feed.limit(20);'], [68, 71, ' ', '    feed']] },
];

export default [
  {
    name: 'Git', title: 'Git changes', page: 'git',
    note: { shows: 'The working copy: what changed, what is staged, the commit message and where the branch stands against Radicle.', try: 'Write a subject over 50 letters to see the counter change. Turn on Amend.', unbuilt: 'Changes, staging whole files, commit, fetch, pull and push exist. The diff beside the list and the subject counter are new.' },
    state: "{ msg: 'Show a site title when one is set', amend: false }",
    body: gitApp(`${gitHead('Changes', quiet + main)}
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start"><div style="flex:1 1 400px;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:16px">
${panel('Staged', list([change('M', 'src/site.rs', '+2 -1', true, false), change('A', 'assets/title.svg', '1.2 KB', true, false)]), { flush: true, count: '2', actions: btn('Unstage all', { kind: 'text' }) })}
${panel('Not staged', list([change('M', 'src/build.rs', '+1', false, false), change('D', 'old/notes.txt', '-40', false, false), change('??', 'draft.md', 'New file', false, false)]), { flush: true, count: '3', actions: btn('Stage all', { kind: 'text' }) + btn('Discard', { kind: 'text' }) })}
${panel('Commit', `${field('Subject', '', { bind: 'msg', on: 'setMsg' })}<span role="status" style="font-size:12.5px;color:${v('on-surface-variant')}">{{ count }}</span>${field('Details', '', { rows: 2, ph: 'Why, if it is not obvious' })}${toggle('Amend the last commit', 'amend', { on: 'flipAmend', help: 'Replaces 7be2201. Only do this before you push it.' })}${row(btn('{{ commitText }}', { kind: 'tonal', icon: 'check', offIf: 'empty' }) + mut('as demo-alice, signed with your Radicle key'))}`)}</div>
<div style="flex:2 1 520px;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:16px"><section style="border:1px solid ${v('outline-variant')};border-radius:20px;overflow:hidden;background:${v('surface')}">${fileHead('M', 'src/site.rs', 2, 1, btn('Stage parts', { kind: 'text', href: 'Hunk-Staging.dc.html' }))}<div style="overflow-x:auto"><div style="min-width:520px">${hunk(H[0].head)}${H[0].lines.map((l) => dl(...l)).join('')}</div></div></section>
${panel('Where this branch stands', facts([['Branch', `${code('main')} tracks ${code('rad/main')}`], ['To push', '2 commits'], ['To pull', 'None, checked 4 minutes ago'], ['Last push', '6 days ago, reached 11 of 14 peers']]))}
${panel('Next', list([['Open a patch from these commits', 'Asks for a title and who should review it', 'merge'], ['Put the changes aside', 'Stash everything and get a clean copy', 'inventory_2'], ['Compare with another branch', 'Choose any two commits', 'compare']].map(([a, b, i]) => li(`${ic(i, 20)}<span style="flex:1"><strong style="font-weight:600">${a}</strong><br>${mut(b)}</span>${iconBtn('chevron_right', a)}`))), { flush: true })}</div></div>`),
    vals: `msg: s.msg, setMsg: (e) => this.setState({ msg: e.target.value }), amend: s.amend, flipAmend: flip('amend'), empty: !s.msg.trim(), commitText: s.amend ? 'Amend commit' : 'Commit 2 files',
      count: s.msg.length > 50 ? s.msg.length + ' letters. Over 50 gets cut in many lists.' : s.msg.length + ' of 50 letters',`,
  },
  {
    name: 'Git-Graph', title: 'Git graph with commit details', page: 'git',
    note: { shows: 'All branches as lanes, with the chosen commit beside them: message, parents, files, reach on the network and actions.', try: 'Choose a commit in the graph. Filter to one branch or search the messages.', unbuilt: 'The lane graph, cherry-pick and revert exist. The detail panel beside it, filters and showing how many peers have a commit are new.' },
    state: "{ at: 1, q: '', only: false }",
    body: gitApp(`${gitHead('History', btn('Fetch', { icon: 'sync' }) + btn('Compare', { icon: 'compare' }))}
${row(`${field('Search messages, ids and people', '', { bind: 'q', on: 'setQ', w: 280 })}${chip('All branches', 'every', 'toEvery')}${chip('Only main', 'only', 'toOnly')}<span role="status" style="font-size:13px;color:${v('on-surface-variant')}">{{ count }}</span>`, { align: 'flex-end', style: 'max-width:760px' })}
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start"><section aria-label="Commits" style="flex:3 1 560px;min-width:0;border:1px solid ${v('outline-variant')};border-radius:20px;overflow:hidden;background:${v('surface-container-low')}">${G.map(([lane, id, msg, refs, who, when, d], i) => iff(`show${i}`, `<button type="button" class="row" onClick="{{ pick${i} }}" aria-pressed="{{ on${i} }}" style="width:100%;min-height:52px;padding:0 14px 0 0;border:0;border-radius:0;background:transparent;color:inherit;font:inherit;text-align:left;display:flex;align-items:center;gap:10px"><svg aria-hidden="true" width="76" height="52" viewBox="0 0 76 52" fill="none" style="flex:none">${d.split(' M').map((x, k) => { const path = k ? 'M' + x : x; const far = Math.max(...[...path.matchAll(/(\d+) \d+/g)].map((m) => +m[1])); return `<path pathLength="1" d="${path}" stroke="${LANE[far >= 60 ? 2 : far >= 40 ? 1 : 0]}" stroke-width="2.5" stroke-dasharray="1" style="animation:draw .5s ${i * 50}ms both"></path>`; }).join('')}<circle cx="${20 + lane * 20}" cy="26" r="6" fill="${LANE[lane]}" stroke="var(--md-sys-color-surface)" stroke-width="2"></circle></svg><span style="flex:1;min-width:0"><span style="display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-weight:550">${msg}${refs.map((r) => badge(r, r === 'main' ? 'open' : r.startsWith('v') ? 'merged' : 'plain')).join('')}</span><span style="display:block;font-size:12.5px">${code(id, 'font-size:12.5px')} ${who}</span></span><span style="font-size:13px;white-space:nowrap">${when}</span></button>`)).join('')}${iff('none', `<div style="padding:20px 16px">${help('No commit matches. Clear the search to see all 8.')}</div>`, false)}<div style="padding:4px 12px;border-top:1px solid ${v('outline-variant')}">${btn('Load 200 older commits', { kind: 'text' })}</div></section>
<aside style="flex:2 1 340px;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:16px">${panel('', `<div><h2 style="margin:0;font-size:18px;line-height:24px;font-weight:600">{{ c.msg }}</h2><p style="margin:8px 0 0;font-size:14px;line-height:1.5">{{ c.body }}</p></div>
${facts([['Commit', '<code style="font-family:\'Google Sans Code\',monospace;font-size:13px">{{ c.id }}</code>'], ['Author', '{{ c.who }}, {{ c.when }} ago'], ['Signed', 'With the Radicle key of {{ c.who }}'], ['Parents', '<code style="font-family:\'Google Sans Code\',monospace;font-size:13px">{{ c.parents }}</code>'], ['Network', '{{ c.reach }}']])}
${row(btn('New branch here', { kind: 'filled', icon: 'add' }) + btn('Check out', { kind: 'outlined' }))}${row(btn('Cherry-pick', { kind: 'text' }) + btn('Revert', { kind: 'text' }) + btn('Tag', { kind: 'text' }))}`)}
${panel('Files', `<ul style="list-style:none;margin:0;padding:0"><sc-for list="{{ c.files }}" as="f" hint-placeholder-count="2"><li style="display:flex;align-items:center;gap:10px;min-height:44px;padding:0 16px;border-top:1px solid ${v('outline-variant')}"><span style="width:20px;font-weight:700;font-size:12px">{{ f.s }}</span><span style="flex:1;font-family:'Google Sans Code',monospace;font-size:13px">{{ f.p }}</span></li></sc-for></ul>`, { flush: true, actions: btn('See the diff', { kind: 'text', href: 'Patch-Revision-Diff.dc.html' }) })}</aside></div>`),
    vals: `q: s.q, setQ: (e) => this.setState({ q: e.target.value }), only: s.only, every: !s.only, toOnly: set({ only: true }), toEvery: set({ only: false }),
      ...(() => {
        const all = ${JSON.stringify(G.map(([lane, id, msg, , who, when]) => ({ lane, id, msg, who, when, files: files[id].map((f) => ({ s: f[0], p: f.slice(2) })) })))};
        const parents = ['d3m0be1, c77e0b1', '9f01aa2', 'd3m0be1', '7be2201', '7be2201', '1f6d0e3', '0a1b2c3', 'None'];
        const body = ['Accepted by demo-chen on revision 2.', 'Followed keeps only people you follow. All keeps everyone. Say so on the screen.', 'Lists each policy with its scope and lets you change it.', 'Two columns above 900 pixels, one below.', 'Work in progress. Twice as fast on long lines, wrong on tabs.', 'Files over 1 MB load in pieces as you scroll.', 'The ring used the surface colour, so it vanished.', 'A tiny static site generator.'];
        const reach = ['Only on this host. Push to share it.', '11 of 14 peers have it', '11 of 14 peers have it', 'All 14 peers have it', 'On 3 peers', 'All 14 peers have it', 'All 14 peers have it', 'All 14 peers have it'];
        const o = {}; let n = 0;
        all.forEach((c, i) => { const hit = (!s.only || c.lane === 0) && (c.msg + c.id + c.who).toLowerCase().includes(s.q.toLowerCase()); o['show' + i] = hit; n += hit; o['on' + i] = i === s.at; o['pick' + i] = () => this.setState({ at: i }); });
        return { ...o, none: !n, count: n + ' of 8 commits shown', c: { ...all[s.at], parents: parents[s.at], body: body[s.at], reach: reach[s.at] } };
      })(),`,
  },
  {
    name: 'Hunk-Staging', title: 'Stage parts of a file', page: 'git',
    note: { shows: 'Choosing which parts of a changed file go into the next commit, part by part or line by line.', try: 'Untick a part or a single line. The counts and the button follow. The debug line starts unticked.', unbuilt: 'All of it. Only whole files can be staged today. It needs a host action that applies a chosen part of a diff to the index.' },
    state: "{ off: { h2: true } }",
    body: gitApp(`${gitHead('Changes', btn('Back to all changes', { kind: 'text', href: 'Git.dc.html' }))}
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start"><section style="flex:999 1 600px;min-width:0;border:1px solid ${v('outline-variant')};border-radius:20px;overflow:hidden;background:${v('surface')}">${fileHead('M', 'src/site.rs', 4, 2, btn('Select all', { kind: 'text', on: 'all' }) + btn('Select none', { kind: 'text', on: 'nothing' }))}<div style="overflow-x:auto"><div style="min-width:600px">${H.map((h) => `<div style="display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;background:${v('surface-container')};border-top:1px solid ${v('outline-variant')}">${check(`Stage the part ${h.head}`, `on_${h.id}`, `flip_${h.id}`)}<span style="flex:1">${code(h.head, `color:${v('on-surface-variant')}`)}</span><span style="font-size:13px;font-weight:600">{{ say_${h.id} }}</span></div>${h.lines.map(([a, b, t, x], i) => dl(a, b, t, x, { lead: t === ' ' ? '<span style="width:42px;flex:none"></span>' : `<span style="width:42px;flex:none;display:grid;place-items:center">${check(`Stage line: ${x.trim()}`, `on_${h.id}_${i}`, `flip_${h.id}_${i}`)}</span>` })).join('')}`).join('')}</div></div></section>
<aside style="flex:1 1 300px;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:16px">${panel('Going into the next commit', `<p role="status" style="margin:0;font-size:22px;font-weight:600">{{ total }}</p>${help('The rest stays in your file, not staged. Nothing is thrown away.')}${btn('Stage the selection', { kind: 'filled', full: true, offIf: 'zero' })}${btn('Discard the selection', { kind: 'text', full: true, offIf: 'zero' })}${help('Discard asks first. Those lines are not saved anywhere else.')}`)}${panel('Keys', facts([['Space', 'Tick or untick'], ['J and K', 'Next and previous part'], ['Enter', 'Stage the selection']]))}
${panel('When this cannot work', help('Binary files, renamed files and files with a merge conflict can only be staged whole. The app says so in place of the tick boxes.'))}</aside></div>`),
    vals: `...(() => {
        const parts = ${JSON.stringify(Object.fromEntries(H.map((h) => [h.id, h.lines.map((l, i) => (l[2] === ' ' ? -1 : i)).filter((i) => i >= 0)])))};
        const o = {}; let n = 0, all = 0;
        const isOff = (h, i) => !!(s.off[h + '_' + i] ?? s.off[h]);
        for (const [h, ls] of Object.entries(parts)) {
          const on = ls.filter((i) => !isOff(h, i)).length; n += on; all += ls.length;
          o['on_' + h] = on > 0; o['say_' + h] = on === ls.length ? 'All of it' : on ? on + ' of ' + ls.length + ' lines' : 'Left out';
          o['flip_' + h] = () => { const off = { ...s.off, [h]: on > 0 }; ls.forEach((i) => delete off[h + '_' + i]); this.setState({ off }); };
          ls.forEach((i) => { o['on_' + h + '_' + i] = !isOff(h, i); o['flip_' + h + '_' + i] = () => this.setState({ off: { ...s.off, [h + '_' + i]: !isOff(h, i) } }); });
        }
        return { ...o, zero: !n, total: n + ' of ' + all + ' lines', all: set({ off: {} }), nothing: set({ off: { h1: true, h2: true, h3: true } }) };
      })(),`,
  },
  {
    name: 'Conflict-Resolver', title: 'Resolve a conflict', page: 'git',
    note: { shows: 'A merge that stopped: which files conflict, both versions side by side, the result, and a way out.', try: 'Choose a side for each conflict, or both. The merge can only finish when none is left.', unbuilt: 'All of it. Today the app names the conflict and offers Abort merge. The files are edited by hand.' },
    state: "{ a: '', b: '' }",
    body: gitApp(`${head('Resolve conflicts', `Merging ${code('patch/p1a2b3c')} into ${code('main')} of demo-garden. Nothing is committed until you finish.`, btn('Abort the merge', { kind: 'outlined' }) + btn('Finish the merge', { kind: 'filled', offIf: 'left' }))}
<div role="status" style="font-size:14px;font-weight:600">{{ status }}</div>
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start"><aside style="flex:1 1 240px;display:grid;gap:16px">${panel('Files', list([li(`${iff('left', dot('bad'))}${iff('clear', dot('ok'), false)}<span style="flex:1">${code('src/site.rs')}</span>${mut('{{ leftText }}')}`, { h: 44 }), li(`${dot('ok')}<span style="flex:1">${code('CHANGELOG.md')}</span>${mut('Merged')}`, { h: 44 }), li(`${dot('ok')}<span style="flex:1">${code('src/policy.rs')}</span>${mut('New')}`, { h: 44 })]), { flush: true })}${panel('Which side is which', facts([['Yours', `${code('main')}, what is here now`], ['Theirs', `${code('patch/p1a2b3c')}, by demo-bo`]]))}</aside>
<div style="flex:999 1 600px;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:16px">${[['a', 'Conflict 1 of 2, line 41', ['    for repo in node.repos().sorted() {'], ['    for policy in node.policies()? {']], ['b', 'Conflict 2 of 2, line 58', ['    footer.push("Updated hourly");'], ['    footer.push("Updated when the node syncs");']]].map(([k, t, ours, theirs]) => `<section style="border:1px solid ${v('outline-variant')};border-radius:20px;overflow:hidden;background:${v('surface')}"><div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:48px;padding:4px 14px;background:${v('surface-container')}"><h2 style="margin:0;font-size:15px;font-weight:600;flex:1 1 180px">${t}</h2>${chip('Keep yours', `${k}Ours`, `${k}ToOurs`)}${chip('Keep theirs', `${k}Theirs`, `${k}ToTheirs`)}${chip('Keep both', `${k}Both`, `${k}ToBoth`)}</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr))"><div style="min-width:0;border-right:1px solid ${v('outline-variant')}"><p style="margin:0;padding:6px 14px;font-size:12.5px;font-weight:600">Yours</p><div style="overflow-x:auto">${ours.map((x) => dl(k === 'a' ? 41 : 58, null, '-', x)).join('')}</div></div><div style="min-width:0"><p style="margin:0;padding:6px 14px;font-size:12.5px;font-weight:600">Theirs</p><div style="overflow-x:auto">${theirs.map((x) => dl(k === 'a' ? 41 : 58, null, '+', x)).join('')}</div></div></div><div style="border-top:1px solid ${v('outline-variant')};padding:8px 14px;display:grid;gap:4px"><span style="font-size:12.5px;font-weight:600">Result</span><pre style="margin:0;font-family:'Google Sans Code',monospace;font-size:13px;line-height:1.6;white-space:pre-wrap">{{ ${k}Result }}</pre></div></section>`).join('')}
${row(btn('Edit the whole file', { kind: 'outlined', icon: 'edit' }) + btn('Start this file again', { kind: 'text', on: 'reset' }))}${help('Aborting puts the working copy back to how it was before the merge. Choices made here are lost.')}</div></div>`),
    vals: `...(() => {
        const text = { a: ['    for repo in node.repos().sorted() {', '    for policy in node.policies()? {'], b: ['    footer.push("Updated hourly");', '    footer.push("Updated when the node syncs");'] };
        const o = {}; let n = 0;
        for (const k of ['a', 'b']) {
          if (!s[k]) n++;
          for (const w of ['Ours', 'Theirs', 'Both']) { o[k + w] = s[k] === w; o[k + 'To' + w] = () => this.setState({ [k]: w }); }
          o[k + 'Result'] = s[k] === 'Ours' ? text[k][0] : s[k] === 'Theirs' ? text[k][1] : s[k] === 'Both' ? text[k].join('\\n') : 'Not chosen yet';
        }
        return { ...o, left: n > 0, clear: !n, leftText: n ? n + ' left' : 'Resolved', status: n ? n + (n === 1 ? ' conflict' : ' conflicts') + ' left in 1 file. Finish is off until all are chosen.' : 'All conflicts are resolved. You can finish the merge.', reset: set({ a: '', b: '' }) };
      })(),`,
  },
  {
    name: 'Cheap-LFS', title: 'Large files', page: 'git',
    note: { shows: 'Files too large for Git, kept in a store on the host with a small pointer in the repository.', try: 'Read the state column: here, missing and damaged each have their own action.', unbuilt: 'The table, pinning and restoring exist. Progress while restoring, checking all files and space used are new.' },
    body: gitApp(`${gitHead('Cheap LFS', btn('Pin a large file', { kind: 'filled', icon: 'add' }) + btn('Restore all missing', { icon: 'download' }))}
${note('info', 'This is not Git LFS. A pinned file is stored on this host and Git keeps a short pointer to it. Other people need the file from you, or from a host that has it.')}
${split(panel('Pinned files', table(['Path', 'Size', 'SHA-256', 'State', ''], [
  [code('media/tour.mp4'), '412 MB', idc('9c1e44…a07b'), badge('Here', 'ok', 'check'), btn('Remove from disk', { kind: 'text' })],
  [code('data/tiles.bin'), '188 MB', idc('41d0fe…773c'), `<div style="display:grid;gap:4px;min-width:130px">${mut('Restoring, 64%')}${bar(64)}</div>`, btn('Cancel', { kind: 'text' })],
  [code('models/lantern.glb'), '96 MB', idc('e7720b…19d4'), badge('Only the pointer', 'warn'), btn('Restore', { kind: 'text' })],
  [code('fonts/archive.zip'), '54 MB', idc('b06a91…f2e8'), badge('Damaged', 'bad', 'error'), btn('Restore again', { kind: 'text' })]], 760), { flush: true, count: '4 files, 750 MB' })
+ panel('How a restore is checked', help('The file is copied from the store, its SHA-256 is worked out and compared with the pointer. Only a match replaces the file. A damaged file is never used.')),
panel('Store on this host', `${bar(38)}${facts([['Used', '750 MB of 2 GB limit'], ['Folder', code('large-files')], ['Checked', 'Yesterday, 1 fault']])}${row(btn('Check all files', { kind: 'outlined' }))}`)
+ panel('Pin a file', `${field('Path in the working copy', 'media/interview.wav', { mono: true })}${help('Replaces the file in Git with a pointer in the next commit. The file itself stays where it is.')}${row(btn('Pin as a large file'))}`))}`),
  },
];
