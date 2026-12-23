// Machine tools: the overview, the step before Windows asks for permission, and how a task ends.
import { badge, bar, btn, code, col, dot, facts, help, ic, iff, li, list, mut, note, p, panel, pre, row, split, v } from '../lib.mjs';
import { GRID_CSS, gridHead, gridRow, LINE, okLine, steps, stepVals, suite, tools, two } from '../machine-parts.mjs';
import { states } from '../states.mjs';

export const pages = [['machine-tools', 'Machine tools'], ['virtual-disks', 'Virtual disks'], ['remote-pack', 'Pack on GitHub'], ['test-machines', 'Test machines'], ['installer-builder', 'Installer builder'], ['container-sites', 'Container site builder']];

const T = '40px minmax(0,1fr) 210px 96px';
const TOOLS = [
  ['hard_drive', 'Virtual disks', 'Make, attach, resize, convert and boot VHD and VHDX files', badge('Ready', 'ok'), 'Virtual-Disks'],
  ['inventory_2', 'Quick pack', 'Drop files, get one checked VHDX beside them', badge('Ready', 'ok'), 'Quick-Pack'],
  ['cloud_upload', 'Pack on GitHub', 'The same pack on a borrowed Windows runner', badge('Sign in first', 'warn'), 'Pack-Sign-In'],
  ['desktop_windows', 'Test machines', 'Throwaway Windows, Ubuntu and Debian machines', badge('Ready, with VMware', 'ok'), 'Test-Machines'],
  ['deployed_code', 'Installer builder', 'One project, every kind of Windows installer', badge('2 of 7 kits missing', 'warn'), 'Installer-Studio'],
  ['web', 'Container sites', 'Draw a site, then run it in a container', badge('Docker is not running', 'warn'), 'Site-Projects'],
];
const where = states([['here', 'This Windows PC'], ['web', 'In a browser'], ['other', 'Mac or Linux'], ['idle', 'Nothing running']]);
const ask = states([['before', 'Before'], ['wait', 'Windows is asking'], ['no', 'Said no'], ['late', 'No answer'], ['yes', 'Allowed']]);
const end = states([['done', 'Finished'], ['bad', 'Failed'], ['quiet', 'Take over is off']]);

const over = (body, tone) => `<div class="mr-over" role="${tone === 'bad' ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="ended" style="position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:24px 12px;background:${tone === 'bad' ? v('error-container') : v('primary-container')};color:${tone === 'bad' ? v('on-error-container') : v('on-primary-container')};animation:${tone === 'bad' ? 'slam' : 'pop'} .4s cubic-bezier(.2,0,0,1) both;overflow:hidden">${body}</div>`;
const rays = `<svg aria-hidden="true" viewBox="0 0 200 200" style="position:absolute;width:min(1100px,120%);left:50%;top:50%;translate:-50% -50%;opacity:.22;pointer-events:none">${Array.from({ length: 24 }, (_, i) => `<path pathLength="1" d="M100 100 L${(100 + 98 * Math.cos(i * Math.PI / 12)).toFixed(1)} ${(100 + 98 * Math.sin(i * Math.PI / 12)).toFixed(1)}" stroke="currentColor" stroke-width="${i % 2 ? .3 : .9}" stroke-dasharray=".5 1" stroke-dashoffset="-.45" style="animation:burst .9s ${(i % 6) * 40}ms cubic-bezier(.2,0,0,1) both"></path>`).join('')}</svg>`;

