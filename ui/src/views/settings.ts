import { html, nothing, TemplateResult } from 'lit';
import { settings, Settings, SHIPPED_NAME, defaults, ScheduleRule } from '../settings';
import { t } from '../i18n';
import { btn, toggle, select, slider, textField, info, divider } from '../c';
import { pageHeader, card } from './parts';
import { saveVocabulary, clearVocabulary, loadVocabulary, LIMITS } from '../vocab';
import { toast, sound, voices, record, superConfirm, dialog } from '../ui';
import { apiBase } from '../api';
import { refresh } from '../load';
import { resetBridgeCache } from '../bridge';
import { download } from '../exports';
import { history } from '../history';
import { celebrate } from '../celebrate';

const SECTIONS: [string, string][] = [
  ['connection', 'Connection'], ['appearance', 'Appearance'], ['language', 'Language'], ['wording', 'Personal wording'], ['access', 'Accessibility and focus'],
  ['sound', 'Sound and narration'], ['schedules', 'Schedules'], ['school', 'School mode'], ['name', 'App name'], ['surprise', 'Dim sum surprise'], ['data', 'Data and history'],
];

let query = '';

const set = (patch: Partial<Settings>, what: string) => {
  settings.set(patch);
  record('setting', what);
  sound('toggle');
};

export function settingsView(params: string[], update: () => void) {
  const s = settings.get();
  const want = params[0];
  const blocks = SECTIONS.map(([id, title]) => ({ id, title, body: section(id, s, update) }));
  const q = query.toLowerCase();
  const shown = blocks.filter((b) => !q || b.title.toLowerCase().includes(q) || (b.body.strings.join(' ') + JSON.stringify(b.body.values)).toLowerCase().includes(q));
  queueMicrotask(() => { if (want) document.getElementById(`settings-${want}`)?.scrollIntoView({ block: 'start' }); });
  return html`${pageHeader(t('nav.settings'), 'Every choice is saved on this device and applies at once.')}
    <div class="settings-search">${textField('Search settings', query, (v) => { query = v; update(); }, { type: 'search' })}</div>
    <div class="settings-layout"><nav class="settings-nav" aria-label="Settings sections">${SECTIONS.map(([id, title]) => html`<a href="#/settings/${id}">${title}</a>`)}</nav>
    <div class="settings-body">${shown.length ? shown.map((b) => card(html`<h2 id="settings-${b.id}" class="md-typescale-title-large">${b.title}</h2>${b.body}`, 'settings-card')) : html`<p>No settings match "${query}".</p>`}</div></div>`;
}

