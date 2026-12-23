import { app, boardOnly, badge, bar, btn, chip, code, col, cols, dot, facts, field, head, help, iff, kbd, li, list, more, mut, note, p, panel, plainFrame, pre, radio, row, split, toggle, v } from '../lib.mjs';

const card = (inner, w = 480) => `<div style="width:min(${w}px,100%);display:flex;flex-direction:column;gap:18px;animation:rise .32s cubic-bezier(.2,0,0,1) both">${inner}</div>`;
const title = (t, s) => `<div><h1 style="margin:0;font-size:26px;line-height:32px;font-weight:600">${t}</h1><p style="margin:4px 0 0;font-size:14px;line-height:1.5;color:${v('on-surface-variant')}">${s}</p></div>`;

export default [
  {
    name: 'Create-Owner', title: 'Create the owner account', page: 'access', min: 720,
    note: { shows: 'The first visit to a host that has no accounts yet. Whoever fills this in owns the host.', try: 'Type a short password to see the rule under the field, then fix it. Use the eye button to show it.', unbuilt: 'All of it. The host has no accounts, password or token today, so anyone who can open its address can act with its identity. This board and Sign in are how that ends.' },
    state: "{ name: 'demo-alice', pass: 'garden', again: '', show: false, done: false }",
    body: plainFrame(card(`${title('Create the owner account', 'This host has no accounts yet. The owner can add people, change settings and use the Radicle identity on this host.')}
${panel('', `${field('Setup code', '4821-7730', { mono: true, help: `Shown once in the host's log. Find it with ${code('docker logs material-radicle')}.` })}
${field('Your name', '', { bind: 'name', on: 'setName', auto: 'username', help: 'Used to sign in here. It is not your Radicle alias.' })}
<div style="display:flex;gap:8px;align-items:flex-start">${iff('hidden', field('Password', '', { bind: 'pass', on: 'setPass', type: 'password', auto: 'new-password' }))}${iff('show', field('Password', '', { bind: 'pass', on: 'setPass', auto: 'new-password' }), false)}<div style="padding-top:22px">${btn('{{ showText }}', { kind: 'text', on: 'flipShow' })}</div></div>
<div style="display:flex;flex-direction:column;gap:6px">${bar(0, 'primary', 'strength')}<span role="status" style="font-size:13px;color:${v('on-surface-variant')}">{{ passText }}</span></div>
${field('Password again', '', { bind: 'again', on: 'setAgain', type: 'password', auto: 'new-password' })}
<span role="status" style="font-size:13px;min-height:18px;color:${v('error')}">{{ matchText }}</span>
${btn('Create the owner account', { kind: 'filled', full: true, offIf: 'blocked', on: 'create' })}
${iff('done', note('check_circle', 'Sample only: no account was made. On a real host you are now signed in.', 'ok'), false)}`)}
${help('Lost the password later? Run the reset command on the host itself. It cannot be reset from the browser.')}`), { right: mut('garden-host.example') }),
    vals: `name: s.name, pass: s.pass, again: s.again, show: s.show, hidden: !s.show, done: s.done,
      showText: s.show ? 'Hide' : 'Show', flipShow: flip('show'),
      setName: (e) => this.setState({ name: e.target.value, done: false }), setPass: (e) => this.setState({ pass: e.target.value, done: false }), setAgain: (e) => this.setState({ again: e.target.value, done: false }),
      strength: Math.min(100, Math.round(s.pass.length / 12 * 100)) + '%',
      passText: s.pass.length < 12 ? 'Use at least 12 characters. ' + (12 - s.pass.length) + ' more to go.' : 'Long enough.',
      matchText: s.again && s.again !== s.pass ? 'The two passwords are not the same.' : '',
      blocked: !s.name || s.pass.length < 12 || s.again !== s.pass,
      create: set({ done: true }),`,
  },
  {
    name: 'Sign-In', title: 'Sign in', page: 'access', min: 720,
    note: { shows: 'The sign in page of a shared host, with its three states: ready, wrong password and paused after too many tries.', try: 'Switch the state above the form.', unbuilt: 'All of it. The host has no sign in today. Passkeys need the host to be reached over HTTPS or localhost, so the button is hidden elsewhere.' },
    state: "{ at: 'ready' }",
    body: plainFrame(card(`${boardOnly(`${chip('Ready', 'ready', 'toReady')}${chip('Wrong password', 'wrong', 'toWrong')}${chip('Paused', 'paused', 'toPaused')}`)}
${title('Sign in', 'garden-host.example, run by demo-alice')}
${panel('', `${iff('wrong', note('error', 'That name and password do not match. 2 tries left before a pause.', 'bad'), false)}${iff('paused', note('schedule', 'Too many wrong tries. You can try again in 4 minutes, at 14:32.', 'warn'), false)}
${field('Name', 'demo-bo', { auto: 'username' })}
${field('Password', 'sample-password', { type: 'password', auto: 'current-password' })}
${toggle('Stay signed in on this device', true, { help: 'For 30 days. Leave this off on a shared computer.' })}
${btn('Sign in', { kind: 'filled', full: true, offIf: 'paused' })}
${btn('Use a passkey', { kind: 'outlined', full: true, icon: 'passkey', offIf: 'paused' })}`)}
${more('I have an access token instead', `${field('Access token', '', { type: 'password', help: 'From the host settings, or the token file the host wrote on its first start.' })}${row(btn('Continue with the token'))}`)}
${row(`<a href="Main.dc.html" style="min-height:44px;display:flex;align-items:center">Browse without signing in</a>${mut('Reading public repositories needs no account.')}`)}`), { right: mut('garden-host.example') }),
    vals: `ready: s.at === 'ready', wrong: s.at === 'wrong', paused: s.at === 'paused', toReady: set({ at: 'ready' }), toWrong: set({ at: 'wrong' }), toPaused: set({ at: 'paused' }),`,
  },
  {
    name: 'Connect-Host', title: 'Connect to a host', page: 'access',
    note: { shows: 'Pointing the app at a Radicle host: address, access token, the check that runs before saving, and the hosts already saved.', try: 'Press Check and watch the four steps. Then choose the host that refuses the token.', unbuilt: 'Settings has one address and a Test connection button. Access tokens do not exist on the host yet. Saved hosts and the step by step check are new.' },
    state: "{ step: 0, bad: false }",
    body: app({ nav: 'Settings' }, `${head('Connect to a host', 'A host runs Radicle for you and keeps the repositories. The app reads and changes them through it.')}
${boardOnly(chip('Token accepted', 'good', 'check') + chip('Token refused', 'bad', 'checkBad'))}
${split(panel('Host address', `${row(field('Address', 'http://192.0.2.20:8080', { mono: true, w: 320, help: 'The address the host shows, with the port.' }) + field('Access token', 'sample-token', { type: 'password', help: 'Needed to change anything. Reading works without it.' }), { align: 'flex-start', gap: 12 })}
${row(`${btn('Check and connect', { kind: 'filled', on: 'check' })}`)}
<div role="status">${iff('idle', help('The check does not change anything on the host.'))}${iff('checking', col([['Reach the address', 'Answered in 12 ms', 'a'], ['Read the node', 'Radicle 1.10.3, 6 repositories', 'b'], ['Check the token', '{{ tokenText }}', 'c']].map(([a, b, k]) => iff(k, `<div style="display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;min-height:32px;animation:rise .25s both">${iff(`${k}Ok`, dot('ok'))}${iff(`${k}Bad`, dot('bad'), false)}<strong style="font-weight:600">${a}</strong>${mut(b)}</div>`, false)).join('') + iff('finished', note('check_circle', 'Connected. This host is used from now on.', 'ok', btn('Open Home', { kind: 'text', href: 'Main.dc.html' })), false) + iff('refused', note('key_off', 'The host does not accept this token, so you can read but not change anything. Copy the token from the host again.', 'warn', btn('Read only', { kind: 'text' })), false), 4), false)}</div>`)
+ panel('Saved hosts', list([
  li(`${dot('ok', true)}<span style="flex:1 1 220px"><strong style="font-weight:600">This computer</strong><br>${code('http://127.0.0.1:8080')}</span>${badge('In use', 'open')}${mut('Can change things')}${btn('Edit', { kind: 'text' })}`),
  li(`${dot('ok')}<span style="flex:1 1 220px"><strong style="font-weight:600">Garden host</strong><br>${code('http://192.0.2.20:8080')}</span>${mut('Read only')}${btn('Use')}${btn('Edit', { kind: 'text' })}`),
  li(`${dot('bad')}<span style="flex:1 1 220px"><strong style="font-weight:600">Old appliance</strong><br>${code('http://192.0.2.31:8080')}</span>${mut('Last answered 9 days ago')}${btn('Try again')}${btn('Forget', { kind: 'text' })}`)]), { flush: true, count: '3' }),
panel('Where do I find these?', `${p('<strong>Docker host</strong><br>The address is the computer that runs the container, on port 8080. The token is in the container log on the first start.')}${pre('docker logs material-radicle')}${p('<strong>Appliance</strong><br>Both are on the screen connected to it.')}${p('<strong>Desktop app</strong><br>Nothing to do. It uses the computer it runs on.')}`)
+ panel('No host yet?', `${help('Start one on any computer that has Docker. It takes about two minutes.')}${row(btn('Start a host with Docker', { href: 'Start-Docker.dc.html' }))}`))}`),
    vals: `good: s.step > 0 && !s.bad, bad: s.bad, idle: s.step === 0, checking: s.step > 0, a: s.step >= 1, b: s.step >= 2, c: s.step >= 3, aOk: true, aBad: false, bOk: true, bBad: false, cOk: !s.bad, cBad: s.bad,
      tokenText: s.bad ? 'Refused' : 'Accepted, changes allowed', finished: s.step >= 3 && !s.bad, refused: s.step >= 3 && s.bad,
      check: () => { clearTimeout(this.t); const go = (n) => { this.setState({ step: n, bad: false }); if (n < 3) this.t = setTimeout(() => go(n + 1), 450); }; go(1); },
      checkBad: () => { clearTimeout(this.t); this.setState({ step: 3, bad: true }); },`,
  },
  {
    name: 'Onboarding', title: 'First run', page: 'access', min: 720,
    note: { shows: 'The four first run steps: what this is, where data comes from, look and language, and what to do next.', try: 'Go through it with Next and Back, or jump with the step names.', unbuilt: 'The four steps exist. The check of the chosen host inside step 2 and picking up at the step you left are new.' },
    state: "{ step: 1, src: 'demo', lang: 'en' }",
    body: plainFrame(card(`<ol aria-label="Setup steps" style="list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:4px">${['Welcome', 'Data', 'Look', 'Done'].map((n, i) => `<li>${chip(`${i + 1}. ${n}`, `on${i}`, `go${i}`)}</li>`).join('')}</ol>
${iff('on0', title('Welcome', 'Material Radicle shows code, issues and patches from the Radicle network. There is no central server: every repository is copied between the people who use it.') + panel('', list([['Read', 'Any public repository on a node you can reach.'], ['Change', 'Open issues and patches, review and push, with an identity on the host.'], ['Keep', 'Copies stay on your host and are shared again from there.']].map(([a, b]) => li(`<strong style="width:72px;font-weight:600">${a}</strong><span style="flex:1 1 220px">${b}</span>`))), { flush: true }), false)}
${iff('on1', title('Where should the data come from?', 'You can change this later in Settings, under Connection.') + `<div role="radiogroup" aria-label="Data source" style="display:flex;flex-direction:column;gap:8px">${radio('Sample data', 'Look around with made-up repositories. Nothing leaves this browser and nothing can break.', 'isDemo', 'toDemo')}${radio('A public Radicle node', 'Read real repositories from a public node. You cannot change anything there.', 'isPublic', 'toPublic', `<span style="display:block;margin-top:6px">${code('https://seed.example')}</span>`)}${radio('My own host', 'Read and change. Needs its address and your account there.', 'isHost', 'toHost')}</div>` + iff('isHost', row(btn('Connect to a host', { href: 'Connect-Host.dc.html' })), false))}
${iff('on2', title('Choose a look and a language', 'Everything here is in Settings too.') + panel('Colour', row(['#5b5bd6', '#006a6a', '#b3261e', '#386a20', '#0061a4', '#8b5000'].map((c, i) => `<button type="button" aria-label="Colour ${c}" aria-pressed="${i === 0}" style="width:48px;height:48px;padding:0;border:${i === 0 ? `3px solid ${v('on-surface')}` : `1px solid ${v('outline-variant')}`};border-radius:999px;background:transparent"><span style="display:block;width:32px;height:32px;margin:auto;border-radius:999px;background:${c}"></span></button>`).join(''))) + panel('Language', row(chip('English', 'isEn', 'toEn') + chip('廣東話', 'isYue', 'toYue') + chip('Both', 'isBoth', 'toBoth'))), false)}
${iff('on3', title('All set', 'Start with one of these. They stay on Home until you hide them.') + panel('', list([['Open the sample repository', 'Source'], ['Look up a repository by its id', 'Command-Palette'], ['Connect to a host', 'Connect-Host']].map(([t, h]) => li(`<a href="${h}.dc.html" style="flex:1;min-height:44px;display:flex;align-items:center">${t}</a>`))), { flush: true }), false)}
<div style="display:flex;gap:8px;align-items:center">${iff('canBack', btn('Back', { kind: 'outlined', on: 'back' }))}<span style="flex:1"></span>${iff('notLast', btn('Skip setup', { kind: 'text', href: 'Main.dc.html' }))}${iff('notLast', btn('Next', { kind: 'filled', on: 'next' }))}${iff('on3', btn('Open Home', { kind: 'filled', href: 'Main.dc.html' }), false)}</div>`, 560), { right: mut('Setup') }),
    vals: `${[0, 1, 2, 3].map((i) => `on${i}: s.step === ${i}, go${i}: set({ step: ${i} }),`).join(' ')}
      canBack: s.step > 0, notLast: s.step < 3, back: () => this.setState({ step: s.step - 1 }), next: () => this.setState({ step: s.step + 1 }),
      isDemo: s.src === 'demo', isPublic: s.src === 'public', isHost: s.src === 'host', toDemo: set({ src: 'demo' }), toPublic: set({ src: 'public' }), toHost: set({ src: 'host' }),
      isEn: s.lang === 'en', isYue: s.lang === 'yue', isBoth: s.lang === 'both', toEn: set({ lang: 'en' }), toYue: set({ lang: 'yue' }), toBoth: set({ lang: 'both' }),`,
  },
];
