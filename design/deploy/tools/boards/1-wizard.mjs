import { app, wizard, foot, btn, badge, group, box, radio, field, select, grid, row, col, code, mut, p, help, h2, facts, note, pre, iff, route, ic, line, checkbox, v, LINE } from '../lib.mjs';

const REPO = 'ghcr.io/ding-ding-projects/material-radicle';
// id, group, icon, name, what it makes, state words, tone, icon
const T = [
  ['docker', 'This computer', 'deployed_code', 'Docker', 'A container that starts with Docker', 'Ready', 'ok', 'check'],
  ['vmware', 'This computer', 'desktop_windows', 'VMware Workstation', 'A virtual machine from the appliance disk', 'Ready', 'ok', 'check'],
  ['vbox', 'This computer', 'view_in_ar', 'VirtualBox', 'A virtual machine from the appliance disk', 'Not installed', 'plain', 'download'],
  ['ssh', 'Another machine', 'terminal', 'Docker over SSH', 'A container on a Linux server you can reach', 'Needs an address', 'plain', 'edit'],
  ['usb', 'Another machine', 'usb', 'USB drive for a PC', 'A drive that boots any 64-bit PC into the host', 'Needs a drive', 'plain', 'usb'],
  ['pi', 'Another machine', 'memory', 'Raspberry Pi', 'An SD card for a Pi 4 or Pi 5', 'Needs a card', 'plain', 'sd_card'],
  ['aws', 'Cloud', 'cloud', 'Amazon Web Services', 'A small server in your own account', 'Costs money', 'warn', 'payments'],
];
const targetRow = ([id, , icon, name, desc, state, tone, si]) => `<label class="opt tight" style="display:flex;align-items:center;gap:12px;min-height:56px;padding:6px 14px;border-bottom:${LINE};background:${v('surface')}"><input type="radio" name="target" checked="{{ on.${id} }}" onChange="{{ pick.${id} }}">${ic(icon, 22, `color:${v('on-surface-variant')}`)}<span style="flex:1;min-width:0;line-height:20px"><span style="font-weight:600">${name}</span><span class="short" style="display:block;font-size:13px;line-height:18px;color:${v('on-surface-variant')}">${desc}</span></span>${badge(state, tone, si)}</label>`;
const groups = ['This computer', 'Another machine', 'Cloud'];
export const targetBody = groups.map((g) => `<fieldset style="border:0;margin:0;padding:0;min-width:0;display:flex;flex-direction:column;gap:6px"><legend style="padding:0 0 6px;font-size:13px;font-weight:600;color:${v('on-surface-variant')}">${g}</legend>${box(T.filter((t) => t[1] === g).map(targetRow).join(''))}</fieldset>`).join('');
export const targetVals = `
on: Object.fromEntries(['docker','vmware','vbox','ssh','usb','pi','aws'].map((k) => [k, s.t === k])),
pick: Object.fromEntries(['docker','vmware','vbox','ssh','usb','pi','aws'].map((k) => [k, set({ t: k })])),
d: ({
docker: { href: 'Docker-Options.dc.html', name: 'Docker', go: 'Continue with Docker', makes: 'One container and one data volume', where: 'This computer', open: 'An address on this computer or your network', need: 'Docker Desktop is running, version 27.4.0.', time: 'Downloads about 300 MB the first time.' },
vmware: { href: 'VM-Options.dc.html', name: 'VMware Workstation', go: 'Continue with VMware', makes: 'One virtual machine with a 12 GB disk', where: 'This computer', open: 'An address on your network', need: 'VMware Workstation 17 was found.', time: 'Downloads 452 MB and unpacks it to a 12 GB disk.' },
vbox: { href: 'VM-Options.dc.html', name: 'VirtualBox', go: 'Set up VirtualBox', makes: 'One virtual machine with a 12 GB disk', where: 'This computer', open: 'An address on your network', need: 'VirtualBox is not installed. The next screen helps you install it.', time: 'Downloads 452 MB and unpacks it to a 12 GB disk.' },
ssh: { href: 'SSH-Options.dc.html', name: 'Docker over SSH', go: 'Continue with SSH', makes: 'One container and one data volume', where: 'A server you name next', open: 'An address on that server', need: 'You need an SSH key that can use Docker on the server.', time: 'The server downloads about 300 MB the first time.' },
usb: { href: 'USB-Drive.dc.html', name: 'USB drive for a PC', go: 'Continue with USB', makes: 'A bootable drive', where: 'Any 64-bit PC with a network cable', open: 'The address shown on its screen', need: 'A USB drive of 16 GB or more. Everything on it is erased.', time: 'Downloads 452 MB, then writes 12.9 GB.' },
pi: { href: 'Raspberry-Pi.dc.html', name: 'Raspberry Pi', go: 'Continue with Raspberry Pi', makes: 'A bootable SD card', where: 'Raspberry Pi 4 or 5', open: 'A .local name or an address on your network', need: 'An SD card of 16 GB or more. Everything on it is erased.', time: 'The first start builds the host on the Pi and is slow.' },
aws: { href: 'AWS-Sign-In.dc.html', name: 'Amazon Web Services', go: 'Continue with AWS', makes: 'One server, one disk and one firewall group', where: 'Your AWS account', open: 'Only through a private tunnel, unless you choose otherwise', need: 'The AWS CLI is installed. You sign in on the next screen.', time: 'You see the price before anything is created.' },
})[s.t],
`;
export const targetSide = `${route([
  ['inventory_2', 'Makes', '{{ d.makes }}', ''],
  ['place', 'Runs on', '{{ d.where }}', ''],
  ['link', 'You open', '{{ d.open }}', '', 'todo'],
], { title: '{{ d.name }}' })}${col(`${h2('Before you continue')}${p('{{ d.need }}')}${help('{{ d.time }}')}`, 6)}`;
export const targetFoot = foot(btn('Cancel', { kind: 'text', href: 'Instances.dc.html' }), btn('{{ d.go }}', { kind: 'filled', href: '{{ d.href }}' }));

