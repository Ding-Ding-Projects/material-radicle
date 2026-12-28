import { app, boardOnly, btn, chip, code, dialog, field, head, help, ic, iconBtn, iff, kbd, mut, note, p, panel, v } from '../lib.mjs';
import { SET_CSS } from '../settings-parts.mjs';

const LINE = `1px solid ${v('outline-variant')}`;
const sw = (label, key) => `<div style="display:flex;align-items:center;gap:12px;min-height:42px"><span style="flex:1;font-size:14px">${label}</span><button type="button" class="swt" role="switch" aria-label="${label}" aria-checked="{{ ${key}On }}" onClick="{{ ${key}Flip }}"><span class="sw" aria-hidden="true"></span></button></div>`;

/* ---------- Accessibility tools ---------- */
const PARAS = ['demo-garden turns a folder of plain text files into a small web site. It needs no database and no account.', 'Put your pages in the pages folder. Each file becomes one page, and its first line becomes the title.', 'Run the build command, then copy the result to any web server. The result is plain HTML and one style sheet.', 'To change the colours, edit theme.css. A dark theme is included and follows the system.'];
const KEYS = [['Search everything', 'Ctrl+Shift+F'], ['Next and previous tab', 'Left, Right'], ['Move a tab', 'Alt+Shift+Left, Right'], ['Close a tab', 'Ctrl+W'], ['Reopen a tab', 'Alt+Shift+T'], ['Close a menu or dialog', 'Esc']];
const menu = `<section aria-labelledby="att" class="amenu"><div style="display:flex;align-items:center;gap:8px;padding:8px 8px 8px 18px;border-bottom:${LINE}"><h2 id="att" style="flex:1;margin:0;font-size:16px;font-weight:600">Accessibility tools</h2>${iconBtn('close', 'Close accessibility tools', { on: 'closeMenu' })}</div>
<div style="padding:10px 18px 4px;display:grid;gap:2px">
<div style="display:flex;align-items:center;gap:4px;min-height:42px"><span style="flex:1;font-size:14px">Text size</span>${iconBtn('remove', 'Smaller text', { on: 'smaller' })}<span role="status" style="width:46px;text-align:center;font-variant-numeric:tabular-nums">{{ sizeText }}</span>${iconBtn('add', 'Larger text', { on: 'larger' })}</div>
${sw('More contrast', 'contrast')}${sw('Strong focus ring', 'ring')}${sw('Larger targets', 'big')}${sw('Reduce motion', 'calm')}</div>
<div style="margin:6px 18px 0;padding:12px 0;border-top:${LINE};display:grid;gap:10px"><h3 style="margin:0;font-size:14px;font-weight:600">Read this page aloud</h3>
${iff('voiced', `<div style="display:flex;align-items:center;gap:6px">${btn('{{ playText }}', { kind: 'filled', on: 'play' })}${iff('started', btn('Stop', { kind: 'text', on: 'stop' }), false)}<span role="status" style="flex:1;text-align:right;font-size:13px;color:${v('on-surface-variant')}">{{ readText }}</span></div>
<div style="display:flex;gap:10px;align-items:flex-end"><label style="flex:1;min-width:0;display:grid;gap:4px;font-size:13px;font-weight:600">Voice<select class="sin" value="{{ voice }}" onChange="{{ setVoice }}" style="width:100%"><option>Automatic</option><option>Sample voice 1</option><option>Sample voice 2</option></select></label><label style="flex:1;min-width:0;display:grid;gap:4px;font-size:13px;font-weight:600">Speed, {{ rate }}×<input class="rng" type="range" min="0.5" max="2" step="0.1" value="{{ rate }}" onInput="{{ setRate }}" onChange="{{ setRate }}" style="width:100%;height:38px"></label></div>`)}
${iff('mute', note('voice_over_off', 'This device has no reading voice. Add one in the system’s language settings, then open this menu again.', 'warn'), false)}
${help('Password fields and private keys are never read.')}</div>
<details style="margin:0 18px;border-top:${LINE}"><summary style="min-height:44px;display:flex;align-items:center;gap:8px;cursor:pointer;font-size:14px;font-weight:600">${ic('keyboard', 20)}Keyboard shortcuts</summary><dl style="margin:0 0 12px;display:grid;grid-template-columns:1fr auto;gap:8px 12px;font-size:13.5px;align-items:center">${KEYS.map(([a, b]) => `<dt>${a}</dt><dd style="margin:0">${kbd(b)}</dd>`).join('')}</dl></details>
<div style="padding:8px 12px 10px;border-top:${LINE};display:flex;flex-wrap:wrap;gap:4px;justify-content:space-between">${btn('Reset all', { kind: 'text', on: 'reset', aria: 'Reset all accessibility tools' })}${btn('Hide accessibility button…', { kind: 'text', on: 'askHide' })}</div></section>`;
const accessBtn = iff('shown', `<button type="button" aria-label="Accessibility tools" aria-expanded="{{ openText }}" onClick="{{ toggle }}" style="width:38px;height:38px;padding:0;border:0;border-radius:999px;background:${v('secondary-container')};color:${v('on-secondary-container')};display:grid;place-items:center">${ic('accessibility_new', 20)}</button>`);
const atCss = `${SET_CSS}
.amenu{position:absolute;z-index:12;top:48px;right:150px;width:360px;border-radius:22px;background:${v('surface-container-high')};box-shadow:0 12px 36px rgba(0,0,0,.28);transform-origin:80% 0;animation:drop .2s cubic-bezier(.2,0,0,1) backwards}
@keyframes drop{from{transform:translateY(-8px)}}@keyframes lift{from{transform:translateY(40px)}}
.amenu summary::-webkit-details-marker{display:none}
.mr:has([data-contrast="on"]){--md-sys-color-on-surface-variant:var(--md-sys-color-on-surface);--md-sys-color-outline-variant:var(--md-sys-color-outline);--md-sys-color-outline:var(--md-sys-color-on-surface)}
.mr:has([data-ring="on"]) :focus-visible{outline:4px solid ${v('on-surface')}!important;outline-offset:2px;box-shadow:0 0 0 2px ${v('surface')}!important}
.mr:has([data-big="on"]) :is(button,select,a.hit,summary){min-height:48px!important}
.para{margin:0;padding:6px 10px;border-radius:12px;border-left:4px solid transparent;font-size:15px;line-height:1.6;max-width:70ch;transition:background-color .2s}
.para[data-now="true"]{background:${v('secondary-container')};color:${v('on-secondary-container')};border-left-color:${v('primary')}}
@media (max-width:700px){.amenu{position:fixed;top:auto;bottom:0;left:0;right:0;width:auto;max-height:86vh;overflow-y:auto;border-radius:20px 20px 0 0;animation-name:lift}}`;