function section(id: string, s: Settings, update: () => void): TemplateResult {
  switch (id) {
    case 'connection': return html`
      ${textField('Radicle HTTP API address', s.apiBase, (v) => set({ apiBase: v.trim() }, 'api address'), { placeholder: 'empty = same address as this page', supporting: `In use now: ${apiBase() || location.origin}. Examples: http://127.0.0.1:8080 or https://seed.example.org` })}
      <div class="row">${btn('Test connection', async () => {
        try { const r = await fetch(`${apiBase()}/api/v1`); toast(r.ok ? 'The node answered.' : `The node answered with ${r.status}.`, { tone: r.ok ? 'info' : 'error' }); }
        catch { toast('No answer from that address.', { tone: 'error' }); }
      }, { kind: 'tonal', icon: 'network_check' })}${btn('Reload data', () => { resetBridgeCache(); refresh(); }, { kind: 'text', icon: 'refresh' })}${info('The app reads repositories, issues and patches from a radicle-httpd service. The Docker host and the desktop app run one for you.')}</div>
      ${toggle('Use demo data', s.demo, (v) => { set({ demo: v }, 'demo data'); refresh(); update(); }, 'Shows sample repositories so you can look around without a node. Demo data is labelled everywhere it appears.')}`;
    case 'appearance': return html`
      ${select('Look', s.look, [['modern', 'Modern (Material 3, animated)'], ['plain', 'Plain (stock controls, no animation, saves memory)']], (v) => set({ look: v as Settings['look'] }, 'look'), 'look-select')}
      <p class="help">Plain look keeps every feature and only changes how it looks. It uses your system's own controls and fonts.</p>
      ${select('Theme', s.theme, [['system', 'Follow the system'], ['light', 'Light'], ['dark', 'Dark']], (v) => set({ theme: v as Settings['theme'] }, 'theme'))}
      <label class="row-control"><span class="text"><span class="label">Seed colour</span><span class="help">Every colour in the app is made from this one. ${s.seedColor}</span></span><input type="color" .value=${s.seedColor} @change=${(e: Event) => set({ seedColor: (e.target as HTMLInputElement).value }, 'seed colour')}></label>
      <div class="swatches">${['#5b5bd6', '#006a6a', '#b3261e', '#7d5260', '#386a20', '#8b5000', '#0061a4', '#6750a4'].map((c) => html`<button class="swatch" style="background:${c}" aria-label="Use colour ${c}" @click=${() => set({ seedColor: c }, 'seed colour')}></button>`)}</div>
      ${select('Density', s.density, [['comfortable', 'Comfortable'], ['compact', 'Compact']], (v) => set({ density: v as Settings['density'] }, 'density'))}
      ${slider('Text size', s.fontScale, 0.8, 1.6, 0.1, (v) => set({ fontScale: v }, 'text size'))}
      ${select('Motion', s.reducedMotion, [['system', 'Follow the system'], ['on', 'Reduce motion'], ['off', 'Full motion']], (v) => set({ reducedMotion: v as Settings['reducedMotion'] }, 'motion'))}`;
    case 'language': return html`
      ${select('Language', s.language, [['en', 'English'], ['yue', '廣東話 (Hong Kong Cantonese)'], ['both', 'Both · 雙語']], (v) => set({ language: v as Settings['language'] }, 'language'))}
      ${slider('How playful the English wording is (1 serious, 5 playful)', s.funnyEn, 1, 5, 1, (v) => set({ funnyEn: v }, 'funny level en'))}
      ${slider('How playful the Cantonese wording is (1 serious, 5 playful)', s.funnyYue, 1, 5, 1, (v) => set({ funnyYue: v }, 'funny level yue'))}
      <p class="help">Playfulness changes only the voice. Facts, numbers and warnings stay the same at every level.</p>
      ${btn('Reset both to the default', () => set({ funnyEn: 5, funnyYue: 5 }, 'funny reset'), { kind: 'text' })}
      ${toggle('Show emojis in dialogs and message boxes', s.dialogEmoji, (v) => set({ dialogEmoji: v }, 'dialog emoji'), 'One emoji beside each dialog title. Never in buttons or labels.')}
      ${toggle('Say "Job Experience Document" instead of "Resume"', s.documentLabel, (v) => set({ documentLabel: v }, 'document label'), 'Only changes wording the app writes itself.')}`;
    case 'wording': {
      const v = loadVocabulary();
      return html`<p>Load a JSON file of your own words. The app swaps its words for yours everywhere it shows text. The file stays on this device.</p>
        <p class="help">Limits: ${LIMITS.bytes / 1024} KiB, ${LIMITS.depth} levels deep, keys up to ${LIMITS.keyLength} characters, values up to ${LIMITS.valueLength}. You can also drop the file anywhere on the window.</p>
        <p><strong>${v ? `Loaded: ${Object.keys(v.entries).length} word pairs` : 'No file loaded. The original wording is shown.'}</strong></p>
        <div class="row"><label class="file-btn">${v ? 'Replace file' : 'Choose file'}<input type="file" accept="application/json,.json" @change=${async (e: Event) => {
          const f = (e.target as HTMLInputElement).files?.[0];
          if (!f) return;
          const r = saveVocabulary(await f.text());
          if (r.ok) { celebrate(r.vocabulary.name); record('wording', 'loaded'); update(); }
          else { sound('invalid'); toast(`The file was not used: ${r.error}`, { tone: 'error' }); }
        }}></label>${v ? btn('Clear', () => { clearVocabulary(); record('wording', 'cleared'); update(); }, { kind: 'text', icon: 'delete' }) : nothing}</div>`;
    }
    case 'access': return html`
      ${toggle('Focus: hide side panels on detail pages', s.adhd.focus, (v) => set({ adhd: { ...s.adhd, focus: v } }, 'adhd focus'))}
      ${toggle('Low stimulation: no motion, no sounds, softer colours', s.adhd.lowStimulation, (v) => set({ adhd: { ...s.adhd, lowStimulation: v } }, 'adhd low stimulation'))}
      ${toggle('Time awareness: show the time and how long each page has been open', s.adhd.timeAwareness, (v) => set({ adhd: { ...s.adhd, timeAwareness: v } }, 'adhd time'))}
      ${toggle('One thing at a time: show only the active tab', s.adhd.oneThing, (v) => set({ adhd: { ...s.adhd, oneThing: v } }, 'adhd one thing'))}
      ${toggle('Momentum: suggest the next step after each action', s.adhd.momentum, (v) => set({ adhd: { ...s.adhd, momentum: v } }, 'adhd momentum'))}
      <p class="help">These are focus aids for anyone. They are not medical.</p>`;
    case 'sound': {
      const vs = voices();
      return html`
      ${toggle('Action sounds', s.sounds, (v) => set({ sounds: v }, 'sounds'), 'Short chimes when something succeeds or fails.')}
      ${toggle('Read events aloud', s.narration, (v) => set({ narration: v }, 'narration'), 'Off by default. Pauses while a screen reader speaks.')}
      ${select('English voice', s.narrationVoiceEn, [['', 'Choose automatically'], ...vs.filter((v) => v.lang.startsWith('en')).map((v) => [v.voiceURI, `${v.name} (${v.lang})`] as [string, string])], (v) => set({ narrationVoiceEn: v }, 'voice en'))}
      ${select('Cantonese voice', s.narrationVoiceYue, [['', 'Choose automatically'], ...vs.filter((v) => /^(yue|zh-HK)/i.test(v.lang)).map((v) => [v.voiceURI, `${v.name} (${v.lang})`] as [string, string])], (v) => set({ narrationVoiceYue: v }, 'voice yue'))}
      ${vs.length ? nothing : html`<p class="help">This device has not listed any voices yet. They often appear a moment after the page loads.</p>`}
      ${slider('Speed', s.narrationRate, 0.5, 2, 0.1, (v) => set({ narrationRate: v }, 'rate'))}
      ${slider('Pitch', s.narrationPitch, 0, 2, 0.1, (v) => set({ narrationPitch: v }, 'pitch'))}`;
    }
    case 'schedules': return schedules(s, update);
    case 'school': return html`
      ${textField('Name of this mode', s.schoolModeName, (v) => set({ schoolModeName: v }, 'school name'))}
      ${toggle(s.schoolModeName, s.schoolMode, async (v) => {
        if (v) { const pin = prompt('Choose a PIN to turn it off later'); if (!pin) { update(); return; } localStorage.setItem('material-radicle.school-pin', await hash(pin)); set({ schoolMode: true }, 'school on'); }
        else { const pin = prompt('PIN'); if (pin && (await hash(pin)) === localStorage.getItem('material-radicle.school-pin')) set({ schoolMode: false }, 'school off'); else toast('Wrong PIN.', { tone: 'error' }); }
        update();
      }, 'English only, serious wording, no personal wording and no surprises. This is a convenience lock, not a security boundary: clearing the browser data removes it.')}`;
    case 'name': return html`${textField('Name the app shows', s.displayName, (v) => set({ displayName: v }, `rename to ${v}`), { supporting: `Shipped name: ${SHIPPED_NAME}. Only the shown name changes.` })}
      ${btn('Reset to the shipped name', () => { set({ displayName: SHIPPED_NAME }, 'rename reset'); update(); }, { kind: 'text' })}`;
    case 'surprise': return html`<p>Now and then, when the app starts, a dim sum dish says hello for a few seconds.</p>
      ${toggle('Dim sum surprise', true, () => { toast('The dim sum surprise cannot be turned off.'); update(); }, 'This switch always springs back on.')}`;
    case 'data': return html`<div class="row">
      ${btn('Export settings', () => download('material-radicle-settings.json', JSON.stringify(settings.get(), null, 2), 'application/json'), { kind: 'tonal', icon: 'download' })}
      ${btn('Export history', () => download('material-radicle-history.json', JSON.stringify(history.all(), null, 2), 'application/json'), { kind: 'tonal', icon: 'history' })}
      <label class="file-btn">Import settings<input type="file" accept=".json" @change=${async (e: Event) => { const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return; try { settings.set(JSON.parse(await f.text())); toast('Settings imported'); update(); } catch { toast('That file is not a settings file.', { tone: 'error' }); } }}></label>
      ${btn('Reset every setting', async () => { if (await superConfirm('every setting', 'reset', 'Reset')) { settings.reset(); update(); } }, { kind: 'outlined', icon: 'restart_alt' })}</div>`;
  }
  return html``;
}

async function hash(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`material-radicle:${s}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function schedules(s: Settings, update: () => void) {
  const rules = s.schedules;
  const save = (list: ScheduleRule[]) => { set({ schedules: list }, 'schedule'); update(); };
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return html`<p>Switch a setting automatically at set times. Times use this device's clock and time zone (${Intl.DateTimeFormat().resolvedOptions().timeZone}). A window may cross midnight.</p>
    ${rules.map((r, i) => html`<div class="schedule-rule">
      ${select('Setting', r.key, [['look', 'Look'], ['theme', 'Theme'], ['language', 'Language'], ['density', 'Density']], (v) => save(rules.map((x, j) => (j === i ? { ...x, key: v as ScheduleRule['key'] } : x))))}
      ${textField('Value', r.value, (v) => save(rules.map((x, j) => (j === i ? { ...x, value: v } : x))), { supporting: 'For example dark, plain, yue or compact' })}
      <label class="plain-field"><span>From</span><input type="time" .value=${r.from} @change=${(e: Event) => save(rules.map((x, j) => (j === i ? { ...x, from: (e.target as HTMLInputElement).value } : x)))}></label>
      <label class="plain-field"><span>To</span><input type="time" .value=${r.to} @change=${(e: Event) => save(rules.map((x, j) => (j === i ? { ...x, to: (e.target as HTMLInputElement).value } : x)))}></label>
      <fieldset class="days"><legend>Days (none = every day)</legend>${days.map((d, n) => html`<label><input type="checkbox" .checked=${r.days.includes(n)} @change=${(e: Event) => save(rules.map((x, j) => (j === i ? { ...x, days: (e.target as HTMLInputElement).checked ? [...x.days, n] : x.days.filter((y) => y !== n) } : x)))}>${d}</label>`)}</fieldset>
      ${toggle('On', r.enabled, (v) => save(rules.map((x, j) => (j === i ? { ...x, enabled: v } : x))))}
      ${btn('Remove', () => save(rules.filter((_, j) => j !== i)), { kind: 'text', icon: 'delete' })}
    </div>`)}
    ${btn('Add a schedule', () => save([...rules, { id: crypto.randomUUID(), key: 'theme', value: 'dark', from: '19:00', to: '07:00', days: [], enabled: true }]), { kind: 'tonal', icon: 'add' })}`;
}
