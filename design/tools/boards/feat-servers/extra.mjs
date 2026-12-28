// Making a server one question at a time, and the settings of one add-on.
import { btn, check, code, facts, field, head, help, ic, iff, mut, note, p, panel, radio, row, split, v } from '../../lib.mjs';
import { crumb, num, pick, restart, live, setting, srvHead, stepper, sw, tools, ul, views } from './parts.mjs';

const STEPS = ['How you play', 'Version', 'Where it runs', 'Name and size', 'Who may join', 'Licence'];
const PLAY = [
  ['Just Minecraft', 'The game as Mojang makes it.', 'Vanilla'], ['With plugins', 'Homes, rights and protection. Players need nothing extra.', 'Paper'],
  ['With mods', 'New blocks and machines. Every player installs the same mods.', 'Fabric'], ['From phones and consoles', 'The Bedrock game, not Java.', 'Bedrock'],
];
const VER = [['1.21.11', 'Most plugins fit this one. Needs Java 21, already here.', '1.21.11'], ['26.3, the newest', 'Some plugins do not fit yet. Java 25 will be downloaded.', '26.3']];
const WHERE = [['This PC', 'On while this PC is on. 18 GB memory free.', 'This PC'], ['demo-box over SSH', 'Linux. Stays on when this PC sleeps. 6 GB memory free.', 'demo-box']];
const JOIN = [['Only players I add', 'The whitelist is on from the first start.', 'Whitelist'], ['Players I add, or who have a code', 'Someone who is turned away gets a code to approve themselves.', 'Whitelist and codes'], ['Anyone with the address', 'Fine at home. Not for a server open to the internet.', 'Anyone']];
const group = (key, aria, items) => `<div role="radiogroup" aria-label="${aria}" style="display:grid;gap:8px">${items.map(([t, d], i) => radio(t, d, `${key}${i}`, `to_${key}${i}`)).join('')}</div>`;
const vals = (key, items) => `${items.map((x, i) => `${key}${i}: s.${key} === ${i}, to_${key}${i}: set({ ${key}: ${i} }),`).join(' ')} ${key}Text: ${JSON.stringify(items.map((x) => x[2]))}[s.${key}],`;
const step = (i, title, text, body) => iff(`at${i}`, panel(title, `${help(text)}${body}`), i === 0);

const face = views([['ok', 'Known format'], ['bad', 'Broken file'], ['none', 'Unknown format']]);

