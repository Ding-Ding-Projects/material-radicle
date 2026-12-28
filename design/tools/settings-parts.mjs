// The settings row and its data, shared by the wide, phone and quick add boards.
// Section and row names match SECTIONS and ITEMS in ui/src/views/settings-items.ts.
import { btn, esc, help, ic, iconBtn, iff, mut, v } from './lib.mjs';

const LINE = `1px solid ${v('outline-variant')}`;
const seg = (...o) => ({ k: 'seg', o });
const pick = (...o) => ({ k: 'pick', o });
const sw = { k: 'sw' };
const range = (min, max, step, unit = '') => ({ k: 'range', min, max, step, unit });
const text = (w = 280, mono) => ({ k: 'text', w, mono });
/** id, label, one line of help, full explanation, control, shipped value, value on this board */
const r = (id, l, h, x, c, d, now = d) => ({ id, l, h, x, c, d, now });

export const SECTIONS = [
  ['connection', 'Connect to a node', 'link', [
    r('api', 'Node address', 'Where the app reads repositories from', 'The app asks a radicle-httpd service at this address for repositories, issues and patches. Leave it empty to use the address of this page. A change is used as soon as the address is valid.', text(280, true), '', 'http://192.0.2.20:8080'),
    r('test', 'Check the connection', '{{ testText }}', 'Asks the node for its version. Nothing on the node changes.', { k: 'test' }, null),
    r('demo', 'Sample data', 'Made-up repositories to look around in', 'Shows sample repositories instead of a node. They are labelled everywhere, and actions on them are refused.', sw, 'Off', 'On'),
  ]],
  ['appearance', 'Change the look', 'palette', [
    r('look', 'Look', 'Plain uses your system’s own controls', 'Modern is Material 3 with motion. Plain keeps every feature, drops the custom styles and uses less memory.', seg('Modern', 'Plain'), 'Modern'),
    r('theme', 'Theme', 'Light, dark or the same as the system', 'System changes with your computer, for example at night. The other two stay as they are.', seg('System', 'Light', 'Dark'), 'System'),
    r('colour', 'Theme colour', 'Every colour is made from this one', 'Buttons, selected rows and links take their tones from it. Error, added and removed colours do not change, so a warning always looks like one.', { k: 'colour' }, '#0b6e63'),
    r('density', 'Density', 'How tightly rows are packed', 'Compact fits about a third more rows on the screen. Touch targets stay 48 px high on a phone.', seg('Comfortable', 'Compact'), 'Comfortable'),
    r('textSize', 'Text size', 'Everything grows with it', 'From 80% to 160%. The layout wraps, so nothing is cut off at the largest size.', range(80, 160, 10, '%'), '100', '110'),
    r('motion', 'Motion', 'Reduce stops every animation', 'System follows your computer’s own setting. Low stimulation, under Focus and accessibility, also stops motion and wins over Full.', seg('System', 'Reduce', 'Full'), 'System'),
    r('motionSpeed', 'Motion speed', 'Higher is quicker', 'Multiplies the length of every animation. It has no effect while motion is reduced.', range(0.5, 2, 0.1, '×'), '1'),
    r('motionEach', 'Each animation', 'Turn single animations on or off and set their length', 'Every kind has a preview, a length and a curve, including the shine on the main button.', { k: 'link', t: 'Open Motion', f: 'Motion' }, null),
  ]],
  ['language', 'Language', 'translate', [
    r('language', 'Language', 'English, Hong Kong Cantonese or both', 'Both shows English with Cantonese under it. Some page text is still English only, and those pages say so.', seg('English', '廣東話', 'Both'), 'English'),
    r('funnyEn', 'Playful English', '1 is serious, 5 is playful', 'Only the voice changes. Facts, numbers and warnings are the same at every level.', range(1, 5, 1), '5', '2'),
    r('funnyYue', 'Playful Cantonese', '1 is serious, 5 is playful', 'Only the voice changes. Facts, numbers and warnings are the same at every level.', range(1, 5, 1), '5'),
    r('dialogEmoji', 'Emoji in dialogs', 'One beside each dialog title', 'Never in buttons or labels, so screen readers and searches are not affected.', sw, 'On'),
    r('documentLabel', 'Say "Job Experience Document"', 'Instead of "Resume"', 'Changes only wording the app writes itself, never your files.', sw, 'On'),
  ]],
  ['wording', 'Use your own words', 'edit_note', [
    r('wording', 'Personal wording file', '{{ wordText }}', 'A JSON file of pairs: the app’s words and yours. Up to 256 KiB. You can also drop it anywhere on the window. It stays on this device and is never part of an export.', { k: 'file' }, null),
  ]],
  ['access', 'Focus and accessibility', 'accessibility_new', [
    r('contrast', 'More contrast', 'Darker text and stronger outlines', 'Raises text to at least 7 to 1 against its background and draws outlines in the text colour.', sw, 'Off'),
    r('ring', 'Strong focus ring', 'A thicker ring on the focused control', 'Draws a 4 px ring in two colours, so it shows on any background. For people who use the keyboard.', sw, 'Off'),
    r('targets', 'Larger targets', 'Every control is at least 48 px high', 'Phones always have this. Turn it on for a touch screen or an unsteady pointer.', sw, 'Off'),
    r('focus', 'Focus', 'Hide side panels on detail pages', 'The hidden panels stay one press away, behind a button at the top of the page.', sw, 'Off'),
    r('lowStim', 'Low stimulation', 'No motion and no sounds', 'Stops every animation and sound cue, whatever the other settings say.', sw, 'Off'),
    r('timeAware', 'Time awareness', 'Show the clock in the title bar', 'Shows the time and how long this page has been open. It never nags.', sw, 'Off', 'On'),
    r('oneThing', 'One thing at a time', 'Show only the active tab', 'The other tabs stay open and are in the tab menu.', sw, 'Off'),
    r('momentum', 'Momentum', 'Suggest the next step', 'After an action, one line says what usually comes next. Close it and it stays away for the day.', sw, 'Off'),
    r('accessBtn', 'Show accessibility button', 'In the title bar, on every page', 'Opens text size, contrast, motion and reading aloud from anywhere. This row always works, also when the button is hidden.', sw, 'On'),
  ]],
  ['sound', 'Sound and reading aloud', 'volume_up', [
    r('sounds', 'Action sounds', 'A short chime for done and failed', 'Results are always written on the screen as well, so nothing is lost with sounds off.', sw, 'On'),
    r('narration', 'Read events aloud', 'Finished and failed work, one at a time', 'Uses the voices on this device. Nothing is sent anywhere, and passwords are never read.', sw, 'Off', 'On'),
    r('voiceEn', 'English voice', 'From this device', 'Automatic takes the first English voice your system offers.', pick('Automatic', 'Sample voice 1', 'Sample voice 2'), 'Automatic'),
    r('voiceYue', 'Cantonese voice', 'From this device', 'Automatic takes the first Hong Kong voice. If your system has none, add one in its own language settings.', pick('Automatic', 'Sample voice 3'), 'Automatic'),
    r('rate', 'Reading speed', '1 is normal', 'From half speed to double.', range(0.5, 2, 0.1, '×'), '1'),
    r('pitch', 'Reading pitch', '1 is normal', 'Lower or higher than the voice’s own pitch.', range(0, 2, 0.1), '1'),
  ]],
  ['time', 'Time and dates', 'schedule', [
    r('zone', 'Time zone', 'Right now it is 14:28 there', 'Every time in the app is shown in this zone. Times from other people are converted, never relabelled.', pick('America/Toronto', 'This device’s zone', 'UTC', 'Asia/Hong_Kong', 'Europe/London', 'Asia/Tokyo'), 'America/Toronto'),
    r('clock', 'Clock', '14:28 or 2:28 pm', 'Used in lists, the log and notifications.', seg('24-hour', '12-hour'), '24-hour'),
  ]],
  ['schedules', 'Switch automatically', 'event_repeat', [{ id: 'schedules', l: 'Schedules', h: 'Change a setting at set times', full: true }]],
  ['school', 'School mode', 'school', [
    r('schoolName', 'Name of this mode', 'Shown in the title bar while it is on', 'For example the name of a class. Up to 40 characters.', text(220), 'School mode'),
    r('school', 'School mode', 'English only, serious wording, no surprises', 'Turning it on or off asks for a PIN. It is a convenience, not a security boundary: someone who can clear this browser’s data can remove it.', sw, 'Off'),
  ]],
  ['name', 'App name', 'badge', [
    r('appName', 'Name the app shows', 'Only on this device', 'Changes the title bar and window title. The installed app, its files and updates keep the shipped name.', text(220), 'Material Radicle'),
  ]],
  ['surprise', 'Dim sum surprise', 'redeem', [
    r('dimSum', 'Dim sum surprise', 'It cannot be turned off', 'Now and then, when the app starts, a dish says hello for a few seconds. School mode and Low stimulation keep it away.', { k: 'locked' }, 'On'),
  ]],
  ['data', 'Back up, restore and reset', 'database', [
    r('export', 'Save settings to a file', 'To move them or keep a copy', 'A JSON file without passwords and without your personal wording.', { k: 'act', t: 'Export', on: 'toastExport' }, null),
    r('import', 'Load settings from a file', 'Checked before anything changes', 'You see how many settings would change and which values are refused, then decide.', { k: 'act', t: 'Import', on: 'openImport' }, null),
    r('history', 'Save the history', 'What you did in this app', 'A JSON file of the actions on the History page.', { k: 'act', t: 'Export', on: 'toastExport' }, null),
    r('resetAll', 'Reset every setting', 'Tabs, favourites and School mode stay', 'Asks you to type a word and hold the button. Repositories and your account on the host are not touched.', { k: 'act', t: 'Reset…', on: 'openReset' }, null),
  ]],
].map(([id, t, icon, rows]) => ({ id, t, icon, rows }));
export const ROWS = SECTIONS.flatMap((s) => s.rows.map((x) => ({ ...x, sec: s.id })));
const COLOURS = ['#0b6e63', '#006a6a', '#b3261e', '#7d5260', '#386a20', '#8b5000', '#0061a4', '#6750a4'];