/* ---------- Motion ---------- */
// id, name, preview, length ms, delay, stagger, distance px, scale %, curve
const E = { Standard: [0.2, 0, 0, 1], Emphasized: [0.05, 0.7, 0.1, 1], Spring: [0.34, 1.56, 0.64, 1], Linear: [0, 0, 1, 1] };
const KINDS = [
  ['page', 'Page opening', 'card', 300, 0, 0, 16, 100, 'Emphasized'], ['list', 'List rows', 'list', 240, 0, 40, 12, 100, 'Standard'],
  ['cards', 'Cards', 'list', 260, 0, 60, 14, 98, 'Standard'], ['dialog', 'Dialogs', 'card', 220, 0, 0, 0, 92, 'Emphasized'],
  ['menu', 'Menus', 'card', 160, 0, 0, 6, 96, 'Standard'], ['sheet', 'Bottom sheets', 'card', 280, 0, 0, 90, 100, 'Emphasized'],
  ['tip', 'Tooltips', 'card', 120, 300, 0, 4, 100, 'Standard'], ['toast', 'Messages', 'card', 220, 0, 0, 24, 100, 'Emphasized'],
  ['switch', 'Switches', 'switch', 200, 0, 0, 24, 100, 'Spring'], ['tabs', 'Changing tab', 'switch', 200, 0, 0, 60, 100, 'Standard'],
  ['chart', 'Charts', 'chart', 700, 0, 0, 0, 100, 'Standard'], ['progress', 'Progress', 'progress', 1200, 0, 0, 0, 100, 'Linear'],
  ['pulse', 'Live marks', 'pulse', 1800, 0, 0, 0, 100, 'Standard'], ['hover', 'Hover lift', 'card', 140, 0, 0, 2, 100, 'Standard'],
  ['shine', 'Important button shine', 'shine', 3600, 0, 0, 0, 100, 'Standard'], ['result', 'Install result', 'card', 900, 0, 0, 40, 70, 'Spring'],
];
const slider = (id, label, min, max, step, unit) => iff(`has_${id}`, `<label style="display:grid;grid-template-columns:92px minmax(0,1fr) 62px;align-items:center;gap:10px;min-height:38px;font-size:14px">${label}<input class="rng" type="range" min="${min}" max="${max}" step="${step}" value="{{ ${id} }}" onInput="{{ set_${id} }}" onChange="{{ set_${id} }}" style="width:100%"><span style="text-align:right;font-variant-numeric:tabular-nums;font-size:13.5px">{{ ${id} }}${unit}</span></label>`);
const block = `<div style="width:190px;padding:14px;border:${LINE};border-radius:20px;background:${v('surface')};display:grid;gap:8px"><span style="height:10px;width:60%;border-radius:12px;background:${v('primary')}"></span><span style="height:8px;border-radius:12px;background:${v('outline-variant')}"></span><span style="height:8px;width:80%;border-radius:12px;background:${v('outline-variant')}"></span></div>`;
const demos = [
  ['card', `<div class="{{ pc }}">${block}</div>`],
  ['list', `<div style="display:grid;gap:6px;width:230px">${[0, 1, 2, 3].map((i) => `<div class="{{ pc }}" style="--i:${i};height:26px;border:${LINE};border-radius:12px;background:${v('surface')};display:flex;align-items:center;padding:0 10px"><span style="height:7px;width:${70 - i * 9}%;border-radius:12px;background:${v('outline-variant')}"></span></div>`).join('')}</div>`],
  ['switch', `<span class="{{ ps }}" style="width:64px;height:34px;border-radius:99px;background:${v('primary')};display:block;position:relative"><span style="position:absolute;top:5px;right:6px;width:24px;height:24px;border-radius:99px;background:${v('on-primary')}"></span></span>`],
  ['chart', `<svg class="{{ pl }}" viewBox="0 0 240 90" width="240" role="img" aria-label="Sample line"><path d="M4 74 L44 58 L84 64 L124 34 L164 44 L204 18 L236 24" fill="none" stroke="${v('primary')}" stroke-width="3" stroke-linecap="round" pathLength="1"></path></svg>`],
  ['progress', `<span style="display:block;width:240px;height:6px;border-radius:12px;background:${v('surface-container-highest')};overflow:hidden"><span class="pvbar" style="display:block;height:100%;width:40%;border-radius:12px;background:${v('primary')}"></span></span>`],
  ['pulse', `<span style="display:flex;align-items:center;gap:10px"><span class="pvdot" style="width:12px;height:12px;border-radius:99px;background:var(--add)"></span>Running</span>`],
  ['shine', btn('Open a patch', { kind: 'filled', on: 'replay' })],
];
const mCss = `${SET_CSS}
.stage{min-height:168px;display:grid;place-items:center;overflow:hidden;border-radius:14px;background:${v('surface-container-high')}}
.pvA{animation:pvA var(--d) var(--e) calc(var(--dl) + var(--i,0)*var(--st)) backwards}.pvB{animation:pvB var(--d) var(--e) calc(var(--dl) + var(--i,0)*var(--st)) backwards}
@keyframes pvA{from{opacity:0;transform:translateY(var(--y)) scale(var(--sc))}}@keyframes pvB{from{opacity:0;transform:translateY(var(--y)) scale(var(--sc))}}
.psA>span{animation:psA var(--d) var(--e) var(--dl) backwards}.psB>span{animation:psB var(--d) var(--e) var(--dl) backwards}
@keyframes psA{from{transform:translateX(calc(var(--y)*-1))}}@keyframes psB{from{transform:translateX(calc(var(--y)*-1))}}
.plA path,.plB path{stroke-dasharray:1}.plA path{animation:plA var(--d) var(--e) var(--dl) backwards}.plB path{animation:plB var(--d) var(--e) var(--dl) backwards}
@keyframes plA{from{stroke-dashoffset:1}}@keyframes plB{from{stroke-dashoffset:1}}
.pvbar{animation:pvbar var(--d) var(--e) infinite}@keyframes pvbar{from{transform:translateX(-110%)}to{transform:translateX(260%)}}
.pvdot{animation:pvdot var(--d) var(--e) infinite}@keyframes pvdot{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--add) 60%,transparent)}70%,100%{box-shadow:0 0 0 12px transparent}}
.stage .shine::after,.stage .shine::before{animation-duration:var(--d)!important;animation-timing-function:var(--e)!important}
.off .stage *,.off .stage *::before,.off .stage *::after{animation:none!important}
.klist{display:grid;gap:2px;width:264px;flex:none}
.klist button{min-height:38px;width:100%;padding:0 12px;border:0;border-radius:999px;background:transparent;color:${v('on-surface-variant')};font:inherit;font-size:14px;text-align:left;display:flex;align-items:center;gap:8px}
.klist button[aria-current="true"]{background:${v('secondary-container')};color:${v('on-secondary-container')};font-weight:650}
.kpick{display:none}
@media (max-width:700px){.klist{display:none}.kpick{display:grid}}`;

