// Starting, connecting to a host, and the everyday pages of the phone apps.
import { badge, btn, code, dot, field, help, ic, iconBtn, iff, idc, mut, note, panel, person, row, shape, toggle, v } from '../../../tools/lib.mjs';
import { act, big, bottomBar, foot, group, item, lede, lines, page, phone, sheet, topBar } from '../parts.mjs';

const chev = ic('chevron_right', 24, 0, `color:${v('on-surface-variant')}`);
const mark = (i, tone = 'primary', form = 'cookie', s = 48) => shape(i, tone, form, s);
const BRAND = (s = 72) => `<span aria-hidden="true" style="width:${s}px;height:${s}px;clip-path:var(--shape-cookie);background:${v('primary')};color:${v('on-primary')};display:grid;place-items:center">${ic('hub', Math.round(s / 2), 1)}</span>`;

export default [
  phone('Main', 'First start', 'start',
    { shows: 'The first screen after installing. Three ways in: your own host, looking around, or only Storage.', try: 'Press any of the three.', unbuilt: 'Nothing here is built yet.' },
    `<main style="flex:1;min-height:0;padding:84px 24px 0;display:grid;grid-template-columns:minmax(0,1fr);gap:20px;align-content:start">${BRAND()}<h1 style="margin:0;font-size:32px;line-height:40px;font-weight:500">Your repositories, in your pocket</h1>${lede('The phone talks to a Material Radicle host that you run. The host keeps the repositories and does the work, so they stay online when the phone is asleep.')}
      ${lines([item(mark('lan'), 'Connect to my host', 'Type its address or scan its code', chev, { href: 'Add-Host', h: 80 }), item(mark('travel_explore', 'tertiary', 'sunny'), 'Look around first', 'Public repositories, read only', chev, { href: 'Look-Around', h: 80 }), item(mark('lock', 'secondary', 'clover'), 'Only use Storage', 'Personal files, locked with a password', chev, { href: 'Storage-Start', h: 80 })])}</main>
      ${foot(`<p style="margin:0;text-align:center;font-size:13px;color:${v('on-surface-variant')}">You can do the others later. Nothing is sent anywhere yet.</p>`)}`),

  phone('Home', 'Home', 'daily',
    { shows: 'Home on a phone: what needs you, what is running, and your repositories. Four places at the bottom, everything else under More.', try: 'Press Storage or More.', unbuilt: 'Home works at this width today. The row for Storage is new.' },
    `${topBar('Home', { acts: `${iconBtn('search', 'Search everything', { size: 48, is: 24 })}<a href="Hosts.dc.html" aria-label="Host: Office server, connected" style="width:48px;height:48px;display:grid;place-items:center">${mark('dns', 'primary', 'soft', 36)}</a>` })}
      ${page(`<section style="padding:20px;border-radius:28px;background:${v('primary-container')};color:${v('on-primary-container')};display:grid;gap:12px"><div style="display:flex;align-items:center;gap:8px;font-size:14px;font-weight:500">${dot('ok', true)}Office server, 14 peers</div><p style="margin:0;font-size:28px;line-height:36px;font-weight:500">Everything is shared</p><p style="margin:0;font-size:14px;line-height:20px">3 of 3 repositories have a copy on another node.</p></section>
        ${group('Needs you')}${lines([item(mark('merge', 'tertiary', 'sunny', 44), 'Add the seeding policy screen', 'demo-bo asks for your review', chev, { href: 'Patch' }), item(mark('error', 'error', 'soft', 44), 'Push to Radicle failed', 'Someone else pushed first', chev)])}
        ${group('Repositories')}${lines([['demo-garden', '2 issues, 1 patch', 'ok'], ['heartwood', '31 issues, 12 patches', 'ok']].map(([n, d, t]) => item(mark('folder', 'primary', 'soft', 44), n, d, `<span style="padding-right:12px">${dot(t)}</span>`, { href: 'Repository' })))}
        ${group('On this phone')}${lines([item(mark('lock', 'secondary', 'clover', 44), 'Storage', '24 files, open', chev, { href: 'Storage-Files' })])}`)}${bottomBar('Home')}`),

  phone('More', 'More', 'daily',
    { shows: 'Every page that has no place in the bar, with a search. Pages that need a Windows computer are not here.', try: 'Scroll the list.', unbuilt: 'The app has this list today. The order for phones is new.' },
    `${topBar('More')}${page(`${field('Find a page', '', { ph: 'Git, identity, colours', big: true })}
      ${group('Work')}${lines([['account_tree', 'Git', 'Working copies on the host'], ['fact_check', 'Radicle CI', 'Runs and their logs'], ['handyman', 'Tools', 'Converter, Base64, JSON, API client']].map(([i, n, d]) => item(ic(i, 24, 0, `color:${v('on-surface-variant')}`), n, d, chev, { h: 64 })))}
      ${group('Node')}${lines([['lan', 'Hosts', 'Office server is in use'], ['hub', 'Nodes', '14 peers connected'], ['fingerprint', 'Identity', 'demo-alice']].map(([i, n, d]) => item(ic(i, 24, 0, `color:${v('on-surface-variant')}`), n, d, chev, { h: 64, href: n === 'Hosts' ? 'Hosts' : undefined })))}
      ${group('App')}${lines([['', '<span role="img" aria-label="What is going on">🐤</span>', ''], ['palette', 'Colours and look', ''], ['settings', 'Settings', '']].map(([i, n, d]) => item(i ? ic(i, 24, 0, `color:${v('on-surface-variant')}`) : '', n, d, chev, { h: 56 })))}`)}${bottomBar('More')}`),

  phone('Repositories', 'Repositories', 'daily',
    { shows: 'The repositories on the host, one row each, with a search that also takes regular expressions.', try: 'Press Regex, then a repository.', unbuilt: 'Works at this width today with taller cards.' },
    `${topBar('Repositories', { acts: iconBtn('tune', 'Sort and filter', { size: 48, is: 24 }) })}
      ${page(`${row(field('Search', '', { ph: 'Name or id', w: 200, icon: 'search' }) + btn('Regex', { kind: 'outlined', big: true, on: 'flipRx', pressed: 'rx' }), { nowrap: true, align: 'flex-end' })}${iff('rx', help('The search is read as a regular expression.'), false)}
        ${lines([['demo-garden', 'A tiny static site generator', '2', '1', 'ok'], ['heartwood', 'The Radicle protocol and stack', '31', '12', 'ok'], ['radicle-explorer', 'Web app for Radicle', '14', '5', 'ok'], ['demo-lantern', 'Lights for a small stage', '0', '0', 'warn']].map(([n, d, i, pt, t]) => item(mark('folder', t === 'ok' ? 'primary' : 'tertiary', 'soft', 44), n, `${d}<span style="display:flex;gap:12px;align-items:center;font-size:13px;margin-top:2px">${ic('adjust', 16)}${i}${ic('merge', 16)}${pt}${t === 'ok' ? '' : badge('Only here', 'warn')}</span>`, chev, { h: 92, href: 'Repository' })))}`)}
      <button type="button" class="b shine" style="position:absolute;right:16px;bottom:114px;z-index:6;height:56px;padding:0 20px 0 16px;border:0;border-radius:16px;background:${v('primary')};color:${v('on-primary')};font:inherit;font-size:16px;font-weight:500;display:flex;align-items:center;gap:12px;box-shadow:var(--lift-3)">${ic('add', 24)}New</button>${bottomBar('Repositories')}`,
    { state: '{ rx: false }', vals: "rx: s.rx, flipRx: flip('rx')," }),

  phone('Repository', 'A repository', 'daily',
    { shows: 'One repository: its words, the four parts as tabs, and the README below.', try: 'Press Copy the id or a tab.', unbuilt: 'Works at this width today.' },
    `${topBar('demo-garden', { back: 'Repositories', acts: iconBtn('star', 'Favourite', { size: 48, is: 24, fill: 1 }) + iconBtn('more_vert', 'More actions', { size: 48, is: 24 }) })}
      ${page(`${lede('A tiny static site generator.')}${row(idc('rad:z3dem…Zr4L') + badge('Shared, 5 copies', 'ok', 'check'))}
        <nav aria-label="demo-garden" class="strip sect" style="display:flex;overflow-x:auto;margin:0 -16px;padding:0 8px;border-bottom:1px solid ${v('outline-variant')}">${['Code', 'Issues 2', 'Patches 1', 'Commits', 'People'].map((n, i) => `<a href="${i === 2 ? 'Patch' : 'Repository'}.dc.html"${i ? '' : ' aria-current="page"'}>${n}</a>`).join('')}</nav>
        ${row(btn('main', { kind: 'outlined', big: true, icon: 'account_tree' }) + mut('9f01aa2, 2 hours ago'))}
        ${lines([['folder', 'src'], ['folder', 'assets'], ['description', 'README.md'], ['description', 'site.toml']].map(([i, n]) => item(ic(i, 24, i === 'folder' ? 1 : 0, `color:${v(i === 'folder' ? 'primary' : 'on-surface-variant')}`), n, '', chev, { h: 56 })))}
        ${panel('README', `<p style="margin:0;font-size:15px;line-height:24px">demo-garden turns a folder of Markdown into a small website. Run it, open the page, and change a file to see it again.</p>`)}`)}${bottomBar('Repositories')}`),

  phone('Patch', 'A patch', 'daily',
    { shows: 'A patch with its talk, and the verdict as a sheet from the bottom.', try: 'Press Review.', unbuilt: 'Patches and reviews work at this width today. The sheet is new.' },
    `${topBar('Patch p1a2b3c', { back: 'Repository', acts: iconBtn('more_vert', 'More actions', { size: 48, is: 24 }) })}
      ${page(`<h2 style="margin:0;font-size:24px;line-height:32px;font-weight:500">Add the seeding policy screen</h2>${row(badge('Open', 'open', 'merge') + person('demo-bo') + mut('+64 -12'))}
        ${lines([['demo-bo', '2 days ago', 'This adds a screen that lists each policy with its scope, and lets you change it.'], ['demo-alice', 'Yesterday, asked for changes', 'The scope words are not explained anywhere.'], ['demo-chen', '3 hours ago, accepted', 'Reads well now. Tested on my node.']].map(([w, d, b]) => `<li style="padding:12px 16px;border-radius:4px;background:var(--row)">${row(person(w) + mut(d))}<p style="margin:8px 0 0;font-size:15px;line-height:22px">${b}</p></li>`))}`, { bar: false })}
      ${foot(row(btn('Merge', { kind: 'tonal', big: true, icon: 'merge', style: 'flex:1;min-height:56px;justify-content:center;' }) + btn('Review', { kind: 'filled', big: true, on: 'openSheet', style: 'flex:1;min-height:56px;justify-content:center;' }), { nowrap: true }))}
      ${sheet('sheet', 'Review revision 2', `${lines([act('check_circle', 'Accept'), act('edit_note', 'Ask for changes'), act('chat', 'Comment only')])}${field('Comment', '', { rows: 3 })}${big('Send review', { on: 'closeSheet' })}`, 'closeSheet', false)}`,
    { state: '{ sheet: false }', vals: 'sheet: s.sheet, openSheet: set({ sheet: true }), closeSheet: set({ sheet: false }),' }),

  phone('Look-Around', 'Look around', 'start',
    { shows: 'Public repositories without a host of your own. Reading only, and the page says so.', try: 'Press Connect.', unbuilt: 'The app can look around today. This shorter page is new.' },
    `${topBar('Look around', { back: 'Main' })}${page(`${note('visibility', 'You are reading a public node. To write, connect to your own host.', 'plain', btn('Connect', { kind: 'text', href: 'Add-Host.dc.html' }))}
      ${field('Search public repositories', '', { ph: 'Name, words or rad: id' })}
      ${lines([['heartwood', 'The Radicle protocol and stack', '412'], ['radicle-explorer', 'Web app for Radicle', '233'], ['rips', 'Improvement proposals', '198'], ['radicle-desktop', 'Desktop app for Radicle', '121']].map(([n, d, c]) => item(mark('folder', 'primary', 'soft', 44), n, `${d}<br>${c} copies`, chev, { h: 88, href: 'Repository' })))}`, { bar: false })}`),

  phone('Hosts', 'Hosts', 'start',
    { shows: 'The hosts this phone knows. One is in use. Each says whether you are signed in and whether the link is protected.', try: 'Press Add a host.', unbuilt: 'The desktop app has this page. Its "This computer" card is left out on phones.' },
    `${topBar('Hosts', { back: 'More', acts: iconBtn('refresh', 'Ask all hosts again', { size: 48, is: 24 }) })}${page(`
      ${panel('', `${row(mark('dns') + `<span style="flex:1;min-width:0"><strong style="display:block;font-size:18px;line-height:24px;font-weight:500">Office server</strong>${code('https://radicle.example.org')}</span>` + badge('In use', 'open', 'check'), { gap: 12, nowrap: true })}${help('Signed in as demo-alice. This phone stays signed in.')}${row(btn('Test', { big: true, icon: 'network_check' }) + btn('Edit', { kind: 'text', big: true }) + btn('Sign out', { kind: 'text', big: true }))}`)}
      ${panel('', `${row(mark('home', 'secondary', 'soft') + `<span style="flex:1;min-width:0"><strong style="display:block;font-size:18px;line-height:24px;font-weight:500">Home box</strong>${code('http://192.0.2.20:8080')}</span>`, { gap: 12, nowrap: true })}${note('lock_open', 'Plain http: the password crosses the network unprotected. Use it only on a network you trust.', 'warn')}${row(btn('Use this host', { big: true, icon: 'lan' }) + btn('Sign in', { kind: 'text', big: true }))}`)}
      ${btn('Add a host', { kind: 'filled', big: true, icon: 'add', href: 'Add-Host.dc.html', style: 'justify-content:center;min-height:56px;font-size:16px;' })}`)}${bottomBar('More')}`),

  phone('Add-Host', 'Add a host', 'start',
    { shows: 'The address of your host, tested before it is saved, then the sign-in as a sheet.', try: 'Press Test and add.', unbuilt: 'Adding and signing in exist on the desktop. Scanning a code is new.' },
    `${topBar('Add a host', { back: 'Main' })}${page(`${lede('A host is a computer that runs Material Radicle, such as the Docker host or the appliance.')}
      ${field('Address', 'radicle.example.org', { help: 'With the port if it has one, such as 192.0.2.20:8080' })}${field('Name', '', { ph: 'Office server', help: 'Only you see it' })}
      ${btn('Scan the code on the host page', { kind: 'tonal', big: true, icon: 'qr_code_scanner', style: 'justify-content:center;min-height:56px;' })}
      ${note('info', 'No host yet? Material Radicle Deploy on a computer makes one and shows its address.')}`, { bar: false })}${foot(big('Test and add', { on: 'openSheet', icon: 'network_check' }))}
      ${sheet('sheet', 'Sign in to Office server', `<div style="display:flex;gap:8px;align-items:center;font-size:14px;padding:0 8px">${ic('lock', 20, 1, 'color:var(--add)')}The host answered in 84 ms over https.</div>${field('User name', 'demo-alice', { auto: 'username' })}${field('Password', 'x'.repeat(14), { type: 'password', auto: 'current-password' })}${toggle('Stay signed in on this phone', 'stay', { on: 'flipStay', help: 'Kept in the phone’s own key store' })}${big('Sign in', { on: 'closeSheet' })}`, 'closeSheet', false)}`,
    { state: '{ sheet: false, stay: true }', vals: "sheet: s.sheet, stay: s.stay, flipStay: flip('stay'), openSheet: set({ sheet: true }), closeSheet: set({ sheet: false })," }),

  phone('Updates', 'Updates', 'daily',
    { shows: 'The phone cannot replace itself. The page says which version is newest and where to get it.', try: 'Press Get the new version.', unbuilt: 'Not built for phones yet.' },
    `${topBar('Updates', { back: 'More' })}${page(`<section style="padding:20px;border-radius:28px;background:${v('primary-container')};color:${v('on-primary-container')};display:grid;gap:8px"><p style="margin:0;font-size:28px;line-height:36px;font-weight:500">Version 0.1.12 is out</p><p style="margin:0;font-size:14px">You have 0.1.11. Your files in Storage stay where they are.</p></section>${big('Get the new version', { icon: 'download' })}
      ${panel('What is new', `<ul style="margin:0;padding-left:20px;font-size:15px;line-height:24px"><li>Storage opens large videos faster</li><li>Hosts can be added by scanning a code</li></ul>`)}`)}${bottomBar('More')}`),
];