export const SET_CSS = `
.srow{display:grid;grid-template-columns:minmax(0,1fr) 38px auto 38px;align-items:center;gap:0 6px;min-height:56px;padding:6px 6px 6px 16px;border-top:${LINE}}
.srow:first-child{border-top:0}
.srow>.lab{grid-column:1}.srow>.und{grid-column:2}.srow>.ctl{grid-column:3;display:flex;justify-content:flex-end;align-items:center;gap:8px}.srow>.inf{grid-column:4}
.srow>.why{grid-column:1/-1;margin:4px 10px 8px 0;padding:10px 12px;border-radius:12px;background:${v('surface-container-high')};font-size:13px;line-height:1.5;animation:rise .2s cubic-bezier(.2,0,0,1) backwards}
.srow .und button{animation:pop .2s cubic-bezier(.2,0,0,1) backwards}
.seg{display:flex;border:1px solid ${v('outline')};border-radius:999px;padding:2px}
.seg button{min-height:32px;padding:0 14px;border:0;border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:13.5px;font-weight:500}
.sin{height:38px;padding:0 12px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};color:inherit;font:inherit;font-size:14px;max-width:100%;min-width:0}
.cols{display:flex;gap:2px}
.rng{width:180px;accent-color:${v('primary')};margin:0;min-width:0}
.snav button{width:100%;min-height:38px;padding:0 10px;border:0;border-radius:999px;background:transparent;color:${v('on-surface-variant')};font:inherit;font-size:14px;text-align:left;display:flex;align-items:center;gap:10px}
.snav button[aria-current="true"]{background:${v('secondary-container')};color:${v('on-secondary-container')};font-weight:650}
.spick{display:none;position:relative}
.swt{border:0;background:transparent;padding:6px 0;display:inline-flex;align-items:center;min-height:38px}
@media (max-width:700px){.sside{display:none!important}.spick{display:block}
.srow{grid-template-columns:minmax(0,1fr) auto auto auto;padding:8px 4px 8px 14px}
.srow>.ctl.wide{grid-column:1/-1;grid-row:2;justify-content:stretch;padding:4px 10px 4px 0}.srow>.ctl.wide>.seg,.srow>.ctl.wide>.sin,.srow>.ctl.wide>.rng{flex:1}
.cols{display:grid;grid-template-columns:repeat(4,48px);gap:4px}.cols button{width:48px!important;height:48px!important}.srow>.why{grid-row:3}.seg button{flex:1;padding:0 6px}.sfind{flex-basis:100%!important}}
`;