/* ---------- Install result ---------- */
const rCss = `.full{position:absolute;inset:0;z-index:20;display:grid;place-items:center;padding:32px 16px;background:${v('surface')};animation:rise .3s backwards}
.ring{position:relative;width:132px;height:132px;display:grid;place-items:center}
.ring::before,.ring::after{content:'';position:absolute;inset:0;border-radius:99px;border:3px solid var(--rc);opacity:0;animation:ripple 1.3s cubic-bezier(.05,.7,.1,1) .25s backwards}.ring::after{animation-delay:.5s}
@keyframes ripple{from{transform:scale(.7);opacity:.7}to{transform:scale(1.9);opacity:0}}
.disc{width:112px;height:112px;border-radius:99px;display:grid;place-items:center;background:var(--rc);animation:disc .7s cubic-bezier(.34,1.56,.64,1) backwards}
@keyframes disc{from{transform:scale(.2);opacity:0}}
.disc path{stroke-dasharray:1;animation:tick .45s cubic-bezier(.2,0,0,1) .45s backwards}@keyframes tick{from{stroke-dashoffset:1}}
.shake{animation:shake .5s cubic-bezier(.36,.07,.19,.97) .75s backwards}@keyframes shake{20%{transform:translateX(-9px)}40%{transform:translateX(8px)}60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}
.after{animation:rise .35s cubic-bezier(.05,.7,.1,1) .7s backwards}
@media (max-width:700px){.full{position:static;flex:1}.mr:has(.full) .mr-shell{display:none!important}}`;
const result = (kind, path, t, s, actions, extra = '') => `<div class="${kind === 'bad' ? 'shake' : ''}" style="display:grid;justify-items:center"><div class="ring" style="--rc:var(--${kind === 'bad' ? 'del' : 'add'})"><span class="disc"><svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="${v('surface')}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="${path}"></path></svg></span></div></div>
<div class="after" style="display:grid;justify-items:center;gap:12px;text-align:center"><h2 style="margin:0;font-size:26px;line-height:32px;font-weight:600">${t}</h2><p style="margin:0;font-size:15px;line-height:1.55;color:${v('on-surface-variant')}">${s}</p>${extra}<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:6px">${actions}</div></div>`;
const STEPS = ['Find Docker', 'Download the image', 'Start the container', 'Wait for the first answer'];