const exposure = (o = {}) => group('Who can open it', col(
  radio('who', 'Devices on my network', o.lan ?? `Phones and computers at home or work use ${code('http://192.0.2.20:8080')}.`, 'lan', 'pickLan')
  + radio('who', 'This computer only', o.local ?? `Other devices cannot connect. You use ${code('http://127.0.0.1:8080')}.`, 'only', 'pickOnly'), 8), { help: 'Neither choice opens your router. The internet cannot reach it.' });

const who = `lan: s.who === 'lan', only: s.who === 'only', pickLan: set({ who: 'lan' }), pickOnly: set({ who: 'only' }),`;

export const planBody = `${group('What will happen', box([
  ['1', 'Check Docker', 'Nothing is changed'],
  ['2', 'Download the image', `${code(REPO)} at ${code('63044ceffdac')}`],
  ['3', 'Create the data volume', code('demo-radicle-data')],
  ['4', 'Pre make the host account', `${code('swift')}, only the password hash goes into the volume`],
  ['5', 'Create and start the container', `${code('demo-radicle')}, web port 8080, peer port 8776`],
  ['6', 'Wait until the Radicle node answers', `${code('GET /api/v1/node')}, for up to 3 minutes`],
  ['7', 'Open the address from this computer', 'Done only when this check passes'],
].map(([n, a, b]) => line(`<span style="width:22px;flex:none;color:${v('on-surface-variant')};font-size:13px">${n}</span><span style="flex:1 1 210px;font-weight:600">${a}</span><span style="flex:1 1 260px;min-width:0;font-size:13px;line-height:19px;color:${v('on-surface-variant')}">${b}</span>`)).join('')))}
${group('Commands', iff('show', pre(`docker pull ${REPO}:63044ceffdac
docker volume create --label dev.materialradicle.instance=demo-7f3a demo-radicle-data
docker run --detach --name demo-radicle --restart unless-stopped
  --label dev.materialradicle.instance=demo-7f3a
  --publish 0.0.0.0:8080:8080 --publish 0.0.0.0:8776:8776
  --env RAD_ALIAS=demo-radicle --volume demo-radicle-data:/radicle
  ${REPO}:63044ceffdac`), false), { side: btn('{{ showLabel }}', { kind: 'text', icon: 'code', on: 'flipShow' }), help: 'The app runs these programs directly, without a shell.' })}
${group('If you change your mind', col(p('You can cancel at any step. The app then tells you what already exists and offers to remove it.') + help('It never touches containers, volumes or images it did not create.'), 2))}`;
export const planSide = route([
  ['inventory_2', 'Image', 'Published image', 'Commit 63044ceffdac'],
  ['database', 'Keeps data in', 'demo-radicle-data', 'Survives updates'],
  ['deployed_code', 'Runs on', 'Docker on this computer', 'Restarts with Docker'],
  ['link', 'You open', 'http://192.0.2.20:8080', 'Devices on my network', 'todo'],
]);
export const planFoot = foot(btn('Back', { kind: 'text', icon: 'arrow_back', href: 'Docker-Options.dc.html' }), btn('Deploy', { kind: 'filled', icon: 'play_arrow', href: 'Progress.dc.html' }));

