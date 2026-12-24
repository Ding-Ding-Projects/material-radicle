// New features: GitHub to Radicle sync, the encrypted storage disk with splitting and a master
// repository, background splitting of big uploads on the Docker host, and Radicle CI.
import { app, badge, bar, boardOnly, btn, check, chip, code, col, cols, dialog, dot, facts, field, head, help, ic, iconBtn, iff, li, list, more, mut, note, p, panel, pre, radio, row, select, split, table, toggle, v } from '../lib.mjs';

export const pages = [['sync', 'Sync from GitHub'], ['storage', 'Encrypted storage disk'], ['ci', 'Radicle CI']];

const REPOS = [
  ['ding-ding/material-radicle', 'A Material Design 3 app for Radicle', 'Public', '38 MB', 'TypeScript', 'Synced', 'ok', 1],
  ['ding-ding/material-gitlab', 'GitLab, redone in Material Design 3', 'Public', '212 MB', 'TypeScript', 'Syncing, 61%', 'open', 1],
  ['ding-ding/material-file-encryptor', 'Encrypts files and virtual disks', 'Public', '1.9 GB', 'JavaScript', 'Split into 4 parts', 'merged', 1],
  ['ding-ding/agent-notes', 'Private notes for the team', 'Private', '4 MB', 'Markdown', 'Private on Radicle', 'plain', 1],
  ['ding-ding/old-website', 'The 2019 website, archived', 'Public', '11 MB', 'HTML', 'Left out', 'plain', 0],
  ['ding-ding/fork-of-ffmpeg', 'Fork of FFmpeg', 'Public', '640 MB', 'C', 'Left out: fork', 'plain', 0],
  ['other-org/shared-tools', 'Tools shared with other-org', 'Public', '27 MB', 'Go', 'Waiting', 'warn', 1],
];
const repoRow = ([n, d, vis, size, lang, state, tone, on], i) => li(`${check(`Include ${n}`, `inc${i}`, `flip${i}`)}<div style="flex:1 1 260px;min-width:0"><div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px"><strong style="font-weight:600;overflow-wrap:anywhere">${n}</strong>${vis === 'Private' ? badge('Private', 'warn', 'lock') : ''}</div>${mut(d)}</div><span class="c-end" style="width:70px">${mut(lang)}</span><span class="c-end" style="width:64px;text-align:right">${mut(size)}</span><span class="c-end" style="width:150px">${badge(state, tone)}</span>${iconBtn('more_vert', `More for ${n}`)}`, { h: 58 });