export default [
  {
    name: 'Machine-Tools', title: 'Machine tools', page: 'machine-tools', css: GRID_CSS,
    note: { shows: 'The way in to every Windows machine tool: whether each one can work on this PC, what is running now and what waits behind it.', try: 'Switch to "In a browser" and "Mac or Linux" to read what the app says there. Press Unqueue.', unbuilt: 'All of it. The Tools page, the checks on this PC and the shared queue do not exist yet.' },
    state: "{ st: 'here', q: true }",
    body: tools('Tools', `${suite('All tools', 'Machine tools', 'Disks, test machines, installers and container sites, made on this PC.', btn('Quick pack', { kind: 'filled', icon: 'inventory_2', href: 'Quick-Pack.dc.html' }))}
${where.chips}
${iff('is_web', note('web', 'These tools change this computer, so they run in the desktop app only. Here you can read what each one does.', 'warn', btn('Get the desktop app', { kind: 'text', href: 'Installer.dc.html' })), false)}
${iff('is_other', note('desktop_windows', 'These tools use parts of Windows that Mac and Linux do not have. Open the desktop app on Windows 10 or 11.', 'warn'), false)}
${split(`${panel('Tools', `${gridHead(T, ['', 'Tool', 'On this PC', ''])}${TOOLS.map(([i, n, d, s, f]) => gridRow(T, [ic(i, 22, 0, `color:${v('primary')}`), two(n, d), `${iff('canRun', s)}${iff('cannotRun', badge('Desktop app on Windows'), false)}`, iff('canRun', btn('Open', { kind: 'text', href: f }))], { h: 56 })).join('')}`, { flush: true })}
${iff('busy', panel('Running and waiting', list([
    li(`${ic('progress_activity', 20, 0, `color:${v('primary')};animation:spin 1.2s linear infinite`)}<span style="flex:1 1 240px;min-width:0">${two('Packing demo-photos', '2.6 of 4.2 GB, about 40 seconds left')}</span><span style="flex:0 1 160px;min-width:100px">${bar(62)}</span>${btn('Cancel', { kind: 'text' })}`, { h: 56 }),
    li(`${ic('schedule', 20)}<span style="flex:1 1 240px;min-width:0">${two('Build the demo-garden installer', '{{ queueText }}')}</span>${btn('{{ queueBtn }}', { kind: 'text', on: 'flipQ' })}`, { h: 56 }),
  ]), { flush: true, count: '1 running, {{ waiting }} waiting' }))}${iff('is_idle', panel('Running and waiting', help('Nothing is running. Long jobs show here and carry on while you use other pages.')), false)}`,
  `${panel('This PC', list([
    okLine('Windows 11 Pro', 'Build 26100'), okLine('Virtual disk service', 'Part of Windows. Hyper-V is not needed.'), okLine('VMware Workstation', '17.6, found'),
    li(`${ic('remove_circle', 20)}<span style="flex:1 1 160px;min-width:0">${two('VirtualBox', 'Not installed. Optional.')}</span>${btn('Get it', { kind: 'text', href: 'Machine-Host.dc.html' })}`, { h: 44 }),
    li(`${ic('warning', 20, 0, 'color:var(--warn)')}<span style="flex:1 1 160px;min-width:0">${two('Docker', 'Installed, not running')}</span>${btn('Start', { kind: 'text' })}`, { h: 44 }),
  ]), { flush: true, actions: btn('Check again', { kind: 'text' }) })}
${panel('Windows permission', help('Most work here needs none. When a step does, the app says so first and only you can answer Windows.'), { actions: btn('See how', { kind: 'text', href: 'Windows-Approval.dc.html' }) })}`)}`),
    vals: `${where.vals}
      canRun: s.st === 'here' || s.st === 'idle', cannotRun: s.st === 'web' || s.st === 'other', busy: s.st === 'here', flipQ: flip('q'), waiting: s.q ? 1 : 0, queueText: s.q ? 'Runs after Packing demo-photos. First in the queue.' : 'Not queued. Another build would share the same disk.', queueBtn: s.q ? 'Unqueue' : 'Queue',`,
  },
  {
    name: 'Windows-Approval', title: 'Before Windows asks', page: 'machine-tools',
    note: { shows: 'The step shown before anything that needs administrator permission: the exact command, why it needs it, what changes, and what happens after yes, no or no answer.', try: 'Go through all five states. The app never answers for you and never hides the prompt.', unbuilt: 'The whole step, the small helper that runs as administrator and the check of the result afterwards.' },
    state: "{ st: 'before' }",
    body: tools('Tools', `${suite('', 'Attach demo-photos.vhdx', 'Attaching a virtual disk needs administrator permission.', '', ['Virtual disks', 'Virtual-Disks'])}
${ask.chips}
${split(`${iff('is_before', panel('What will run', `${pre('Mount-DiskImage -ImagePath "D:\\demo\\demo-photos.vhdx" -Access ReadWrite', 'white-space:pre-wrap;overflow-wrap:anywhere')}${facts([['Changes', 'Windows gives the disk a drive letter'], ['Does not change', 'The files inside, other disks, any setting'], ['Asked', 'Once, for this step only']])}${row(btn('Continue', { kind: 'filled', icon: 'shield', on: 'to_wait' }) + btn('Not now', { kind: 'text' }))}`))}
${iff('is_wait', panel('Windows is asking you', `<div style="padding:18px;border:1px dashed ${v('outline')};border-radius:12px;display:flex;gap:14px;align-items:center">${ic('shield', 30, 0, `color:${v('primary')};animation:breathe 2.4s ease-in-out infinite`)}<div>${p('<strong>Look for the Windows prompt.</strong> It may be behind this window or flashing in the taskbar.')}${help('It names "Material Radicle disk helper". Only you can answer it.')}</div></div>${row(btn('Stop waiting', { kind: 'outlined', on: 'to_no' }) + mut('Waiting for 12 seconds. Stops after 2 minutes.'))}`), false)}
${iff('is_no', panel('Not attached', `${note('block', 'You chose No, so nothing ran and nothing changed.', 'plain')}${row(btn('Ask again', { kind: 'filled', icon: 'shield', on: 'to_wait' }) + btn('Copy the command', { kind: 'text', icon: 'content_copy' }))}`), false)}
${iff('is_late', panel('Not attached', `${note('timer_off', 'Nobody answered for 2 minutes. Nothing ran and nothing changed.', 'warn')}${row(btn('Ask again', { kind: 'filled', icon: 'shield', on: 'to_wait' }))}`), false)}
${iff('is_yes', panel('Attached as E:', `${note('check_circle', 'Checked after it ran: Windows lists the disk, and E: opens.', 'ok')}${facts([['Drive', 'E:, demo-photos, 40 GB'], ['Took', '1.8 seconds'], ['Done by', 'Storage module']])}${row(btn('Open E:', { kind: 'filled', icon: 'folder_open' }) + btn('Detach', { kind: 'text' }))}`), false)}`,
  `${panel('Never', list([['The app presses Yes for you'], ['A setting is changed so Windows stops asking'], ['One yes covers later steps'], ['A no is shown as done']].map(([t]) => li(`${ic('close', 18)}<span style="flex:1">${t}</span>`, { h: 40 }))), { flush: true })}`)}`),
    vals: ask.vals, css: '@keyframes breathe{50%{transform:scale(1.12);opacity:.7}}',
  },
  {
    name: 'Task-Result', title: 'How a big task ends', page: 'machine-tools', min: 720,
    note: { shows: 'What fills the window when an install, a machine or a deployment finishes or fails. Success leaves by itself. A failure stays until you close it.', try: 'Switch between Finished and Failed. Turn motion off: the same facts, no movement.', unbuilt: 'The full window ending. The app has small celebrations today, not these.' },
    state: "{ st: 'done' }", css: `@keyframes burst{from{stroke-dashoffset:.2;opacity:0}}@keyframes slam{0%{opacity:0;transform:scale(1.06)}45%{transform:scale(.992)}100%{transform:none}}@keyframes ring{from{transform:scale(.4) rotate(-40deg);opacity:0}}.big{position:relative;width:min(640px,100%);display:grid;gap:16px}.ends{position:absolute;left:0;right:0;bottom:12px;z-index:21;display:flex;justify-content:center;padding:0 12px}@media (max-width:700px){.ends{position:static}.mr-over{position:relative!important}}`,
    body: tools('Tools', `<h1 style="margin:0;font-size:26px;line-height:32px;font-weight:600">Machine tools</h1>${iff('is_quiet', panel('Last results', list([okLine('Installed demo-garden 0.3.0', 'Install test, exit code 0, 14 seconds', btn('Details', { kind: 'text' })), li(`${ic('error', 20, 1, 'color:var(--del)')}<span style="flex:1 1 200px">${two('demo-server did not finish', 'The media check failed at 12:04')}</span>${btn('Details', { kind: 'text' })}`)]), { flush: true }), false)}`, {
      over: `${iff('is_done', over(`${rays}<div class="big" style="justify-items:center;text-align:center"><span style="width:88px;height:88px;border-radius:999px;display:grid;place-items:center;background:${v('primary')};color:${v('on-primary')};animation:ring .6s cubic-bezier(.2,1.3,.4,1) both">${ic('check', 52)}</span><h2 id="ended" style="margin:0;font-size:34px;line-height:40px;font-weight:650">demo-garden 0.3.0 is installed</h2><p style="margin:0;font-size:15px;line-height:1.5">For you only, in your Programs folder. Exit code 0. It took 14 seconds.</p>${row(btn('Open it', { kind: 'filled' }) + btn('Close', { kind: 'outlined', style: 'color:inherit;border-color:currentColor;' }), { style: 'justify-content:center' })}<span style="font-size:13px">Closes by itself in 6 seconds. Esc closes it now.</span></div>`))}
${iff('is_bad', over(`<div class="big"><div style="display:flex;gap:16px;align-items:center"><span style="width:64px;height:64px;flex:none;border-radius:18px;display:grid;place-items:center;background:${v('error')};color:${v('on-error')};animation:ring .4s cubic-bezier(.2,1.3,.4,1) both">${ic('priority_high', 40)}</span><h2 id="ended" style="margin:0;font-size:30px;line-height:36px;font-weight:650">demo-garden was not installed</h2></div>
<div style="border-radius:12px;padding:14px 16px;background:${v('surface')};color:${v('on-surface')};display:grid;grid-template-columns:minmax(0,1fr);gap:12px">${facts([['Command', code('demo-garden-setup.exe /S /KEY=••••••')], ['Exit code', '2'], ['Took', '9 seconds']])}${pre('Copying demo-garden.exe\nERROR  The file is in use by demo-garden (4120)\nRolled back. Nothing was left behind.')}</div>
${row(btn('Close the app and try again', { kind: 'danger' }) + btn('Copy the log', { kind: 'outlined', style: 'color:inherit;border-color:currentColor;' }) + btn('Close', { kind: 'outlined', style: 'color:inherit;border-color:currentColor;' }))}<span style="font-size:13px">This stays until you close it.</span></div>`, 'bad'), false)}<div class="ends"><div style="background:${v('surface')};color:${v('on-surface')};border-radius:10px">${end.chips}</div></div>` }),
    vals: end.vals,
  },
];