const wide = new Set(['seg', 'pick', 'range', 'text', 'colour', 'file']);
function control({ id, l, c }) {
  const a = esc(l);
  switch (c.k) {
    case 'sw': return `<button type="button" class="swt" role="switch" aria-label="${a}" aria-checked="{{ ${id}_on }}" onClick="{{ ${id}_flip }}"><span class="sw" aria-hidden="true"></span></button>`;
    case 'locked': return `<button type="button" class="swt" role="switch" aria-label="${a}" aria-checked="true" disabled="{{ true }}"><span class="sw" aria-hidden="true"></span></button>`;
    case 'seg': return `<div class="seg" role="group" aria-label="${a}">${c.o.map((o, i) => `<button type="button" aria-pressed="{{ ${id}_${i} }}" onClick="{{ ${id}_p${i} }}">${o}</button>`).join('')}</div>`;
    case 'pick': return `<select class="sin" aria-label="${a}" value="{{ ${id}_v }}" onChange="{{ ${id}_s }}" style="width:220px">${c.o.map((o) => `<option value="${esc(o)}">${o}</option>`).join('')}</select>`;
    case 'range': return `<input class="rng" type="range" aria-label="${a}" min="${c.min}" max="${c.max}" step="${c.step}" value="{{ ${id}_v }}" onInput="{{ ${id}_s }}" onChange="{{ ${id}_s }}"><span style="width:44px;text-align:right;font-size:13.5px;font-variant-numeric:tabular-nums">{{ ${id}_v }}${c.unit}</span>`;
    case 'text': return `<input class="sin" aria-label="${a}" value="{{ ${id}_v }}" onInput="{{ ${id}_s }}" onChange="{{ ${id}_s }}" style="width:${c.w}px;${c.mono ? "font-family:'Google Sans Code',monospace;font-size:13px" : ''}">`;
    case 'colour': return `<div role="group" class="cols" aria-label="${a}">${COLOURS.map((x, i) => `<button type="button" aria-label="Colour ${x}" aria-pressed="{{ colour_${i} }}" onClick="{{ colour_p${i} }}" style="width:34px;height:34px;min-width:34px;padding:0;border:0;border-radius:999px;background:transparent;display:grid;place-items:center"><span style="width:22px;height:22px;border-radius:999px;background:${x}"></span></button>`).join('')}</div>`;
    case 'link': return btn(c.t, { kind: 'text', href: c.f });
    case 'act': return btn(c.t, { kind: 'outlined', on: c.on, aria: `${c.t.replace('…', '')}: ${l}` });
    case 'test': return `<span role="status" style="display:inline-flex;align-items:center;gap:6px">${iff('testBusy', ic('progress_activity', 18, 0, `color:${v('primary')};animation:spin 1.2s linear infinite`), false)}${iff('testOk', ic('check_circle', 18, 1, 'color:var(--add)'), false)}${iff('testBad', ic('error', 18, 1, 'color:var(--del)'), false)}</span>${btn('Check', { kind: 'outlined', on: 'test', offIf: 'testBusy' })}`;
    case 'file': return `${iff('wordOn', btn('Clear', { kind: 'text', on: 'wordClear' }), false)}${btn('{{ wordBtn }}', { kind: 'outlined', on: 'wordLoad' })}`;
  }
  return '';
}