export default [
  {
    name: 'GitHub-Sync', title: 'Sync from GitHub', page: 'sync',
    note: { shows: 'Every GitHub repository of your accounts and organisations, with its description, size, language and sync state. Tick or untick to choose; bulk tools leave whole groups out.', try: 'Untick a repository. Press Leave out forks. Open Advanced selection. Pick an organisation in the list.', unbuilt: 'All of it is new. The sync queue keeps its place on disk, so closing the app or a Windows crash only pauses it.' },
    state: `{ ${REPOS.map((r, i) => `inc${i}: ${r[7] ? 'true' : 'false'}`).join(', ')}, adv: false, q: '' }`,
    body: app({ nav: 'Repositories', tabs: ['Sync from GitHub'], tab: 'Sync from GitHub', over: iff('adv', dialog('Advanced selection', `${p('Rules run from top to bottom. The last rule that matches a repository decides whether it is synced.')}
${list([li(`${badge('Include', 'ok')}<span style="flex:1">Every repository of ${code('ding-ding')} and ${code('other-org')}</span>${iconBtn('delete', 'Remove this rule')}`), li(`${badge('Leave out', 'bad')}<span style="flex:1">Forks</span>${iconBtn('delete', 'Remove this rule')}`), li(`${badge('Leave out', 'bad')}<span style="flex:1">Archived, or not pushed for 2 years</span>${iconBtn('delete', 'Remove this rule')}`), li(`${badge('Leave out', 'bad')}<span style="flex:1">Name matches ${code('^old-|-backup$')}</span>${iconBtn('delete', 'Remove this rule')}`), li(`${badge('Include', 'ok')}<span style="flex:1">Topic is ${code('radicle')}, even when archived</span>${iconBtn('delete', 'Remove this rule')}`)])}
${row(`${select('Add a rule for', ['Organisation or account', 'Name or regex', 'Topic', 'Language', 'Size', 'Visibility', 'Fork, archived or template', 'Last push'], { w: 220 })}${btn('Add rule', { icon: 'add' })}`, { align: 'flex-end' })}
${note('visibility', 'These rules pick 41 of 57 repositories: 3 private, 38 public. 16 are left out.', 'open')}`, btn('Cancel', { kind: 'text', on: 'closeAdv' }) + btn('Use these rules', { kind: 'filled', on: 'closeAdv' }), { w: 620, top: 70 }), false) }, `${head('Sync from GitHub', 'ding-ding and other-org, 57 repositories. Synced to this node and announced to the Radicle network.', btn('Accounts', { kind: 'text', icon: 'manage_accounts' }) + btn('Advanced selection', { icon: 'tune', on: 'openAdv' }) + btn('Sync 5 now', { kind: 'filled', icon: 'sync' }))}
${note('history', 'The app was closed during the last sync. It picked up where it stopped: 2 of 5 were done, nothing was lost.', 'ok', btn('See what happened', { kind: 'text' }))}
${row(`${field('Search names, descriptions and topics', '', { bind: 'q', on: 'setQ', w: 300 })}${select('Organisation', ['All accounts and organisations', 'ding-ding', 'other-org'], { w: 230 })}${select('Show', ['All', 'Will sync', 'Left out', 'Private', 'Over 500 MB'], { w: 150 })}`, { align: 'flex-end' })}
${row(`${mut('Bulk')}${chip('Select all', false, 'all', { icon: 'select_all' })}${chip('Select none', false, 'none')}${chip('Leave out forks', false, 'noForks', { icon: 'call_split' })}${chip('Leave out archived', false, '', { icon: 'inventory_2' })}${chip('Invert', false, '', { icon: 'swap_horiz' })}`)}
<span role="status" style="font-size:13px;color:${v('on-surface-variant')}">{{ count }}</span>
${panel('', `<div class="mr-wide" aria-hidden="true" style="display:flex;gap:12px;padding:8px 16px;font-size:12px;font-weight:600;color:${v('on-surface-variant')};background:${v('surface-container')}"><span style="width:18px"></span><span style="flex:1 1 260px">Repository</span><span style="width:70px">Language</span><span style="width:64px;text-align:right">Size</span><span style="width:150px">Sync</span><span style="width:38px"></span></div><ul style="list-style:none;margin:0;padding:0">${REPOS.map(repoRow).join('')}</ul>`, { flush: true })}
${cols(`${panel('Private repositories', `${help('A private GitHub repository becomes a private Radicle repository: it is never announced, and only the nodes you allow can fetch it.')}${toggle('Sync private repositories', true)}${toggle('Ask before each new private one', true)}`)}
${panel('Big repositories', `${help('Each Radicle node takes at most 500 MB in one fetch. A bigger repository is split into part repositories, with one master repository that lists them.')}${toggle('Split repositories over 500 MB', true)}${toggle('Turn GitHub release files into encrypted storage', false, { help: 'Radicle has no release files. Tags are kept.' })}`)}
${panel('Safe from closing and crashes', `${help('Every step is written to disk before it starts. After a crash or a closed window the sync starts again at the step that did not finish, and checks what it had already sent.')}${facts([['Queue', '3 waiting, 1 running'], ['Last saved', '14:02:11']])}`)}`, 300)}`),
    vals: `${REPOS.map((r, i) => `inc${i}: s.inc${i}, flip${i}: flip('inc${i}')`).join(', ')}, adv: s.adv, openAdv: set({ adv: true }), closeAdv: set({ adv: false }), q: s.q, setQ: (e) => this.setState({ q: e.target.value }),
      all: () => this.setState({ ${REPOS.map((r, i) => `inc${i}: true`).join(', ')} }), none: () => this.setState({ ${REPOS.map((r, i) => `inc${i}: false`).join(', ')} }), noForks: set({ inc5: false }),
      count: [${REPOS.map((r, i) => `s.inc${i}`).join(', ')}].filter(Boolean).length + ' of ${REPOS.length} shown here will sync',`,
  },
  {
    name: 'GitHub-Sync-Progress', title: 'Sync from GitHub: progress and resume', page: 'sync',
    note: { shows: 'A sync running: each repository step by step, the split of a big one into parts, and how a stop is shown after the app closed or Windows crashed.', try: 'Switch between Running, After a crash and Finished.', unbuilt: 'All of it is new.' },
    state: "{ view: 'run' }",
    body: app({ nav: 'Repositories', tabs: ['Sync from GitHub'], tab: 'Sync from GitHub' }, `${head('Syncing 5 repositories', 'Started 13:58. The app can be closed: the sync keeps its place.', btn('Pause', { icon: 'pause' }) + btn('Stop after this one', { kind: 'text' }))}
${boardOnly(`${chip('Running', 'isRun', 'run')}${chip('After a crash', 'isCrash', 'crash')}${chip('Finished', 'isDone', 'done')}`)}
${iff('isCrash', note('restart_alt', 'Windows stopped the app at 14:03 while material-gitlab was being sent. On restart the sync checked the 3 parts already on Radicle, kept them and is sending part 4.', 'warn'), false)}
${iff('isDone', note('check_circle', 'All 5 synced. 1 was split into 4 parts. 1 private repository is shared only with your 2 allowed nodes.', 'ok'), false)}
${panel('Queue', list([
  li(`${dot('ok')}<strong style="flex:1 1 220px">material-radicle</strong>${mut('Cloned, pushed to Radicle, announced to 6 seeds')}${badge('Done', 'ok', 'check')}`),
  li(`${dot('ok', 1)}<div style="flex:1 1 220px;min-width:0"><strong>material-gitlab</strong>${bar(61)}</div>${mut('Pushing, 130 of 212 MB')}${badge('Running', 'open')}`),
  li(`${dot('warn')}<div style="flex:1 1 220px;min-width:0"><strong>material-file-encryptor</strong>${mut('1.9 GB, over the 500 MB a node takes in one fetch')}</div>${badge('Split into 4 parts', 'merged', 'call_split')}`),
  li(`${dot()}<strong style="flex:1 1 220px">agent-notes</strong>${mut('Private: allowed nodes only')}${badge('Waiting', 'plain')}`),
  li(`${dot()}<strong style="flex:1 1 220px">shared-tools</strong>${mut('other-org')}${badge('Waiting', 'plain')}`)]), { flush: true, count: '1 of 5 done' })}
${split(panel('material-file-encryptor, split', `${help('One master repository holds the list of parts and how they join. Each part repository stays under 500 MB.')}${table(['Repository', 'Holds', 'Size', 'State'], [[code('material-file-encryptor'), 'Master: list of parts', '2 KB', badge('Sent', 'ok')], [code('material-file-encryptor.part-1'), 'History up to 2024', '480 MB', badge('Sent', 'ok')], [code('material-file-encryptor.part-2'), '2024 to March 2025', '470 MB', badge('Sent', 'ok')], [code('material-file-encryptor.part-3'), 'March 2025 to now', '495 MB', badge('Sent', 'ok')], [code('material-file-encryptor.part-4'), 'Large files', '455 MB', badge('Sending', 'open')]], 520)}`, { flush: false }),
panel('Log', pre('14:02:11 material-gitlab  push   130/212 MB\n14:01:40 material-gitlab  clone  done\n14:01:02 material-radicle announce 6 seeds\n14:00:58 material-radicle push   38 MB\n13:58:30 queue            5 repositories\n')))}`),
    vals: `isRun: s.view === 'run', isCrash: s.view === 'crash', isDone: s.view === 'done', run: set({ view: 'run' }), crash: set({ view: 'crash' }), done: set({ view: 'done' }),`,
  },
  {
    name: 'Storage-Create', title: 'Create an encrypted storage disk', page: 'storage',
    note: { shows: 'Making a storage disk: a name, a size, who can fetch it, and the password you choose, twice, with a strength meter that reacts as you type.', try: 'Type a password and watch the meter. Type a different second password. Switch between Private and Public.', unbuilt: 'All of it is new. The disk uses the same encrypted format as Material File Encryptor: AES-256-GCM in 1 MB chunks, with the key made from your password.' },
    state: "{ pw: '', pw2: '', vis: 'private', auto: true }",
    css: `.meter{height:14px;border-radius:999px;background:var(--md-sys-color-surface-container-highest);overflow:hidden;position:relative}.meter>i{position:absolute;inset:0 auto 0 0;border-radius:999px;transition:width .5s cubic-bezier(.2,1.4,.4,1),background .3s}.boom{animation:boom .5s cubic-bezier(.2,1.6,.4,1)}@keyframes boom{0%{transform:scale(.6)}60%{transform:scale(1.15)}100%{transform:scale(1)}}[data-motion="off"] .meter>i,[data-motion="off"] .boom{transition:none;animation:none}`,
    body: app({ nav: 'Repositories', tabs: ['Storage'], tab: 'Storage' }, `${head('New encrypted storage disk', 'Files you put in it are encrypted on this computer, then synced to Radicle on their own.')}
${split(`${panel('Disk', `${row(`${field('Name', 'family-photos', { w: 240 })}${select('Size', ['10 GB', '50 GB', '100 GB', '500 GB', 'Grows as needed'], { w: 160 })}`)}
${field('Mount as', 'R:', { w: 120, help: 'Shows in File Explorer like a drive.' })}`)}
${panel('Password', `${help('You choose it. It never leaves this computer and is never written down. If you forget it, the files cannot be opened, by you or anyone.')}
${field('Password', '', { type: 'password', bind: 'pw', on: 'setPw', auto: 'new-password' })}
<div style="display:grid;gap:8px"><div class="meter" role="meter" aria-label="Password strength" aria-valuemin="0" aria-valuemax="4" aria-valuenow="{{ score }}"><i style="width:{{ width }};background:{{ colour }}"></i></div><div style="display:flex;align-items:center;gap:10px"><span class="boom" style="font-size:28px" aria-hidden="true">{{ face }}</span><div><strong style="font-size:17px;color:{{ colour }}">{{ word }}</strong>${mut('{{ crack }}', 'display:block')}</div></div></div>
${field('Password again', '', { type: 'password', bind: 'pw2', on: 'setPw2', auto: 'new-password' })}
${iff('mismatch', note('error', 'The two passwords are not the same.', 'bad'), false)}`)}`,
`${panel('Who can fetch it', `${radio('Private', 'Only nodes you allow can fetch it. It is never announced.', 'isPriv', 'priv')}${radio('Public', 'Anyone on Radicle can fetch the encrypted parts. Without the password they are noise.', 'isPub', 'pub')}`)}
${panel('Sync', `${toggle('Sync to Radicle by itself', 'auto', { on: 'flipAuto', help: 'After each change, when the disk is not in use.' })}${facts([['Part size', '480 MB, under the 500 MB a node takes in one fetch'], ['Master repository', 'Lists the parts. Its list is encrypted too, so names and sizes of files stay hidden.']])}`)}
${row(btn('Cancel', { kind: 'text' }) + btn('Create the disk', { kind: 'filled', icon: 'lock', offIf: 'blocked' }), { style: 'justify-content:flex-end' })}`)}`),
    vals: `pw: s.pw, pw2: s.pw2, setPw: (e) => this.setState({ pw: e.target.value }), setPw2: (e) => this.setState({ pw2: e.target.value }), isPriv: s.vis === 'private', isPub: s.vis === 'public', priv: set({ vis: 'private' }), pub: set({ vis: 'public' }), auto: s.auto, flipAuto: flip('auto'),
      ...(() => { const w = s.pw; let sc = 0; if (w.length >= 8) sc++; if (w.length >= 14) sc++; if (/[A-Z]/.test(w) && /[a-z]/.test(w)) sc++; if (/[0-9]/.test(w) && /[^A-Za-z0-9]/.test(w)) sc++; if (!w) sc = 0;
        const words = ['Type a password', 'Very weak', 'Weak', 'Good', 'Unbreakable']; const faces = ['🔒', '😱', '😬', '🙂', '🦾']; const cols = ['var(--md-sys-color-on-surface-variant)', '#c62828', '#ef6c00', '#2e7d32', '#6a1b9a']; const crack = ['', 'Guessed in under a second', 'Guessed in a few hours', 'About 300 years to guess', 'Longer than the age of the universe'];
        return { score: sc, word: words[w ? Math.max(1, sc) : 0], face: faces[w ? Math.max(1, sc) : 0], colour: cols[w ? Math.max(1, sc) : 0], crack: crack[w ? Math.max(1, sc) : 0], width: (w ? Math.max(1, sc) * 25 : 0) + '%', mismatch: !!s.pw2 && s.pw !== s.pw2, blocked: !w || s.pw !== s.pw2 || sc < 2 }; })(),`,
  },
  {
    name: 'Storage-Disk', title: 'Encrypted storage disk', page: 'storage',
    note: { shows: 'One storage disk: its files while unlocked, its encrypted parts on Radicle, the master repository that joins them, and sync state.', try: 'Lock the disk. Switch to the Parts tab.', unbuilt: 'All of it is new.' },
    state: "{ locked: false, tab: 'files' }",
    body: app({ nav: 'Repositories', tabs: ['Storage'], tab: 'Storage' }, `${head('family-photos', 'Private, 1.4 GB of 50 GB. Mounted as R:.', btn('Lock now', { icon: 'lock', on: 'lock' }) + btn('Sync now', { kind: 'filled', icon: 'sync' }))}
${row(`${chip('Files', 'isFiles', 'files', { icon: 'folder' })}${chip('Parts on Radicle', 'isParts', 'parts', { icon: 'call_split' })}`)}
${iff('locked', note('lock', 'Locked. The files are not readable on this computer until you type the password.', 'plain', btn('Unlock', { kind: 'filled', on: 'unlock' })), false)}
${iff('isFiles', panel('Files', table(['Name', 'Size', 'Changed'], [['2025 holiday/', '820 MB', 'Yesterday'], ['Wedding/', '410 MB', '3 weeks ago'], ['scan-passport.pdf', '2.1 MB', 'March'], ['family-tree.gif', '180 MB', 'January']]), { flush: true, count: '4 items' }))}
${iff('isParts', panel('Parts on Radicle', `${help('Each part is encrypted with your password. The master repository lists the parts and how they join. Its list is encrypted too.')}${table(['Repository', 'What', 'Size', 'Seeded by'], [[code('family-photos'), 'Master', '3 KB', '2 nodes'], [code('family-photos.part-1'), 'Encrypted part', '480 MB', '2 nodes'], [code('family-photos.part-2'), 'Encrypted part', '480 MB', '2 nodes'], [code('family-photos.part-3'), 'Encrypted part', '452 MB', '1 node']])}`, { flush: false }), false)}
${cols(`${panel('Sync', `${row(`${dot('ok')}<strong>Up to date</strong>${mut('14:10')}`)}${toggle('Sync by itself', true)}${help('Picks up after a crash or a closed window, part by part.')}`)}
${panel('Get it on another computer', `${help('Seed the master repository there, then type the password. The parts follow.')}${pre('rad clone rad:z4Fam…Ph0t')}`)}`, 300)}`),
    vals: `locked: s.locked, lock: set({ locked: true }), unlock: set({ locked: false }), isFiles: s.tab === 'files' && !s.locked, isParts: s.tab === 'parts', files: set({ tab: 'files' }), parts: set({ tab: 'parts' }),`,
  },
  {
    name: 'Host-Upload-Split', title: 'Host: big upload, split in the background', page: 'storage',
    note: { shows: 'On the Docker host, a file bigger than one fetch goes up once. The host splits it into parts in the background, shows the progress and carries on after a restart.', try: 'Switch between Uploading, Splitting and After a restart.', unbuilt: 'All of it is new.' },
    state: "{ view: 'split' }",
    body: app({ nav: 'Repositories', tabs: ['demo-garden'], tab: 'demo-garden' }, `${head('Upload to demo-garden', 'Files over 500 MB are split by the host in the background. You can close this page.')}
${boardOnly(`${chip('Uploading', 'isUp', 'up')}${chip('Splitting', 'isSplit', 'split')}${chip('After a restart', 'isRe', 're')}`)}
${iff('isRe', note('restart_alt', 'The host restarted at 14:20. The upload carried on from 1.2 GB and the split from part 3. Nothing was sent twice.', 'warn'), false)}
${panel('Working', list([
  li(`${ic('movie', 22)}<div style="flex:1 1 260px;min-width:0"><strong>launch-video-4k.mp4</strong>${bar(100)}</div>${mut('2.1 GB uploaded')}${badge('Uploaded', 'ok', 'check')}`),
  li(`${ic('call_split', 22)}<div style="flex:1 1 260px;min-width:0"><strong>Splitting into 5 parts</strong>${bar(64)}</div>${mut('Part 3 of 5')}${badge('In the background', 'open')}`),
  li(`${ic('hub', 22)}<div style="flex:1 1 260px;min-width:0"><strong>Announcing to the network</strong>${bar(0)}</div>${mut('After the split')}${badge('Next', 'plain')}`)]), { flush: true })}
${cols(`${panel('How it is stored', `${facts([['Master', code('demo-garden.big')], ['Parts', '5, each under 480 MB'], ['Checked', 'SHA-256 of every part, before and after']])}`)}
${panel('Limits on this host', `${facts([['One fetch', '500 MB, set by the node'], ['Upload at once', '50 GB'], ['Free space', '312 GB']])}${btn('Change in Settings', { kind: 'text', href: 'Settings.dc.html' })}`)}`, 300)}`),
    vals: `isUp: s.view === 'up', isSplit: s.view === 'split', isRe: s.view === 're', up: set({ view: 'up' }), split: set({ view: 'split' }), re: set({ view: 're' }),`,
  },
  {
    name: 'Radicle-CI', title: 'Radicle CI: runs', page: 'ci',
    note: { shows: 'Radicle CI on this node: the broker, every run for each push and patch, its adapter, its state and the log.', try: 'Choose a run to see its log. Press Run again.', unbuilt: 'All of it is new. The broker is radicle-ci-broker; the default adapter is radicle-native-ci, which runs .radicle/native.yaml.' },
    state: '{ pick: 0 }',
    body: app({ nav: 'Nodes', tabs: ['Radicle CI'], tab: 'Radicle CI' }, `${head('Radicle CI', 'The broker is running on garden-host. 2 adapters, 1 run at a time per repository.', btn('Run by hand', { icon: 'play_arrow' }) + btn('Settings', { kind: 'text', icon: 'settings', href: 'Radicle-CI-Settings.dc.html' }))}
${split(panel('Runs', list([
  li(`${badge('Passed', 'ok', 'check')}<div style="flex:1 1 220px;min-width:0"><strong>demo-garden</strong>${mut('Patch 1f3e, revision 2, by demo-bo')}</div>${mut('native, 48 s')}${mut('14:12')}`),
  li(`${badge('Failed', 'bad', 'close')}<div style="flex:1 1 220px;min-width:0"><strong>demo-garden</strong>${mut('main, d3m0c0f, by demo-alice')}</div>${mut('native, 1 min 3 s')}${mut('13:40')}`),
  li(`${badge('Running', 'open', 'progress_activity')}<div style="flex:1 1 220px;min-width:0"><strong>heartwood</strong>${mut('Tag v1.10.3')}</div>${mut('native')}${mut('Now')}`),
  li(`${badge('Waiting', 'plain')}<div style="flex:1 1 220px;min-width:0"><strong>radicle-tui</strong>${mut('Patch 77aa')}</div>${mut('native')}${mut('Queued')}`)]), { flush: true, count: 'Today, 4 runs' }),
panel('Failed: main, d3m0c0f', `${facts([['Adapter', 'radicle-native-ci 0.14'], ['Script', code('.radicle/native.yaml')], ['Exit code', '1'], ['Job record', 'Saved on the commit, so others see it']])}${pre('+ cargo test --workspace\n   Compiling demo-garden v0.4.0\ntest site::title ... ok\ntest policy::names ... FAILED\nerror: 1 test failed')}${row(btn('Run again', { kind: 'filled', icon: 'replay' }) + btn('Open the full log', { kind: 'text' }))}`))}`),
  },
  {
    name: 'Radicle-CI-Settings', title: 'Radicle CI: settings and triggers', page: 'ci',
    note: { shows: 'Setting up the CI broker on the host or the appliance: adapters, when to run, limits and reports.', try: 'Add a trigger. Switch the broker off and on.', unbuilt: 'All of it is new.' },
    state: '{ on: true }',
    body: app({ nav: 'Nodes', tabs: ['Radicle CI'], tab: 'Radicle CI' }, `${head('Radicle CI settings', 'Saved to the broker settings on garden-host.')}
${split(`${panel('Broker', `${toggle('Run Radicle CI on this node', 'on', { on: 'flipOn', help: 'Starts radicle-ci-broker beside the node. Needs the node to be running.' })}${facts([['Version', 'radicle-ci-broker 0.32'], ['Runs at once', '2, one per repository'], ['Longest run', '1 hour'], ['Write job records', 'Yes']])}`)}
${panel('Adapters', table(['Adapter', 'Command', 'Used by'], [['native', code('radicle-native-ci'), '3 triggers'], ['ambient', code('radicle-ci-ambient'), 'Off: needs virtual machines']]), { flush: true, actions: btn('Add adapter', { kind: 'text', icon: 'add' }) })}
${panel('When to run', list([
  li(`${badge('native', 'open')}<span style="flex:1">Any delegate pushes the default branch</span>${iconBtn('edit', 'Edit')}`),
  li(`${badge('native', 'open')}<span style="flex:1">A patch is opened or updated</span>${iconBtn('edit', 'Edit')}`),
  li(`${badge('native', 'open')}<span style="flex:1">A tag is created, and the commit has ${code('.radicle/native.yaml')}</span>${iconBtn('edit', 'Edit')}`)]), { flush: true, actions: btn('Add trigger', { kind: 'text', icon: 'add' }) })}`,
`${panel('In each repository', `${help('The native adapter runs the shell part of this file with bash, stopping at the first error.')}${pre('shell: |\n  cargo build\n  cargo test --workspace')}`)}
${panel('Reports', `${facts([['Pages', 'HTML and JSON, refresh every 30 s'], ['Address', code('/ci/')]])}`)}`)}`),
    vals: `on: s.on, flipOn: flip('on'),`,
  },
];