export default [
  { name: 'Main', page: 'start', title: 'Choose a target', w: 1180, h: 760,
    note: { shows: 'Every place the app can deploy to, with what each one needs right now. The right side says what will be made and where you will open it.', try: 'Pick another target. The right side and the button follow it. Arrow keys move between targets.', unbuilt: 'The status words come from real checks. Until a check answers, show Checking, never Ready.' },
    state: `{ t: 'docker' }`, vals: targetVals,
    body: app({ nav: 'New deployment', top: wizard(0, 'Where should Material Radicle run?', ''), side: targetSide, foot: targetFoot }, targetBody).replace('gap:22px', 'gap:18px') },
  { name: 'Docker-Options', page: 'start', title: 'Options for Docker on this computer', w: 1180, h: 760,
    note: { shows: 'The few choices a Docker deployment needs. Defaults are filled in, so most people only read and continue.', try: 'Change who can open it, or type 80 as the web port. The address on the right follows.', unbuilt: 'Port checks against ports already in use, and building the image from the included source.' },
    state: `{ name: 'demo-radicle', port: '8080', who: 'lan', src: 'pub', acct: true, accName: 'swift', pw: 'correct horse battery', pw2: 'correct horse battery' }`,
    pre: `const n = Number(s.port); const okPort = /^[0-9]+$/.test(s.port) && n >= 1024 && n <= 65535; const okName = /^[a-z][a-z0-9-]{1,30}$/.test(s.name); const okAcct = !s.acct || (/^[A-Za-z0-9._-]{1,64}$/.test(s.accName) && s.pw.length >= 10 && s.pw === s.pw2);`,
    vals: `name: s.name, setName: type('name'), port: s.port, setPort: type('port'), ${who}
      pub: s.src === 'pub', own: s.src === 'own', pickPub: set({ src: 'pub' }), pickOwn: set({ src: 'own' }),
      bad: !okPort || !okName || !okAcct, badPort: !okPort, badName: !okName, okPort, okName: okName && okAcct,
      acct: s.acct, flipAcct: flip('acct'), accName: s.accName, setAccName: type('accName'), pw: s.pw, setPw: type('pw'), pw2: s.pw2, setPw2: type('pw2'),
      badAcct: !okAcct, accountText: s.acct ? 'Ready to sign in as ' + (s.accName || '...') : 'Made in the browser after deploy',
      url: okPort ? 'http://' + (s.who === 'lan' ? '192.0.2.20' : '127.0.0.1') + ':' + s.port : 'Choose a valid port',
      whoText: s.who === 'lan' ? 'Devices on my network' : 'This computer only', volume: okName ? s.name + '-data' : 'Choose a valid name', srcText: s.src === 'pub' ? 'Published image' : 'Built from the included source',`,
    body: app({ nav: 'New deployment', top: wizard(1, 'Docker on this computer', ''), side: route([
      ['inventory_2', 'Image', '{{ srcText }}', 'Commit 63044ceffdac'],
      ['database', 'Keeps data in', '{{ volume }}', 'Survives updates'],
      ['deployed_code', 'Runs on', 'Docker on this computer', 'Restarts with Docker'],
      ['person', 'Host account', '{{ accountText }}', 'Password is never saved'],
      ['link', 'You open', '{{ url }}', '{{ whoText }}', 'todo']]),
    foot: foot(btn('Back', { kind: 'text', icon: 'arrow_back', href: 'Main.dc.html' }), iff('okName', iff('okPort', btn('Review the plan', { kind: 'filled', href: 'Plan-Review.dc.html' }))) + iff('bad', btn('Review the plan', { off: true }), false)) },
    `${grid(`<div style="display:flex;flex-direction:column;gap:4px">${field('Name', '', { bind: 'name', on: 'setName', help: 'Used for the container and as the node alias.' })}${iff('badName', mut('Use 2 to 31 lower case letters, numbers or hyphens, starting with a letter.', 'color:var(--bad)'), false)}</div><div style="display:flex;flex-direction:column;gap:4px">${field('Web port', '', { bind: 'port', on: 'setPort', help: 'Peers use port 8776 as well.' })}${iff('badPort', mut('Use a number from 1024 to 65535.', 'color:var(--bad)'), false)}</div>`, 240)}
    ${exposure()}
    ${group('Image', col(radio('src', `Published image ${badge('Checked before it was published', 'ok', 'verified')}`, 'Downloaded from the GitHub container registry.', 'pub', 'pickPub') + radio('src', 'Build it from the included source', 'Uses the source that came with this app. Needs the internet for the base images.', 'own', 'pickOwn'), 8))}
    ${group('Host account', col(checkbox('Pre make the host account', 'Makes the sign-in account now, so the host is ready to sign in to when it starts. Leave it off to make it in the browser.', 'acct', 'flipAcct') + iff('acct', grid(field('Account name', '', { bind: 'accName', on: 'setAccName' }) + field('Password', '', { bind: 'pw', on: 'setPw', type: 'password', help: 'At least 10 characters. Not saved by this app.' }) + field('Password again', '', { bind: 'pw2', on: 'setPw2', type: 'password' }), 200)) + iff('badAcct', mut('Use a name of letters, numbers, dots, dashes or underscores, and the same password of 10 or more characters twice.', 'color:var(--bad)'), false), 8), { help: 'Only the password hash reaches the host. It is never on a command line or in a log.' })}`) },
  { name: 'SSH-Options', page: 'start', title: 'Docker over SSH, with host key confirmation', w: 1180, h: 760,
    note: { shows: 'Connecting to a server. The first time, you compare its fingerprint yourself. If a known fingerprint changes, the app stops.', try: 'Tick the box to unlock the button. Then set the Host key tweak to changed.', unbuilt: 'Password sign-in is left out on purpose. The app uses an SSH agent or a key file only.' },
    props: { hostKey: { editor: 'enum', default: 'new', options: ['new', 'changed'], section: 'State' } },
    state: `{ ok: false, key: 'agent' }`,
    vals: `isNew: (this.props.hostKey ?? 'new') === 'new', changed: this.props.hostKey === 'changed', ok: s.ok, notOk: !s.ok, flipOk: flip('ok'), agent: s.key === 'agent', file: s.key === 'file', pickAgent: set({ key: 'agent' }), pickFile: set({ key: 'file' }),`,
    body: app({ nav: 'New deployment', top: wizard(1, 'Docker over SSH', ''), side: route([
      ['lan', 'Server', '198.51.100.7', 'Signs in as deploy, port 22'],
      ['key', 'Its key', 'Not confirmed yet', 'You have not signed in yet', 'todo'],
      ['deployed_code', 'Runs on', 'Docker on the server', 'Checked after you confirm', 'todo'],
      ['link', 'You open', 'http://198.51.100.7:8080', 'Anyone who can reach that server', 'todo']]),
    foot: foot(btn('Back', { kind: 'text', icon: 'arrow_back', href: 'Main.dc.html' }), iff('isNew', iff('ok', btn('Trust this key and connect', { kind: 'filled', icon: 'lock_open', href: 'Plan-Review.dc.html' }), false) + iff('notOk', btn('Trust this key and connect', { off: true }))) + iff('changed', btn('Stop and go back', { kind: 'filled', href: 'Main.dc.html' }), false)) },
    `<div style="display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr) minmax(0,1fr);gap:12px">${field('Server', '198.51.100.7')}${field('User', 'deploy')}${field('Port', '22')}</div>
    ${group('Sign in with', grid(radio('key', 'Keys in the SSH agent', '2 keys are loaded.', 'agent', 'pickAgent') + radio('key', 'A key file', 'You choose the file. Its contents stay on this computer.', 'file', 'pickFile'), 240, 8))}
    ${iff('isNew', group('Is this your server?', col(`${p('This computer has not connected to 198.51.100.7 before. The server sent this fingerprint:')}
      ${pre('ED25519  SHA256:q7Wm2pXv9rT4sKf0Yb1NcZ8uLh3EoJd6GaVi5RwMtPk')}
      ${p('On the server itself, or in your provider&#39;s console, run this and compare every character:')}
      ${pre('ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub')}
      ${checkbox('The two fingerprints are the same', 'If they differ, stop. Something may be sitting between you and the server.', 'ok', 'flipOk')}`, 10)))}
    ${iff('changed', group('The server key has changed', col(`${note('gpp_bad', 'This is not the key you confirmed on 2 December 2026. Either the server was reinstalled, or something is answering in its place. The app will not connect.', 'bad')}
      ${facts([['Confirmed', code('SHA256:q7Wm2pXv9rT4sKf0Yb1NcZ8uLh3EoJd6GaVi5RwMtPk')], ['Sent now', code('SHA256:Zk8sB3nQe6Lx1VtHy4MgCo9Du7FwRi2PaTj0XrSvNmE')]])}
      ${p('If you reinstalled the server, forget the old key in Settings, then confirm the new one here.')}
      ${row(btn('Open Settings', { kind: 'outlined', href: 'Settings.dc.html' }))}`, 12)), false)}`) },
  { name: 'Plan-Review', page: 'start', title: 'Plan review', w: 1180, h: 760,
    note: { shows: 'Everything the app is about to do, in order, before it does any of it. One button starts it.', try: 'Show the commands. They are the exact programs and arguments, with any secret masked.', unbuilt: 'Commands must be drawn from the same plan object the runner uses, so the two can never differ.' },
    state: `{ show: false }`, vals: `show: s.show, flipShow: flip('show'), showLabel: s.show ? 'Hide commands' : 'Show commands',`,
    body: app({ nav: 'New deployment', top: wizard(2, 'Check the plan', 'Nothing has been created yet.'), side: planSide, foot: planFoot }, planBody) },
];