export default [
  {
    name: 'Server-Guide', title: 'New server, step by step', page: 'mc-servers',
    note: { shows: 'The same choices as New server, one question at a time, with the answers so far beside it.', try: 'Press Next to the end, go back by pressing an answer, and tick the licence. Choose demo-box.', unbuilt: 'All of it. It has to fill in the same form as New server and start the same download.' },
    state: "{ at: 0, play: 1, vr: 0, wh: 0, jn: 0, name: 'demo-weekend', players: 10, eula: false }",
    css: '@media (max-width:700px){.mc-steps>li:not([data-now="true"]) .mc-t{display:none}.mc-steps>li:not([data-now="true"]){flex:0 0 auto!important}}.mc-steps>li[data-now="true"]>button{background:var(--md-sys-color-secondary-container)!important}',
    body: tools({ tab: 'New server' }, `${crumb(['Tools'], ['Minecraft servers', 'Server-List'], ['New server'])}${head('New server', 'Six questions. Nothing is downloaded before the last one.', btn('Show it as one form', { kind: 'text', icon: 'view_agenda', href: 'Server-Create.dc.html' }))}
<ol class="mc-steps" aria-label="Steps" style="list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px">${STEPS.map((t, i) => `<li data-now="{{ at${i} }}" style="flex:none"><button type="button" onClick="{{ jump${i} }}" aria-label="Step ${i + 1}: ${t}" aria-current="{{ cur${i} }}" style="min-height:36px;padding:0 12px 0 6px;border:1px solid ${v('outline-variant')};border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:13px;font-weight:600;display:flex;align-items:center;gap:8px"><span style="width:22px;height:22px;border-radius:999px;display:grid;place-items:center;background:${v('surface-container-highest')};font-size:12px">${iff(`past${i}`, ic('check', 16, 0, 'color:var(--add)'), false)}${iff(`ahead${i}`, `${i + 1}`)}</span><span class="mc-t">${t}</span></button></li>`).join('')}</ol>
${split(`${step(0, 'How do you want to play?', 'This decides which server program is used.', group('play', 'How do you want to play?', PLAY))}
${step(1, 'Which version?', 'Players need the same version. All 918 versions are under One form.', group('vr', 'Which version?', VER))}
${step(2, 'Where does it run?', 'Two more places are not ready: Docker on this PC is off, and demo-pi does not answer.', group('wh', 'Where does it run?', WHERE))}
${step(3, 'Name and size', 'The size sets how much memory the server gets. You can change it later.', `${field('Name', '', { bind: 'name', on: 'setName' })}<div style="display:grid;gap:6px;justify-items:start"><span style="font-size:13px;font-weight:600">Players at the same time</span>${stepper('Players at the same time', 'players', 'players', 56)}</div>${iff('tight', note('memory', 'demo-box has 6 GB free. For this many players the server needs more than that.', 'warn'), false)}`)}
${step(4, 'Who may join?', 'Friends outside your home also need a way in. You set that under Network later.', `${group('jn', 'Who may join?', JOIN)}${iff('open', note('warning', 'Without a whitelist, anyone who finds the address can come in and change your world.', 'warn'), false)}`)}
${step(5, 'Minecraft licence', 'Mojang asks everyone who runs a server to accept its licence. This app cannot accept it for you.', `<a href="#" class="hit" style="display:inline-flex;align-items:center;gap:6px;font-size:14px">Read the Minecraft EULA${ic('open_in_new', 16)}</a><label style="display:flex;gap:10px;align-items:center;min-height:44px;font-size:14px">${check('I have read and accept the Minecraft EULA', 'eula', 'flipEula')}I have read and accept it</label>`)}
<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">${btn('Back', { kind: 'outlined', icon: 'arrow_back', offIf: 'first', on: 'back' })}${iff('notLast', btn('Next', { kind: 'filled', icon: 'arrow_forward', offIf: 'noName', on: 'next' }))}${iff('last', btn('Download and create', { kind: 'filled', icon: 'download', offIf: 'noEula', on: 'done' }), false)}<span role="status" style="font-size:13px;color:${v('on-surface-variant')}">{{ why }}</span></div>`,
`${panel('Your answers', facts([['Kind', '{{ playText }}'], ['Version', '{{ version }}'], ['Runs on', '{{ whText }}'], ['Name', '{{ name }}'], ['Players', '{{ players }}'], ['Memory', '{{ mem }}'], ['Joining', '{{ joinText }}']]))}
${panel('You can stop here', help('Your answers are kept. New server opens at this question again.'))}`, { side: 300 })}`),
    vals: `${STEPS.map((x, i) => `at${i}: s.at === ${i}, cur${i}: s.at === ${i} ? 'step' : 'false', past${i}: s.at > ${i}, ahead${i}: s.at <= ${i}, jump${i}: () => { if (${i} <= this.state.at) this.setState({ at: ${i} }); },`).join(' ')}
      ${vals('play', PLAY)} ${vals('vr', VER)} ${vals('wh', WHERE)} ${vals('jn', JOIN)} ${num('players', 1, 100)} name: s.name, setName: (e) => this.setState({ name: e.target.value }), noName: s.at === 3 && !s.name.trim(), eula: s.eula, flipEula: flip('eula'), noEula: !s.eula,
      version: s.play === 3 ? 'Newest Bedrock' : ['1.21.11', '26.3'][s.vr], joinText: s.play === 3 && s.jn === 1 ? 'Whitelist, no codes on Bedrock' : ${JSON.stringify(JOIN.map((x) => x[2]))}[s.jn],
      mem: Math.min(16, Math.max(2, Math.ceil(2 + s.players / 8))) + ' GB', tight: s.wh === 1 && Math.ceil(2 + s.players / 8) > 6, open: s.jn === 2, first: s.at === 0, last: s.at === 5, notLast: s.at !== 5,
      back: () => this.setState({ at: Math.max(0, this.state.at - 1) }), next: () => this.setState({ at: Math.min(5, this.state.at + 1) }), done: () => { location.href = 'Server-Install.dc.html'; },
      why: s.at === 5 ? (s.eula ? 'Starts one download from the publisher.' : 'Read and accept the licence to go on.') : 'Question ' + (s.at + 1) + ' of 6',`,
  },
  {
    name: 'Addon-Settings', title: 'Add-on settings', page: 'mc-addons',
    note: { shows: 'The settings of one plugin with a proper control for each value, and what happens when the file is broken or its format is not known.', try: 'Change a number and undo it. Add and remove a start item. Go through the three states.', unbuilt: 'All of it. Each plugin and version needs its own checked description. Without one, only the last state is shown.' },
    state: "{ view: 'ok', homes: 3, wait: 5, money: false, safe: true, kit: ['Stone sword', 'Bread'], base: true, saved: false }",
    body: tools({ tab: 'demo-survival' }, `${face.chips}${srvHead('Add-ons', btn('Installed', { kind: 'text', icon: 'arrow_back', href: 'Server-Addons.dc.html' }))}
${iff('is_ok', split(`${panel('Homes and travel', ul([
      setting('Homes for each player', `${code('sethome-multiple.default')} Default 3`, stepper('Homes for each player', 'homes', 'homes', 56), live),
      setting('Wait before a teleport', `${code('teleport-delay')} Default 0. Moving stops it`, stepper('Wait before a teleport', 'wait', 'seconds', 56), live),
      setting('Only to safe places', `${code('teleport-safety')} Never into lava or a wall`, sw('Only to safe places', 'safe', 'flipSafe'), live),
    ]), { flush: true })}
${panel('Money and new players', ul([
      setting('Money and shops', 'Signs that buy and sell', sw('Money and shops', 'money', 'flipMoney'), restart),
      setting('First group', 'Read from LuckPerms', pick('First group', ['default', 'builder', 'guest'], 170), live),
    ]), { flush: true })}
${panel('Start items', `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><sc-for list="{{ items }}" as="x" hint-placeholder-count="2"><span style="display:inline-flex;align-items:center;gap:2px;padding-left:12px;border:1px solid ${v('outline-variant')};border-radius:12px;font-size:14px">{{ x.t }}<button type="button" aria-label="{{ x.a }}" onClick="{{ x.rm }}" style="width:36px;height:36px;border:0;background:transparent;color:inherit;display:grid;place-items:center">${ic('close', 16)}</button></span></sc-for>${iff('noKit', mut('New players start with nothing.'), false)}</div>${row(btn('Torch', { kind: 'outlined', icon: 'add', on: 'addTorch' }) + btn('Boat', { kind: 'outlined', icon: 'add', on: 'addBoat' }) + btn('Bread', { kind: 'outlined', icon: 'add', on: 'addBread' }))}`, { count: '{{ kitCount }}' })}
${iff('dirty', `<div role="status" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 8px 8px 16px;border-radius:20px;background:${v('secondary-container')};color:${v('on-secondary-container')};animation:rise .2s cubic-bezier(.2,0,0,1) both"><strong style="font-weight:600;font-size:14px;flex:1 1 160px">Not saved yet</strong>${btn('Undo', { kind: 'text', on: 'undo' })}${btn('Save', { kind: 'filled', on: 'save' })}</div>`, false)}${iff('saved', note('check_circle', 'Saved. EssentialsX read the file again without an error.', 'ok'), false)}`,
`${panel('This add-on', facts([['Name', 'EssentialsX'], ['Version', '2.21.2'], ['File', code('config.yml')], ['With a control', '118 of 126']]))}
${panel('Kept as they are', `${p('8 values have no control here. They stay in the file and are not changed.')}${row(btn('Show them', { kind: 'text', on: 'flipRest' }))}${iff('rest', `<ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.9"><li>${code('nickname-prefix')}</li><li>${code('ops-name-color')}</li><li>${code('custom-join-message')}</li></ul>${help('And 5 more.')}`, false)}`)}
${panel('Before each save', help('The old file is copied first, so you can go back to it from Backups.'))}`, { side: 300 }))}
${iff('is_bad', `${note('error', 'The settings file is broken at line 214, so EssentialsX is using its defaults. The manager will not write to a file it cannot read.', 'bad')}${split(panel('Line 212 to 215', `<pre style="margin:0;overflow-x:auto;font-family:'Google Sans Code',monospace;font-size:13px;line-height:1.7">212  teleport-delay: 5
213  teleport-safety: true
<span style="background:var(--del-bg);color:var(--del)">214    sethome-multiple:</span>
215    default: 3</pre>${p('Line 214 starts with two spaces too many.')}`), panel('What you can do', `${row(btn('Put back the copy from Monday', { kind: 'filled', on: 'to_ok' }))}${help('It was the last one that could be read. The broken file is kept beside it.')}${row(btn('Open the folder', { kind: 'text', icon: 'folder_open' }))}`), { side: 340 })}`, false)}
${iff('is_none', split(panel('DemoWelcome 1.2', `${p('This plugin came from a file you chose. The manager has no checked description of its settings, so it does not guess what they mean.')}${row(btn('Open the folder', { icon: 'folder_open' }))}`), panel('Still possible here', help('Turn it on or off, replace it with a newer file, back it up and remove it.')), { side: 340 }), false)}`),
    vals: `${face.vals} ${num('homes', 1, 100)} ${num('wait', 0, 60)} money: s.money, flipMoney: flip('money'), safe: s.safe, flipSafe: flip('safe'), rest: s.rest, flipRest: flip('rest'),
      items: s.kit.map((t, i) => ({ t, a: 'Remove ' + t, rm: () => this.setState({ kit: this.state.kit.filter((x, k) => k !== i), saved: false }) })), noKit: !s.kit.length, kitCount: s.kit.length + (s.kit.length === 1 ? ' item' : ' items'),
      ${['Torch', 'Boat', 'Bread'].map((t) => `add${t}: () => this.setState({ kit: this.state.kit.includes('${t}') ? this.state.kit : [...this.state.kit, '${t}'], saved: false }),`).join(' ')}
      ...(() => { const b = s.was || { homes: 3, wait: 5, money: false, safe: true, kit: ['Stone sword', 'Bread'] }; const now = { homes: s.homes, wait: s.wait, money: s.money, safe: s.safe, kit: s.kit }; const dirty = JSON.stringify(b) !== JSON.stringify(now); return { dirty, saved: s.saved && !dirty, undo: () => this.setState({ ...b }), save: () => this.setState({ was: now, saved: true }) }; })(),`,
  },
];