export default [
  {
    name: 'Accessibility-Tools', title: 'Accessibility tools', page: 'access-tools', css: atCss, min: 900,
    note: { shows: 'The accessibility button in the title bar and its menu, open over a page. The same button is on every page, on the sign-in page and in dialogs.', try: 'Change the text size and contrast and watch the page behind. Start reading, pause, and stop. Hide the button, then bring it back.', unbuilt: 'All of it, except text size and reduced motion, which are only in Settings today.' },
    state: "{ open: true, hidden: false, ask: false, size: 100, contrast: false, ring: false, big: false, calm: false, at: -1, playing: false, voice: 'Automatic', rate: 1, noVoice: false }",
    body: app({ nav: 'Repositories', tab: 'demo-garden', tabs: ['demo-garden'], access: accessBtn, over: `${iff('open', menu)}${iff('ask', dialog('Hide the accessibility button?', `${p('It goes away from the title bar on every page. What you set here stays on.')}${note('settings', 'To bring it back, open Settings, Focus and accessibility, and turn on Show accessibility button.', 'plain')}`, `<button type="button" onClick="{{ keep }}" ref="{{ focusMe }}" style="min-height:38px;padding:0 16px;border:1px solid ${v('outline')};border-radius:999px;background:transparent;color:${v('primary')};font:inherit;font-weight:600">Cancel</button>${btn('Hide the button', { on: 'hide' })}`), false)}` },
      `<div data-contrast="{{ contrastText }}" data-ring="{{ ringText }}" data-big="{{ bigText }}" style="display:flex;flex-direction:column;gap:16px;zoom:{{ zoom }}">${head('demo-garden', 'A tiny static site generator')}
<div style="max-width:760px">${panel('README.md', PARAS.map((t, i) => `<p class="para" data-now="{{ now${i} }}">${t}</p>`).join(''), { gap: 4 })}</div></div>
${iff('hidden', `<div style="max-width:760px">${note('visibility_off', 'The accessibility button is hidden. Settings, Focus and accessibility brings it back.', 'plain', btn('Show it again', { kind: 'text', on: 'unhide' }))}</div>`, false)}
<div style="max-width:760px">${boardOnly(chip('This device has voices', 'voiced', 'toVoice') + chip('No voice installed', 'mute', 'toMute'))}</div>`),
    vals: `open: s.open && !s.hidden, openText: String(s.open), shown: !s.hidden, hidden: s.hidden, toggle: flip('open'), closeMenu: set({ open: false }), ask: s.ask, askHide: set({ ask: true, open: false }), keep: set({ ask: false, open: true }), hide: set({ ask: false, hidden: true, open: false }), unhide: set({ hidden: false, open: true }), focusMe: (el) => el?.focus(),
      sizeText: s.size + '%', zoom: String(s.size / 100), smaller: () => this.setState({ size: Math.max(80, s.size - 10) }), larger: () => this.setState({ size: Math.min(160, s.size + 10) }),
      ...Object.fromEntries(['contrast', 'ring', 'big', 'calm'].flatMap((k) => [[k + 'On', String(s[k])], [k + 'Flip', flip(k)], [k + 'Text', s[k] ? 'on' : 'off']])),
      reset: () => { clearInterval(this.t); this.setState({ size: 100, contrast: false, ring: false, big: false, calm: false, at: -1, playing: false, voice: 'Automatic', rate: 1 }); },
      ...Object.fromEntries([0, 1, 2, 3].map((i) => ['now' + i, String(s.at === i)])),
      play: () => { clearInterval(this.t); if (s.playing) return this.setState({ playing: false }); this.setState({ playing: true, at: Math.max(0, s.at) }); this.t = setInterval(() => { const n = this.state.at + 1; if (n > 3) { clearInterval(this.t); this.setState({ at: -1, playing: false }); } else this.setState({ at: n }); }, 2200 / s.rate); },
      stop: () => { clearInterval(this.t); this.setState({ at: -1, playing: false }); }, started: s.at >= 0, playText: s.playing ? 'Pause' : s.at >= 0 ? 'Go on' : 'Read', readText: s.at < 0 ? '4 paragraphs' : (s.playing ? 'Reading ' : 'Paused at ') + (s.at + 1) + ' of 4',
      voice: s.voice, setVoice: (e) => this.setState({ voice: e.target.value }), rate: String(s.rate), setRate: (e) => this.setState({ rate: +e.target.value }), voiced: !s.noVoice, mute: s.noVoice, toVoice: set({ noVoice: false }), toMute: () => { clearInterval(this.t); this.setState({ noVoice: true, at: -1, playing: false, open: true }); },
      ...(s.calm ? { motionState: 'off' } : {}),`,
  },
  {
    name: 'Motion', title: 'Motion', page: 'access-tools', css: mCss, min: 900,
    note: { shows: 'Every kind of animation in the app, each with a preview and its own length, delay, distance and curve. Important button shine is one of them.', try: 'Choose Important button shine, then change its length. Choose List rows and press Spring. Switch the profile to Playful. Then switch on System asks for less motion.', unbuilt: 'All of it. Today there is one Motion choice and one speed for the whole app.' },
    state: `{ at: 'shine', all: true, speed: 1, profile: 'Standard', own: false, val: {}, n: 0, less: false, low: false, msg: '' }`,
    body: app({ nav: 'Settings' }, `${head('Motion', 'Settings, Change the look. Saved on this device.', `${btn('Import', { kind: 'text', on: 'doImport' })}${btn('Export', { kind: 'text', on: 'doExport' })}${btn('Reset all', { kind: 'outlined', on: 'resetAll', offIf: 'untouched' })}`)}
<div role="status">${iff('less', note('motion_photos_off', '{{ lessText }}', 'warn', btn('Open Settings', { kind: 'text', href: 'Settings.dc.html' })), false)}${iff('said', note('info', '{{ msg }}', 'plain'), false)}</div>
<section aria-label="All motion" style="border:${LINE};border-radius:20px;background:${v('surface-container-low')};padding:10px 16px;display:flex;flex-wrap:wrap;align-items:center;gap:10px 28px"><div style="display:flex;align-items:center;gap:10px"><strong style="font-weight:600">All motion</strong><button type="button" class="swt" role="switch" aria-label="All motion" aria-checked="{{ allOn }}" onClick="{{ flipAll }}"><span class="sw" aria-hidden="true"></span></button></div>
<label style="display:flex;align-items:center;gap:10px;font-size:14px">Speed<input class="rng" type="range" min="0.5" max="2" step="0.1" value="{{ speed }}" onInput="{{ setSpeed }}" onChange="{{ setSpeed }}"><span style="width:34px">{{ speed }}×</span></label>
<div role="group" aria-label="Profile" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span style="font-size:14px;margin-right:4px">Profile</span>${['Calm', 'Standard', 'Expressive', 'Playful'].map((n) => chip(n, `is${n}`, `to${n}`)).join('')}${iff('own', chip('My own', 'isOwn', 'toOwn'), false)}</div></section>
<label class="kpick" style="gap:4px;font-size:13px;font-weight:600">Animation<select class="sin" value="{{ at }}" onChange="{{ pickKind }}" style="width:100%">${KINDS.map(([id, n]) => `<option value="${id}">${n}</option>`).join('')}</select></label>
<div style="display:flex;gap:20px;align-items:flex-start"><nav class="klist" aria-label="Animations">${KINDS.map(([id, n]) => `<button type="button" aria-current="{{ k_${id} }}" onClick="{{ g_${id} }}"><span style="flex:1">${n}</span><span style="font-size:12.5px;font-variant-numeric:tabular-nums">{{ t_${id} }}</span></button>`).join('')}</nav>
<section aria-labelledby="mk" class="{{ offClass }}" style="flex:1 1 0;min-width:0;max-width:820px;border:${LINE};border-radius:20px;background:${v('surface-container-low')};padding:0 16px 16px;display:grid;gap:14px">
<div style="display:flex;align-items:center;gap:8px;min-height:52px;margin-bottom:-6px"><h2 id="mk" style="flex:1;margin:0;font-size:16px;font-weight:600">{{ name }}</h2>${iff('changed', btn('Undo', { kind: 'text', icon: 'undo', on: 'resetOne', aria: 'Undo the changes to this animation' }), false)}<button type="button" class="swt" role="switch" aria-label="Play this animation" aria-checked="{{ on }}" onClick="{{ flipOn }}"><span class="sw" aria-hidden="true"></span></button></div>
<div class="stage" style="--d:{{ dms }};--dl:{{ dlms }};--st:{{ stms }};--y:{{ ypx }};--sc:{{ sc }};--e:{{ curve }}">${demos.map(([k, h]) => iff(`show_${k}`, h, k === 'shine')).join('')}</div>
<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">${btn('Play again', { icon: 'replay', on: 'replay', offIf: 'still' })}${mut('{{ stageText }}')}</div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:8px 32px;align-items:start"><div>${slider('d', 'Length', 60, 5000, 20, ' ms')}${slider('dl', 'Delay', 0, 1000, 20, ' ms')}${slider('st', 'Row by row', 0, 200, 5, ' ms')}${slider('y', 'Distance', 0, 120, 2, ' px')}${slider('sz', 'Start size', 50, 100, 1, '%')}</div>
<div style="display:grid;gap:10px"><div role="group" aria-label="Curve" style="display:flex;flex-wrap:wrap;gap:6px">${Object.keys(E).map((n) => chip(n, `e${n}`, `p${n}`)).join('')}</div><div style="display:flex;gap:14px;align-items:center"><svg viewBox="-6 -40 132 172" width="112" role="img" aria-label="The curve: time to the right, distance up" style="flex:none"><path d="M0 120H120M0 120V0" stroke="${v('outline-variant')}" fill="none"></path><path d="{{ path }}" fill="none" stroke="${v('primary')}" stroke-width="3" stroke-linecap="round"></path></svg><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;flex:1">${['x1', 'y1', 'x2', 'y2'].map((n, i) => `<label style="display:grid;gap:2px;font-size:12.5px;font-weight:600">${n}<input class="sin" type="number" step="0.05" value="{{ c${i} }}" onChange="{{ s${i} }}" style="width:100%;padding:0 8px"></label>`).join('')}</div></div></div></div>
${help('{{ about }}')}</section></div>
<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">${btn('Save as my own profile', { on: 'saveOwn', offIf: 'untouched' })}${mut('{{ savedText }}')}</div>
${boardOnly(chip('System asks for less motion', 'lessOn', 'flipLess') + chip('Low stimulation', 'lowOn', 'flipLow') + chip('Import a broken file', false, 'badImport'))}`),
    vals: `...(() => {
const K = ${JSON.stringify(Object.fromEntries(KINDS.map(([id, name, demo, d, dl, st, y, sz, e]) => [id, { name, demo, d, dl, st, y, sz, e, c: E[e] }])))}, E = ${JSON.stringify(E)};
const F = { Calm: (k) => ({ ...k, d: k.d * 1.3, y: k.y * 0.4, sz: 100, c: E.Standard }), Standard: (k) => k, Expressive: (k) => ({ ...k, d: k.d * 1.15, y: k.y * 1.3, st: k.st * 1.2, c: k.demo === 'progress' ? k.c : E.Emphasized }), Playful: (k) => ({ ...k, d: k.d * 1.2, y: k.y * 1.6, sz: Math.max(50, k.sz - 8), c: k.demo === 'progress' || k.demo === 'shine' ? k.c : E.Spring }) };
const base = (id) => { const k = (F[s.profile] ?? F.Standard)(K[id]); return { ...k, d: Math.round(k.d / 20) * 20, y: Math.round(k.y / 2) * 2, st: Math.round(k.st / 5) * 5, on: true }; };
const get = (id) => ({ ...base(id), ...(s.val[id] ?? {}) }), k = get(s.at);
const put = (patch) => this.setState({ val: { ...this.state.val, [this.state.at]: { ...(this.state.val[this.state.at] ?? {}), ...patch } }, n: this.state.n + 1, msg: '' });
const less = s.less || s.low, still = less || !s.all || !k.on, l = s.n % 2 ? 'B' : 'A', o = {};
for (const id of Object.keys(K)) { const g = get(id); o['k_' + id] = String(id === s.at); o['g_' + id] = () => this.setState({ at: id, n: s.n + 1 }); o['t_' + id] = !s.all || less || !g.on ? 'Off' : g.d + ' ms'; }
for (const n of ['Calm', 'Standard', 'Expressive', 'Playful']) { o['is' + n] = s.profile === n; o['to' + n] = () => this.setState({ profile: n, val: {}, n: s.n + 1, msg: '' }); }
for (const n of Object.keys(E)) { o['e' + n] = E[n].join() === k.c.join(); o['p' + n] = () => put({ c: E[n] }); }
[0, 1, 2, 3].forEach((i) => { o['c' + i] = String(k.c[i]); o['s' + i] = (e) => { const x = Number(e.target.value); if (Number.isFinite(x)) put({ c: k.c.map((y, j) => j === i ? (i % 2 ? Math.max(-1, Math.min(2, x)) : Math.max(0, Math.min(1, x))) : y) }); }; });
for (const f of ['d', 'dl', 'st', 'y', 'sz']) { o[f] = String(k[f]); o['set_' + f] = (e) => put({ [f]: +e.target.value }); }
for (const d of ['card', 'list', 'switch', 'chart', 'progress', 'pulse', 'shine']) o['show_' + d] = k.demo === d;
const move = ['card', 'list'].includes(k.demo), [a, b, c, d] = k.c, sp = s.speed;
return { ...o, at: s.at, pickKind: (e) => this.setState({ at: e.target.value, n: s.n + 1 }), name: k.name, on: String(k.on), flipOn: () => put({ on: !k.on }), changed: !!s.val[s.at], resetOne: () => { const x = { ...s.val }; delete x[s.at]; this.setState({ val: x, n: s.n + 1 }); },
has_d: true, has_dl: !['progress', 'pulse', 'shine'].includes(k.demo), has_st: k.demo === 'list', has_y: move || k.demo === 'switch', has_sz: move,
dms: k.d / sp + 'ms', dlms: k.dl / sp + 'ms', stms: k.st / sp + 'ms', ypx: k.y + 'px', sc: String(k.sz / 100), curve: 'cubic-bezier(' + k.c.join() + ')', path: 'M0 120 C' + [a * 120, 120 - b * 120, c * 120, 120 - d * 120].join(' ') + ' 120 0',
pc: 'pv' + l, ps: 'ps' + l, pl: 'pl' + l, replay: () => this.setState({ n: this.state.n + 1 }), still, offClass: still ? 'off' : '', stageText: still ? (less ? 'Still, because less motion wins' : 'This is switched off') : ['progress', 'pulse', 'shine'].includes(k.demo) ? 'Repeats while it is on the screen' : 'Plays once each time',
about: k.demo === 'shine' ? 'Only the main button of a page has it: a glow that breathes and a light that crosses the button, then rests. It never plays on a disabled or a destructive button.' : k.demo === 'pulse' ? 'Marks something that is running now, such as the node or a job.' : 'Plays wherever ' + k.name.toLowerCase() + ' appear in the app.',
allOn: String(s.all), flipAll: flip('all'), speed: String(sp), setSpeed: (e) => this.setState({ speed: +e.target.value, n: s.n + 1 }), own: s.own, isOwn: s.profile === 'My own', toOwn: () => this.setState({ profile: 'My own', val: s.ownVal ?? {} }),
untouched: !Object.keys(s.val).length, saveOwn: () => this.setState({ own: true, ownVal: s.val, profile: 'My own', msg: 'Saved as My own.' }), savedText: Object.keys(s.val).length ? Object.keys(s.val).length + ' changed from ' + s.profile : 'Nothing changed from ' + s.profile,
resetAll: () => this.setState({ val: {}, profile: 'Standard', speed: 1, all: true, msg: 'Every animation is back to Standard.' }), doExport: () => this.setState({ msg: 'Saved material-radicle-motion.json.' }), doImport: () => this.setState({ val: { list: { d: 320, st: 60 }, menu: { d: 200 } }, msg: '2 animations loaded from the file.' }), badImport: () => this.setState({ msg: 'The file was not used: "list.length" is 90000, and the longest is 5000 ms. Nothing changed.' }), said: !!s.msg, msg: s.msg,
less, lessOn: s.less, lowOn: s.low, flipLess: flip('less'), flipLow: flip('low'), lessText: (s.low ? 'Low stimulation is on' : 'Your system asks for less motion') + ', so nothing here plays. What you set is kept for later.', ...(less || !s.all ? { motionState: 'off' } : {}) };
})(),`,
  },
  {
    name: 'Install-Result', title: 'Host started, or not', page: 'access-tools', css: rCss,
    note: { shows: 'The full window result of starting a host with Docker: the steps while it runs, then a tick or a cross. The first button is the next thing to do.', try: 'Press Start the host. Then choose Did not start above the button.', unbuilt: 'All of the animation. Today the result is a line in the page. With less motion the tick or cross is simply there.' },
    state: "{ at: 'ok', step: 0, bad: false }",
    body: app({ nav: 'Hosts', over: iff('full', `<div class="full"><div role="alertdialog" aria-modal="true" aria-label="{{ dialogName }}" style="width:min(520px,100%);display:grid;gap:26px">
${iff('busy', `<div style="display:grid;gap:14px"><h2 style="margin:0;font-size:22px;font-weight:600">Starting the host</h2>${STEPS.map((t, i) => `<div style="display:flex;align-items:center;gap:12px;min-height:32px;font-size:15px">${iff(`done${i}`, ic('check_circle', 22, 1, 'color:var(--add)'), false)}${iff(`now${i}`, ic('progress_activity', 22, 0, `color:${v('primary')};animation:spin 1.2s linear infinite`), false)}${iff(`next${i}`, ic('radio_button_unchecked', 22, 0, `color:${v('outline')}`), false)}<span>${t}</span></div>`).join('')}<div>${btn('Cancel', { kind: 'text', on: 'close' })}</div></div>`, false)}
${iff('ok', result('ok', 'M5 12.5 L10 17.5 L19.5 7.5', 'Your host is running', `It answers at ${code('http://192.0.2.20:8080')}. The first account registered owns it.`, `${btn('Create the owner account', { kind: 'filled', href: 'Create-Owner.dc.html' })}${btn('Later', { kind: 'text', on: 'close' })}`))}
${iff('failed', result('bad', 'M6.5 6.5 L17.5 17.5 M17.5 6.5 L6.5 17.5', 'The host did not start', 'Another program already uses port 8080. Nothing was changed on this computer.', `${btn('Use port 8081', { kind: 'filled', on: 'start' })}${btn('Copy the details', { kind: 'outlined', icon: 'content_copy' })}${btn('Close', { kind: 'text', on: 'close' })}`), false)}
</div></div>`) }, `${head('Start a host with Docker', 'One container, on this computer.')}${boardOnly(chip('Starts', 'good', 'toGood') + chip('Did not start', 'bad', 'toBad'))}
${panel('Ready to start', `${p(`The container gets port 8080 and keeps its data in a volume named ${code('material-radicle')}.`)}<div>${iff('page', btn('Start the host', { kind: 'filled', on: 'start' }), false)}</div>`)}`),
    vals: `full: s.at !== 'page', page: s.at === 'page', busy: s.at === 'busy', ok: s.at === 'ok', failed: s.at === 'failed', good: !s.bad, bad: s.bad, toGood: set({ bad: false, at: 'ok' }), toBad: set({ bad: true, at: 'failed' }), close: () => { clearTimeout(this.t); this.setState({ at: 'page' }); }, dialogName: s.at === 'busy' ? 'Starting the host' : s.at === 'ok' ? 'Your host is running' : 'The host did not start',
      start: () => { clearTimeout(this.t); const bad = s.bad && s.at !== 'failed', go = (n) => { if (n > (bad ? 2 : 3)) return this.setState({ at: bad ? 'failed' : 'ok' }); this.setState({ at: 'busy', step: n }); this.t = setTimeout(() => go(n + 1), 700); }; go(0); },
      ...Object.fromEntries([0, 1, 2, 3].flatMap((i) => [['done' + i, i < s.step], ['now' + i, i === s.step], ['next' + i, i > s.step]])),`,
  },
];