export const row = (x) => iff(`${x.id}_show`, x.full ? schedules() : `<div class="srow"><div class="lab"><div style="font-size:14px;font-weight:550;line-height:20px">${x.l}</div><div style="font-size:13px;line-height:18px;color:${v('on-surface-variant')}">${x.h}</div>${x.id === 'api' ? iff('apiBad', `<div role="alert" style="font-size:13px;line-height:18px;color:${v('error')}">Start the address with http:// or https://. The last good address is still in use.</div>`, false) : ''}</div>
<div class="und">${iff(`${x.id}_ch`, iconBtn('undo', `Undo: ${x.l}`, { on: `${x.id}_undo`, is: 19 }), false)}</div><div class="ctl${wide.has(x.c.k) ? ' wide' : ''}">${control(x)}</div><div class="inf"><button type="button" aria-label="About ${esc(x.l)}" aria-expanded="{{ ${x.id}_open }}" onClick="{{ ${x.id}_about }}" style="width:38px;height:38px;border:0;border-radius:999px;background:transparent;color:${v('on-surface-variant')};display:grid;place-items:center;padding:0">${ic('info', 19)}</button></div>
${iff(`${x.id}_open`, `<div class="why">${x.x}<div style="margin-top:6px;color:${v('on-surface-variant')}">{{ ${x.id}_from }}</div></div>`, false)}</div>`);

const chipDay = (d, i) => `<button type="button" aria-pressed="{{ day${i} }}" onClick="{{ dayp${i} }}" aria-label="${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]}" style="width:38px;height:38px;padding:0;border:${LINE};border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:13px">${d}</button>`;
const lab = (t, inner) => `<label style="display:grid;gap:4px;font-size:13px;font-weight:600">${t}${inner}</label>`;
function schedules() {
  return `<sc-for list="{{ rules }}" as="q" hint-placeholder-count="2"><div class="srow"><div class="lab"><div style="font-size:14px;font-weight:550;line-height:20px">{{ q.what }}</div><div style="font-size:13px;line-height:18px;color:${v('on-surface-variant')}">{{ q.when }}</div></div><div class="und"></div><div class="ctl"><button type="button" class="swt" role="switch" aria-label="{{ q.what }}" aria-checked="{{ q.on }}" onClick="{{ q.flip }}"><span class="sw" aria-hidden="true"></span></button></div><div class="inf"><button type="button" aria-label="Remove: {{ q.what }}" onClick="{{ q.remove }}" style="width:38px;height:38px;border:0;border-radius:999px;background:transparent;color:${v('on-surface-variant')};display:grid;place-items:center;padding:0">${ic('delete', 19)}</button></div></div></sc-for>
${iff('noRules', `<div style="padding:14px 16px;display:flex;align-items:center;gap:10px;color:${v('on-surface-variant')}">${ic('event_repeat', 20)}<span style="font-size:14px">No schedule yet. Add one to change the theme at night, for example.</span></div>`, false)}
${iff('adding', `<div style="padding:12px 16px 14px;border-top:${LINE};display:grid;gap:12px;animation:rise .2s cubic-bezier(.2,0,0,1) backwards"><div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">${lab('Change', `<select class="sin" value="{{ newKey }}" onChange="{{ setNewKey }}" style="width:150px"><option>Theme</option><option>Look</option><option>Language</option><option>Density</option></select>`)}${lab('To', `<select class="sin" value="{{ newVal }}" onChange="{{ setNewVal }}" style="width:150px"><sc-for list="{{ newVals }}" as="o" hint-placeholder-count="2"><option value="{{ o }}">{{ o }}</option></sc-for></select>`)}${lab('From', `<input class="sin" type="time" value="{{ newFrom }}" onChange="{{ setNewFrom }}" onInput="{{ setNewFrom }}" style="width:112px">`)}${lab('Until', `<input class="sin" type="time" value="{{ newTo }}" onChange="{{ setNewTo }}" onInput="{{ setNewTo }}" style="width:112px">`)}<div style="display:grid;gap:4px"><span id="dys" style="font-size:13px;font-weight:600">Days, none means every day</span><div role="group" aria-labelledby="dys" style="display:flex;flex-wrap:wrap;gap:4px">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(chipDay).join('')}</div></div></div><div style="display:flex;flex-wrap:wrap;gap:8px">${btn('Add this schedule', { kind: 'filled', on: 'saveRule' })}${btn('Cancel', { kind: 'text', on: 'closeAdd' })}</div></div>`, false)}
${iff('notAdding', `<div style="padding:8px 16px;border-top:${LINE};display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px">${btn('Add a schedule', { icon: 'add', on: 'openAdd' })}${mut('Times follow this device’s own clock. A schedule may cross midnight.')}</div>`)}`;
}

export const sectionPanel = (s) => iff(`sec_${s.id}`, `<section aria-labelledby="h-${s.id}" style="border:${LINE};border-radius:20px;background:${v('surface-container-low')};overflow:hidden;animation:rise .24s cubic-bezier(.2,0,0,1) backwards"><div style="display:flex;align-items:center;gap:8px;min-height:48px;padding:4px 6px 4px 16px;border-bottom:${LINE}"><h2 id="h-${s.id}" style="margin:0;font-size:16px;line-height:22px;font-weight:600">${s.t}</h2><span style="flex:1"></span>${iff(`n_${s.id}`, btn(`Undo {{ c_${s.id} }}`, { kind: 'text', icon: 'undo', on: `u_${s.id}`, aria: `Undo every change in ${s.t}` }), false)}</div><div>${s.rows.map(row).join('')}</div></section>`, s.id === 'appearance');

/** State and values behind the rows. `at` is the open section. */
export const setState = (at) => `{ at: '${at}', q: '', re: false, flags: 'i', open: '', val: ${JSON.stringify(Object.fromEntries(ROWS.filter((x) => x.c && x.d != null).map((x) => [x.id, x.now])))}, test: '', silent: false, word: 0, wordBad: false, tint: '', adding: false, nk: 'Theme', nv: 'Dark', nf: '19:00', nt: '07:00', days: [], rules: [{ k: 'Theme', v: 'Dark', f: '19:00', t: '07:00', d: [], on: true }, { k: 'Density', v: 'Compact', f: '09:00', t: '17:00', d: [1, 2, 3, 4, 5], on: false }], dlg: '', typed: '', hold: false, pin: '', pick: false, toast: '' }`;
export const setVals = () => `...(() => {
const D = ${JSON.stringify(ROWS.filter((x) => !x.full).map((x) => ({ id: x.id, s: x.sec, k: x.c.k, o: x.c.k === 'colour' ? COLOURS : x.c.o, u: x.c.unit ?? '', d: x.d, w: [x.l, /\{\{/.test(x.h) ? '' : x.h, x.x].join('\n') })))};
const N = ${JSON.stringify(SECTIONS.map((x) => ({ id: x.id, t: x.t })))};
const o = {}, val = s.val, put = (id, x) => { this.setState({ val: { ...this.state.val, [id]: x }, ...(id === 'colour' ? { tint: x } : {}) }); };
const say = (toast) => { clearTimeout(this.tt); this.setState({ toast }); this.tt = setTimeout(() => this.setState({ toast: '' }), 3500); };
let bad = '', hit = (t) => t.toLowerCase().includes(s.q.trim().toLowerCase());
if (s.re && s.q) { try { const x = new RegExp(s.q, s.flags + 'm'); hit = (t) => x.test(t); } catch (e) { bad = String(e.message).replace(/^Invalid regular expression: /, ''); hit = () => false; } }
const looking = !!s.q.trim(), found = {}, changed = {};
for (const r of [...D, { id: 'schedules', s: 'schedules', k: 'full', w: 'Schedules Change a setting at set times theme language density' }]) {
const ok = !looking || hit(r.w + '\\n' + N.find((n) => n.id === r.s).t);
if (looking && ok) found[r.s] = (found[r.s] || 0) + 1;
o[r.id + '_show'] = ok;
const x = val[r.id], ch = r.d != null && r.k !== 'locked' && x !== r.d;
if (ch) changed[r.s] = (changed[r.s] || 0) + 1;
o[r.id + '_ch'] = ch; o[r.id + '_v'] = x ?? ''; o[r.id + '_on'] = x === 'On'; o[r.id + '_open'] = s.open === r.id;
o[r.id + '_about'] = () => this.setState({ open: this.state.open === r.id ? '' : r.id });
o[r.id + '_undo'] = () => { put(r.id, r.d); say('Back to the shipped value'); };
o[r.id + '_s'] = (e) => put(r.id, e.target.value);
o[r.id + '_flip'] = () => { if (r.id === 'school') this.setState({ dlg: 'pin', pin: '' }); else put(r.id, this.state.val[r.id] === 'On' ? 'Off' : 'On'); };
(r.o || []).forEach((n, i) => { o[r.id + '_' + i] = x === n; o[r.id + '_p' + i] = () => put(r.id, n); });
const shipped = r.d === '' ? 'empty, which means the address of this page' : '"' + r.d + r.u + '"';
o[r.id + '_from'] = r.d == null ? 'An action. It stores nothing.' : r.k === 'locked' ? 'Always on.' : ch ? 'You changed this, and it is saved on this device. The shipped value is ' + shipped + '.' : 'You have not changed this. The app uses its shipped value, ' + shipped + '.';
}
for (const n of N) { const here = looking ? !!found[n.id] : s.at === n.id; o['sec_' + n.id] = here; o['cur_' + n.id] = String(!looking && s.at === n.id); o['go_' + n.id] = () => this.setState({ at: n.id, q: '', pick: false, open: '' }); o['c_' + n.id] = changed[n.id] || 0; o['n_' + n.id] = !!changed[n.id]; o['f_' + n.id] = looking && found[n.id] ? String(found[n.id]) : ''; o['u_' + n.id] = () => { const v2 = { ...this.state.val }; for (const r of D) if (r.s === n.id && r.d != null) v2[r.id] = r.d; this.setState({ val: v2, ...(n.id === 'appearance' ? { tint: '' } : {}) }); say('Section back to its shipped values'); }; }
const total = Object.values(found).reduce((a, b) => a + b, 0);
const i = N.findIndex((n) => n.id === s.at), dn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], V = { Theme: ['System', 'Light', 'Dark'], Look: ['Modern', 'Plain'], Language: ['English', '廣東話', 'Both'], Density: ['Comfortable', 'Compact'] };
const setR = (rules) => this.setState({ rules });
const theme = val.theme, still = val.lowStim === 'On' || val.motion === 'Reduce';
return { ...o,
q: s.q, setQ: (e) => this.setState({ q: e.target.value }), clearQ: () => this.setState({ q: '' }), looking, browsing: !looking, none: looking && !total && !bad, count: bad ? 'This pattern is not complete: ' + bad : looking ? total + (total === 1 ? ' setting matches' : ' settings match') : '', re: s.re, flipRe: () => this.setState({ re: !s.re }), plainHint: s.re ? 'For example colou?r|theme' : 'Search settings', caseOn: !s.flags.includes('i'), flipCase: () => this.setState({ flags: s.flags.includes('i') ? '' : 'i' }), reBad: !!bad, addAny: () => this.setState({ q: s.q + '.*' }), addOr: () => this.setState({ q: s.q + '|' }), addWord: () => this.setState({ q: s.q + '\\\\\\\\b' }), addStart: () => this.setState({ q: '^' + s.q }),
curName: N[i].t, curAt: (i + 1) + ' of ' + N.length, pick: s.pick, flipPick: () => this.setState({ pick: !s.pick }), pickOpen: String(s.pick),
apiBad: !!val.api && !/^https?:\\\\/\\\\/[^\\\\s/]+/i.test(val.api),
test: () => { clearTimeout(this.t1); this.setState({ test: 'busy' }); this.t1 = setTimeout(() => this.setState({ test: this.state.silent ? 'bad' : 'ok' }), 1100); }, testBusy: s.test === 'busy', testOk: s.test === 'ok', testBad: s.test === 'bad',
testText: { '': 'Not checked since you opened this page', busy: 'Asking the node…', ok: 'Answered in 12 ms, Radicle 1.10.3', bad: 'No answer after 10 seconds. Is the host on?' }[s.test],
isAnswer: !s.silent, isSilent: s.silent, toAnswer: () => this.setState({ silent: false, test: '' }), toSilent: () => this.setState({ silent: true, test: '' }), wordBad: s.wordBad, toWordBad: () => this.setState({ wordBad: !s.wordBad, word: 0 }),
wordOn: s.word === 1, wordBtn: s.word === 1 ? 'Replace' : 'Choose a file', wordText: s.word === 1 ? '42 word pairs in use' : s.word === 2 ? 'Not used: line 8 has a comma too many' : 'None. The app’s own words are shown', wordLoad: () => { this.setState({ word: s.wordBad ? 2 : 1 }); say(s.wordBad ? 'The file was not used. Nothing changed.' : 'Your words are in use'); }, wordClear: () => this.setState({ word: 0 }),
rules: s.rules.map((x, j) => ({ what: x.k + ' becomes ' + x.v, when: x.f + ' to ' + x.t + ', ' + (x.d.length ? x.d.map((d) => dn[d]).join(' ') : 'every day'), on: String(x.on), flip: () => setR(this.state.rules.map((y, k) => k === j ? { ...y, on: !y.on } : y)), remove: () => { setR(this.state.rules.filter((_, k) => k !== j)); say('Schedule removed'); } })), noRules: !s.rules.length, adding: s.adding, notAdding: !s.adding, openAdd: () => this.setState({ adding: true }), closeAdd: () => this.setState({ adding: false }),
newKey: s.nk, setNewKey: (e) => this.setState({ nk: e.target.value, nv: V[e.target.value][0] }), newVal: s.nv, newVals: V[s.nk], setNewVal: (e) => this.setState({ nv: e.target.value }), newFrom: s.nf, setNewFrom: (e) => this.setState({ nf: e.target.value }), newTo: s.nt, setNewTo: (e) => this.setState({ nt: e.target.value }), ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6].flatMap((d) => [['day' + d, s.days.includes(d)], ['dayp' + d, () => this.setState({ days: s.days.includes(d) ? s.days.filter((y) => y !== d) : [...s.days, d].sort() })]])),
saveRule: () => { this.setState({ rules: [...s.rules, { k: s.nk, v: s.nv, f: s.nf, t: s.nt, d: s.days, on: true }], adding: false, days: [] }); say('Schedule added'); },
toastExport: () => say('Saved material-radicle-settings.json'), toastOn: !!s.toast, toastText: s.toast,
openImport: () => this.setState({ dlg: 'import' }), openReset: () => this.setState({ dlg: 'reset', typed: '' }), closeDlg: () => { clearTimeout(this.h); this.setState({ dlg: '', hold: false }); }, dImport: s.dlg === 'import', dReset: s.dlg === 'reset', dPin: s.dlg === 'pin', doImport: () => { this.setState({ dlg: '' }); say('6 settings loaded'); },
typed: s.typed, setTyped: (e) => this.setState({ typed: e.target.value }), notTyped: s.typed !== 'reset', holding: s.hold ? '100%' : '0%', holdOn: () => { if (this.state.typed !== 'reset') return; this.setState({ hold: true }); this.h = setTimeout(() => { this.setState({ val: Object.fromEntries(D.filter((r) => r.d != null).map((r) => [r.id, r.id.startsWith('school') ? this.state.val[r.id] : r.d])), tint: '', rules: [], dlg: '', hold: false }); say('Every setting is back to its shipped value'); }, 2000); }, holdOff: () => { clearTimeout(this.h); if (this.state.hold) this.setState({ hold: false }); },
pin: s.pin, setPin: (e) => this.setState({ pin: e.target.value.replace(/[^0-9]/g, '').slice(0, 8) }), pinShort: s.pin.length < 4, pinGo: () => { put('school', this.state.val.school === 'On' ? 'Off' : 'On'); this.setState({ dlg: '' }); }, pinTitle: val.school === 'On' ? 'Turn School mode off' : 'Turn School mode on',
...(theme && theme !== 'System' ? { darkState: theme === 'Dark' ? 'on' : 'off' } : {}), ...(still ? { motionState: 'off' } : {}), zoom: String((+val.textSize || 100) / 100) };
})(),`.replace(/\\\\\\\\/g, '\\\\').replace(/\\\\\//g, '\\/').replace(/\\\\s/g, '\\s');
