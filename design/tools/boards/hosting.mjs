import { app, badge, bar, boardOnly, btn, chip, code, col, cols, dot, facts, field, head, help, ic, iff, kbd, li, list, more, mut, note, p, panel, plainFrame, pre, row, select, split, table, toggle, v } from '../lib.mjs';
const stepRow = (n, t, d, extra = '') => li(`<span aria-hidden="true" style="width:26px;height:26px;border-radius:999px;display:grid;place-items:center;font-size:13px;font-weight:700;background:${v('secondary-container')};color:${v('on-secondary-container')}">${n}</span><div style="flex:1 1 260px;min-width:0"><strong style="font-weight:600">${t}</strong><br>${mut(d)}</div>${extra}`, { h: 56 });
const open = note('lock_open', '<strong>A new host has no sign in until you create the owner account.</strong> Before that, anyone who can open the address can act with its Radicle identity. Keep port 8080 inside your own network.', 'warn');

export default [
  {
    name: 'Start-Docker', title: 'Start a host with Docker', page: 'hosting',
    note: { shows: 'Making the one command that starts a host, from a few choices, and waiting until it answers.', try: 'Change the name, port or restart choice and read the command change. Then press I ran it.', unbuilt: 'The command itself works today. The form that writes it and the page that waits for the host are new.' },
    state: "{ alias: 'garden-host', port: '8080', peer: '8776', restart: true, how: 'run', step: 0 }",
    body: app({ nav: 'Settings', tab: 'Start a host' }, `${head('Start a host with Docker', 'One container runs a Radicle node, its web service and this app. Works on Linux, macOS, Windows and a Raspberry Pi with Docker.')}
${split(`${panel('Your choices', `${row(field('Node name', '', { bind: 'alias', on: 'setAlias', help: 'Other people see this next to your work.' }) + field('App port', '', { bind: 'port', on: 'setPort', w: 120, help: 'You open this one.' }) + field('Peer port', '', { bind: 'peer', on: 'setPeer', w: 120, help: 'Other nodes use this one.' }), { align: 'flex-start', gap: 12 })}${iff('badPort', note('error', 'A port is a number from 1 to 65535, and the two must differ.', 'bad'), false)}${toggle('Start again after a restart', 'restart', { on: 'flipRestart', help: 'The host comes back by itself when the computer does.' })}`)}
${panel('Run this on the computer that will be the host', `<pre style="margin:0;padding:12px 14px;border-radius:12px;background:${v('surface-container-high')};font-family:'Google Sans Code',monospace;font-size:13px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere">{{ command }}</pre>${row(btn('Copy the command', { kind: 'filled', icon: 'content_copy', offIf: 'badPort' }) + btn('I ran it', { on: 'ran', offIf: 'badPort' }) + btn('Save as compose.yaml', { kind: 'text', icon: 'download' }))}`, { actions: chip('docker run', 'isRun', 'toRun') + chip('Compose file', 'isCompose', 'toCompose') })}
<div role="status">${iff('waiting', panel('Waiting for the host', `${list([['Answers on port {{ port }}', 'one'], ['Radicle identity made', 'two'], ['Node is running', 'three']].map(([t, k]) => li(`${iff(k, ic('check_circle', 20, 1, 'color:var(--add)'), false)}${iff(`${k}No`, ic('progress_activity', 20, 0, `color:${v('primary')};animation:spin 1.2s linear infinite`))}<span style="flex:1">${t}</span>`, { h: 44 })))}${iff('three', note('check_circle', 'The host is ready. Create the owner account now, before anyone else opens it.', 'ok', btn('Create the owner account', { kind: 'text', href: 'Create-Owner.dc.html' })), false)}`), false)}</div>${open}`,
`${panel('First: is Docker there?', `${pre('docker version')}${help('If that prints a version for both Client and Server, go on. If not, install Docker Desktop or Docker Engine first.')}`)}
${panel('What it keeps', facts([['Volume', code('radicle-home')], ['Holds', 'Your key, repositories and settings'], ['Update', 'Pull the image and start again. The volume stays.']]))}
${panel('If it does not answer', `${help('Port already used: choose another app port above.')}${help('Started, then stopped: read the log.')}${pre('docker logs material-radicle')}`)}`)}`),
    vals: `alias: s.alias, port: s.port, peer: s.peer, restart: s.restart, setAlias: (e) => this.setState({ alias: e.target.value.replace(/[^A-Za-z0-9._-]/g, '') }), setPort: (e) => this.setState({ port: e.target.value }), setPeer: (e) => this.setState({ peer: e.target.value }), flipRestart: flip('restart'),
      isRun: s.how === 'run', isCompose: s.how === 'compose', toRun: set({ how: 'run' }), toCompose: set({ how: 'compose' }),
      badPort: ![s.port, s.peer].every((x) => /^\\\\d+$/.test(x) && +x > 0 && +x < 65536) || s.port === s.peer,
      command: s.how === 'run' ? 'docker run -d --name material-radicle' + (s.restart ? ' --restart unless-stopped' : '') + ' -e RAD_ALIAS=' + (s.alias || 'material-radicle') + ' -p ' + s.port + ':8080 -p ' + s.peer + ':8776 -v radicle-home:/radicle ghcr.io/ding-ding-projects/material-radicle:latest'
        : ['services:', '  material-radicle:', '    image: ghcr.io/ding-ding-projects/material-radicle:latest', ...(s.restart ? ['    restart: unless-stopped'] : []), '    ports: ["' + s.port + ':8080", "' + s.peer + ':8776"]', '    environment: { RAD_ALIAS: ' + (s.alias || 'material-radicle') + ' }', '    volumes: [radicle-home:/radicle]', 'volumes:', '  radicle-home:'].join('\\\\n'),
      waiting: s.step > 0, one: s.step > 1, two: s.step > 2, three: s.step > 3, oneNo: s.step <= 1, twoNo: s.step <= 2, threeNo: s.step <= 3,
      ran: () => { clearTimeout(this.t); const go = (n) => { this.setState({ step: n }); if (n < 4) this.t = setTimeout(() => go(n + 1), 700); }; go(1); },`.replace(/\\\\\\\\/g, '\\\\').replace(/\\\\(d|n)/g, '\\$1'),
  },
  {
    name: 'Docker-Host', title: 'Docker host', page: 'hosting',
    note: { shows: 'A running host seen from the app: is it healthy, how to reach it, what it uses, and updating it.', try: 'Read the update steps before pressing. Open the log.', unbuilt: 'The host reports health to Docker today. This page, disk use, the log view and update notices are new. The app cannot replace its own container, so updating stays a command.' },
    body: app({ nav: 'Settings', tab: 'This host' }, `${head('garden-host', 'Docker host, running for 9 days', btn('Restart the node', { icon: 'restart_alt' }) + btn('Copy the update command', { kind: 'filled', icon: 'content_copy' }))}
${note('update', 'A newer image is out: 0.3.1, with 4 changes. Your repositories and key stay.', 'warn', btn('Read the changes', { kind: 'text' }))}
${split(`${panel('Parts', list([['Radicle node', 'Port 8776, 14 peers connected', 'Running 9 days'], ['Radicle web service', 'Port 8081, only inside the container', 'Answered in 6 ms'], ['Material Radicle', 'Port 8080', 'Answered in 3 ms']].map(([a, b, c]) => li(`${dot('ok', true)}<span style="flex:1 1 240px"><strong style="font-weight:600">${a}</strong><br>${mut(b)}</span>${mut(c)}`))), { flush: true })}
${panel('Update', `${pre('docker compose pull\ndocker compose up -d')}${help('Takes about a minute. The page reconnects by itself. If you started with docker run, stop and remove the container, then run your first command again: the volume keeps everything.')}`)}
${panel('Log', `${pre('09:40:11 INFO  service   Discovered 3 new routes\n09:40:12 INFO  fetch     demo-garden from z6Mkt67…v4N1, 1 ref\n09:41:30 WARN  peer      z6Mkw…9xQe closed the connection\n09:41:31 INFO  peer      Trying again in 30 s')}`, { actions: btn('Follow', { kind: 'text', icon: 'play_arrow' }) + btn('Copy', { kind: 'text' }) })}`,
`${panel('Addresses', facts([['App', '<a href="#">http://192.0.2.20:8080</a>'], ['Peers', code('192.0.2.20:8776')], ['Reachable from', 'Your network only']]))}
${panel('Room', `${bar(41)}${facts([['Used', '3.3 GB of 8 GB'], ['Repositories', '6, 2.4 GB'], ['Large files', '750 MB']])}`)}
${panel('Versions', facts([['App', '0.3.0'], ['Radicle', '1.10.3'], ['Git', '2.47.1']]))}
${panel('Back up', `${help('Saves the key, settings and repositories in one file. Keep it private: whoever has the key can act as you.')}${row(btn('Save a backup', { kind: 'outlined' }))}`)}`)}`),
  },
  {
    name: 'Appliance', title: 'Appliance', page: 'hosting',
    note: { shows: 'The ready made system image: which file for which machine, writing it, the first start, and the screen on the device.', try: 'Switch between a virtual machine and a USB drive.', unbuilt: 'The images and the console address exist. The status lines on the console and updating the image in place are new.' },
    state: "{ usb: false }",
    body: app({ nav: 'Settings', tab: 'Appliance' }, `${head('Appliance', 'A small Linux image that starts straight into a Radicle host. Nothing else to install.', btn('Download {{ file }}', { kind: 'filled', icon: 'download' }))}
${row(chip('Virtual machine', 'vm', 'toVm', { icon: 'computer' }) + chip('USB drive or disk', 'usb', 'toUsb', { icon: 'usb' }))}
${split(`${iff('vm', panel('Start it in a virtual machine', list([stepRow(1, 'Make a new 64-bit Linux machine', '2 processors, 2 GB memory, bridged network'), stepRow(2, 'Use the qcow2 file as its disk', 'QEMU, Proxmox and UTM read it. Convert it for others with qemu-img.'), stepRow(3, 'Start it and wait for the address', 'About 40 seconds on the first start')]), { flush: true }))}${iff('usb', panel('Write it to a drive', `<div style="padding:12px 16px">${note('warning', 'Writing erases everything on the drive. Check the name and size twice.', 'bad')}</div>${list([stepRow(1, 'Unpack the .img.zst file', 'zstd -d material-radicle.img.zst'), stepRow(2, 'Write it with an image writer', 'balenaEtcher, Raspberry Pi Imager or dd. At least 8 GB.'), stepRow(3, 'Start the computer from the drive', 'A PC with a 64-bit Intel or AMD processor')])}`, { flush: true }), false)}
${panel('What the screen on it shows', `<pre style="margin:0;padding:18px;border-radius:12px;background:#101014;color:#e6e6ee;font-family:'Google Sans Code',monospace;font-size:13px;line-height:1.6;overflow-x:auto">Material Radicle appliance

Open this address on any device on your network:

    http://192.0.2.31:8080

Radicle peers     port 8776      reachable
Owner account     none yet       open the address to create it
Version           0.3.0

login:</pre>${help('No address after two minutes means the network did not give it one. Check the cable, then restart it.')}`)}${open}`,
`${panel('Files', list([li(`<span style="flex:1">${code('material-radicle.qcow2')}</span>${mut('For virtual machines')}`), li(`<span style="flex:1">${code('material-radicle.img.zst')}</span>${mut('For drives')}`), li(`<span style="flex:1">${code('SHA256SUMS')}</span>${mut('To check them')}`)]), { flush: true })}
${panel('Check the file first', pre('sha256sum -c SHA256SUMS'))}
${panel('Update', help('Save a backup, write the new image, start it and restore the backup. Updating in place is not possible yet.'))}`)}`),
    vals: `vm: !s.usb, usb: s.usb, toVm: set({ usb: false }), toUsb: set({ usb: true }), file: s.usb ? 'the drive image' : 'the qcow2 image',`,
  },
  {
    name: 'Installer', title: 'Windows installer', page: 'hosting', min: 700,
    note: { shows: 'Installing on Windows: the warning Windows shows, the install, and the choice of where Radicle runs.', try: 'Go through the four states above the window.', unbuilt: 'The installer installs without questions and starts the app. The window with progress and the result is new. It has not been run on a real Windows PC yet.' },
    state: "{ at: 1 }",
    body: plainFrame(`<div style="width:min(620px,100%);display:grid;grid-template-columns:minmax(0,1fr);gap:16px">${boardOnly(['Before', 'Installing', 'Done', 'Failed'].map((t, i) => chip(t, `is${i}`, `to${i}`)).join(''))}<h1 style="margin:0;font-size:26px;font-weight:600">Install Material Radicle</h1>
${iff('is0', panel('Windows may warn you', `${p('This app is not signed, so Windows shows "Windows protected your PC". Check the file first. If the two lines match, choose More info, then Run anyway.')}${pre('Get-FileHash .\\MaterialRadicleSetup.exe\n7c0d…e41a  on the release page')}${help('It installs for your account only and does not ask for administrator rights.')}${row(btn('Install', { kind: 'filled', on: 'to1' }))}`), false)}
${iff('is1', panel('Installing version 0.3.0', `${bar(68)}${list([['Copied the app', 'check'], ['Making the Start menu entry', 'progress_activity'], ['Starting it once', 'radio_button_unchecked']].map(([t, i]) => li(`${ic(i, 20, i === 'check' ? 1 : 0, i === 'progress_activity' ? `color:${v('primary')};animation:spin 1.2s linear infinite` : '')}<span>${t}</span>`, { h: 44 })))}${mut('About 10 seconds left')}`))}
${iff('is2', panel('Installed', `${p('Find it in the Start menu. It checks for updates when it starts and asks before it installs one.')}${note('info', 'Radicle itself does not run on Windows yet. To change repositories, connect to a Docker host or an appliance. Reading public nodes works right away.')}${row(btn('Open Material Radicle', { kind: 'filled', href: 'Onboarding.dc.html' }) + btn('Start a host with Docker', { kind: 'text', href: 'Start-Docker.dc.html' }))}`), false)}
${iff('is3', panel('Not installed', `${note('error', 'The disk is full. The installer needs 480 MB and 210 MB is free.', 'bad')}${help('Nothing was left behind. Make room and start the installer again.')}${row(btn('Try again', { kind: 'filled', on: 'to1' }) + btn('Copy the log', { kind: 'text' }))}`), false)}
${panel('No installer wanted?', `${help('The portable exe is one file. Put it anywhere and open it. It does not update itself.')}${row(btn('Download the portable exe', { kind: 'outlined', icon: 'download' }))}`)}</div>`),
    vals: `${[0, 1, 2, 3].map((i) => `is${i}: s.at === ${i}, to${i}: set({ at: ${i} }),`).join(' ')}`,
  },
];
