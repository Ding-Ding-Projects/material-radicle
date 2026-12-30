// Every setting, grouped by the task it helps with. The settings page, its search, per-setting reset
// and the command palette all read this one list.
import { editorSetting } from '../editor';
import { nothing, TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { live } from 'lit/directives/live.js';
import { settings, Settings, SHIPPED_NAME, defaults } from '../settings';
import { t, tf, tp } from '../i18n';
import { drumStore } from '../personal/drumroll';
import { say, voiceStatus } from '../personal/narrator';
import { choose, copies } from '../copies';
import { change as syncChange, refreshSync, syncError, syncState } from './github-sync/state';
import { ci, refreshCi, ciAction } from '../ci';
import { showCi } from './ci';
import { storageAction, storageDisks, refreshStorage } from './storage/state';
import { btn, toggle, textField, plain, info } from '../c';
import { kindPrefs, shipped } from '../motion-model';
import { saveVocabulary, clearVocabulary, loadVocabulary, LIMITS } from '../vocab';
import { toast, sound, voices, record, superConfirm, confirm, formatTime } from '../ui';
import { api, apiBase } from '../api';
import { refresh } from '../load';
import { resetBridgeCache } from '../bridge';
import { download } from '../exports';
import { history } from '../history';
import { celebrate } from '../celebrate';
import { exportSettings, parseSettingsImport } from '../settings-io';
import { askPin, pinSupported } from '../school-pin';
import { schedules } from './settings-schedules';
import { startTour } from '../records/tour';
import { wordsSetting } from './words-setting';
import { html } from '../words';
import { setAccessButton } from '../a11y';
import { phone } from '../phone';

export const SECTIONS = ['connection', 'appearance', 'language', 'wording', 'access', 'sound', 'time', 'schedules', 'school', 'name', 'surprise', 'help', 'data'] as const;
export type SectionId = (typeof SECTIONS)[number];
export const sectionTitle = (id: SectionId) => t(`settings.section.${id}`);
export const SECTION_ICONS: Record<SectionId, string> = { connection: 'link', appearance: 'palette', language: 'translate', wording: 'edit_note', access: 'accessibility_new', sound: 'volume_up', time: 'schedule', schedules: 'event_repeat', school: 'school', name: 'badge', surprise: 'redeem', help: 'help', data: 'database' };

export interface SettingItem {
  id: string;
  section: SectionId;
  /** i18n keys, used both for the control and for search. */
  label: string;
  help?: string;
  /** The stored values this setting owns, for reset. `adhd.x` names one focus aid. */
  keys?: string[];
  /** What else has to happen after the stored value changes, also when it is undone. */
  after?: () => void;
  /** Controls too large for one row are drawn under it. */
  wide?: (s: Settings, update: () => void) => TemplateResult;
  /** What the provenance line says when the item stores no value of its own. */
  from?: () => string;
  /** How a stored value reads in the provenance line. */
  show?: (value: unknown) => string;
  /** For on/off settings: lets the palette flip it directly. */
  flip?: { get: (s: Settings) => boolean; set: (on: boolean) => void };
  control: (s: Settings, update: () => void) => TemplateResult;
}

export const set = (patch: Partial<Settings>, what: string) => {
  settings.set(patch);
  record('setting', what);
  sound('toggle');
};

const read = (s: any, path: string) => path.split('.').reduce((o, k) => o?.[k], s);

export const isChanged = (item: SettingItem, s: Settings) => (item.keys ?? []).some((k) => {
  // The shine stores a whole motion record, so compare what it does, not whether a record exists.
  if (k === 'motion.kinds.shine') return JSON.stringify(kindPrefs(s.motion, 'shine')) !== JSON.stringify(shipped('shine'));
  return JSON.stringify(read(s, k)) !== JSON.stringify(read(defaults, k));
});

export function resetItem(item: SettingItem): void {
  const s = settings.get();
  const patch: Record<string, any> = {};
  for (const k of item.keys ?? []) {
    if (k.startsWith('workspace.')) { patch.workspace = { ...(patch.workspace ?? s.workspace), [k.slice(10)]: (defaults.workspace as any)[k.slice(10)] }; continue; }
    if (k === 'motion.kinds.shine') { const { shine: _gone, ...kinds } = s.motion.kinds; patch.motion = { ...s.motion, kinds }; continue; }
    if (k.startsWith('adhd.')) patch.adhd = { ...(patch.adhd ?? s.adhd), [k.slice(5)]: false };
    else patch[k] = (defaults as any)[k];
  }
  set(patch as Partial<Settings>, `reset ${item.id}`);
  item.after?.();
}

type BoolKey = 'dialogEmoji' | 'documentLabel' | 'demo' | 'sounds' | 'narration' | 'contrast' | 'strongFocus' | 'largeTargets' | 'accessButton' | 'tidy' | 'tidyQuiet' | 'autoUpdate';

// Said on the rows the plain look has no custom style to change.
const plainNote = () => (plain() ? html`<p class="help">${t('set.plainNote')}</p>` : html``);

// Compact stand-alone controls. The row already shows the label, so each carries it as its name.
// `live` compares with the switch itself, so a refused or undone change flips it back.
const sw = (label: string, on: boolean, onChange: (v: boolean) => void) => {
  const change = (e: Event) => onChange(Boolean((e.target as any).selected ?? (e.target as HTMLInputElement).checked));
  return plain() ? html`<input type="checkbox" aria-label=${label} .checked=${live(on)} @change=${change}>` : html`<md-switch aria-label=${label} .selected=${live(on)} @change=${change}></md-switch>`;
};
// The row already shows the label, so the shared dropdown takes it as its name only.
const pickOne = (label: string, value: string, options: [string, string][], onChange: (v: string) => void, id: string) =>
  html`<mr-select class="setting-pick" id=${id} name=${label} ?plain=${plain()} .options=${options} .value=${value} @change=${(e: Event) => onChange((e.target as HTMLElement & { value: string }).value)}></mr-select>`;
const segmented = (label: string, value: string, options: [string, string][], onChange: (v: string) => void) =>
  html`<span class="seg" role="group" aria-label=${label}>${options.map(([v, l]) => html`<button type="button" aria-pressed=${String(v === value)} @click=${() => onChange(v)}>${l}</button>`)}</span>`;
const textBox = (label: string, value: string, onInput: (v: string) => void, extra = '') =>
  html`<input class="field ${extra}" type="text" aria-label=${label} .value=${value} @input=${(e: Event) => onInput((e.target as HTMLInputElement).value)}>`;
const onText = (v: unknown) => t(v ? 'value.on' : 'value.off');
function onOff(id: string, section: SectionId, key: BoolKey, after?: () => void): SettingItem {
  const apply = (on: boolean) => { set({ [key]: on }, id); after?.(); };
  return {
    id, section, label: `set.${id}`, help: `set.${id}.help`, keys: [key], after,
    flip: { get: (s) => s[key], set: apply }, show: onText,
    control: (s) => sw(t(`set.${id}`), s[key], apply),
  };
}

function aid(name: keyof Settings['adhd']): SettingItem {
  const id = `aid-${name}`;
  const apply = (on: boolean) => set({ adhd: { ...settings.get().adhd, [name]: on } }, id);
  return {
    id, section: 'access', label: `set.${id}`, help: `set.${id}.help`, keys: [`adhd.${name}`],
    flip: { get: (s) => s.adhd[name], set: apply }, show: onText,
    control: (s) => sw(t(`set.${id}`), s.adhd[name], apply),
  };
}

function choice(id: string, section: SectionId, key: keyof Settings, options: () => [string, string][], helpKey?: string, style: 'seg' | 'select' = 'seg'): SettingItem {
  return {
    id, section, label: `set.${id}`, help: helpKey, keys: [key], show: (v) => options().find(([o]) => o === v)?.[1] ?? String(v),
    control: (s) => {
      const onChange = (v: string) => set({ [key]: v } as Partial<Settings>, id);
      return style === 'seg' && !plain() ? segmented(t(`set.${id}`), String(s[key]), options(), onChange) : pickOne(t(`set.${id}`), String(s[key]), options(), onChange, `set-${id}`);
    },
  };
}

function range(id: string, section: SectionId, key: 'fontScale' | 'motionSpeed' | 'funnyEn' | 'funnyYue' | 'narrationRate' | 'narrationPitch', min: number, max: number, step: number, helpKey?: string): SettingItem {
  return {
    id, section, label: `set.${id}`, help: helpKey, keys: [key],
    control: (s) => html`<span class="range"><input type="range" id="set-${id}" aria-label=${t(`set.${id}`)} min=${min} max=${max} step=${step} .value=${String(s[key])} @change=${(e: Event) => set({ [key]: Number((e.target as HTMLInputElement).value) }, id)}><output>${key === 'fontScale' ? `${Math.round(s[key] * 100)}%` : key === 'motionSpeed' || key === 'narrationRate' ? `${Math.round(s[key] * 10) / 10}x` : Math.round(s[key] * 10) / 10}</output></span>`,
  };
}

function setShine(on: boolean): void {
  const m = settings.get().motion;
  set({ motion: { ...m, kinds: { ...m.kinds, shine: { ...kindPrefs(m, 'shine'), on } } } }, 'shine');
}

let nameDraft: string | null = null;
// Changes when the School switch must be rebuilt from the stored value.
let schoolSwitch = 0;

const voiceOptions = (match: RegExp): [string, string][] => [['', t('set.voice.auto')], ...voices().filter((v) => match.test(v.lang)).map((v) => [v.voiceURI, `${v.name} (${v.lang})`] as [string, string])];
const ZONES = ['America/Toronto', 'device', 'UTC', 'America/Vancouver', 'America/New_York', 'Europe/London', 'Europe/Berlin', 'Asia/Hong_Kong', 'Asia/Tokyo', 'Asia/Kolkata', 'Australia/Sydney'];
const SEEDS = ['#0b57d0', '#0b6e63', '#5b5bd6', '#b3261e', '#7d5260', '#386a20', '#8b5000', '#0061a4', '#6750a4'];

export const validAddress = (v: string) => v === '' || /^https?:\/\/[^\s/]+(\/\S*)?$/i.test(v);

export async function importSettingsFile(file: File, update: () => void): Promise<void> {
  const r = parseSettingsImport(await file.text());
  if (!r.ok) { sound('invalid'); toast(`${t('set.import.failed')} ${r.error}`, { tone: 'error' }); return; }
  const notes = [tf('set.import.count', { count: Object.keys(r.patch).length })];
  if (r.rejected.length) notes.push(`${t('set.import.rejected')} ${r.rejected.join(', ')}`);
  if (r.unknown.length) notes.push(`${t('set.import.unknown')} ${r.unknown.join(', ')}`);
  if (!(await confirm(t('set.import'), notes.join(' '), t('set.import')))) return;
  set(r.patch, 'import');
  resetBridgeCache();
  refresh();
  toast(t('set.import.done'));
  update();
}

const EVERY: SettingItem[] = [
  onOff('tidy', 'help', 'tidy'),
  {
    id: 'tidyHours', section: 'help', label: 'set.tidyHours', help: 'set.tidyHours.help', keys: ['tidyHours'], show: (v) => tf('set.tidyHours.value', { hours: Number(v) }),
    control: (s) => pickOne(t('set.tidyHours'), String(s.tidyHours), [3, 6, 12, 24].map((h) => [String(h), tf('set.tidyHours.value', { hours: h })] as [string, string]), (v) => set({ tidyHours: Number(v) }, 'tidy interval'), 'set-tidyHours'),
  },
  onOff('tidyQuiet', 'help', 'tidyQuiet'),
  onOff('autoUpdate', 'help', 'autoUpdate'),
  {
    id: 'tour', section: 'help', label: 'set.tour', help: 'set.tour.help',
    control: () => btn(t('tour.take'), () => startTour(0), { kind: 'tonal', icon: 'tour' }),
  },
  {
    id: 'api', section: 'connection', label: 'set.api', help: 'set.api.help', keys: ['apiBase'], show: (v) => (v ? String(v) : t('value.empty')),
    control: (s) => textBox(t('set.api'), s.apiBase, (v) => set({ apiBase: v.trim() }, 'api address'), 'mono'),
    wide: (s) => html`<p class="help">${t('set.api.inUse')} ${apiBase() || location.origin}</p><p class="regex-error" role="status">${validAddress(s.apiBase) ? '' : t('set.api.bad')}</p>`,
  },
  {
    id: 'test', section: 'connection', label: 'set.test',
    control: () => html`<span class="row">${btn(t('set.api.test'), async () => {
        try { await api.root(); toast(t('set.api.ok')); }
        catch (e) { toast(e instanceof Error && e.message ? e.message : t('set.api.none'), { tone: 'error' }); }
      }, { kind: 'tonal', icon: 'network_check' })}${btn(t('set.api.reload'), () => { resetBridgeCache(); refresh(); }, { kind: 'text', icon: 'refresh' })}${info(t('set.api.help'), { steps: [t('guide.api.step1'), t('guide.api.step2')], example: 'http://127.0.0.1:8080', tryOut: { label: t('set.api'), check: (v) => (validAddress(v) ? t('guide.ok') : t('set.api.bad')) } })}</span>`,
  },
  {
    id: 'copies-retry', section: 'connection', label: 'set.copies-retry', help: 'set.copies-retry.help',
    from: () => t('copies.from'),
    control: () => { const auto = copies()?.auto ?? true; return sw(t('set.copies-retry'), auto, (on) => { void choose({ op: 'copies-auto', auto: on }); }); },
  },
  // Sync from GitHub keeps its settings on the host; these rows change the same values as its page.
  {
    id: 'gh-sync-private', section: 'connection', label: 'set.gh-sync-private', help: 'set.gh-sync-private.help',
    from: () => t('nav.githubSync'),
    control: () => { const st = syncState(); if (!st && !syncError()) void refreshSync(); return sw(t('set.gh-sync-private'), st?.settings.syncPrivate ?? true, (on) => { void syncChange({ op: 'gh-sync-settings', syncPrivate: on }); }); },
  },
  {
    id: 'gh-sync-ask', section: 'connection', label: 'set.gh-sync-ask', help: 'set.gh-sync-ask.help',
    from: () => t('nav.githubSync'),
    control: () => sw(t('set.gh-sync-ask'), syncState()?.settings.askPrivate ?? true, (on) => { void syncChange({ op: 'gh-sync-settings', askPrivate: on }); }),
  },
  {
    id: 'gh-sync-open', section: 'connection', label: 'set.gh-sync-open', help: 'set.gh-sync-open.help',
    from: () => t('nav.githubSync'),
    control: () => btn(t('nav.githubSync'), () => { location.hash = '#/github-sync'; }, { kind: 'tonal', icon: 'cloud_sync' }),
  },
  {
    id: 'ci', section: 'connection', label: 'set.ci', help: 'set.ci.help',
    from: () => t('set.ci.from'),
    control: (_s, update) => {
      if (!ci.at && !ci.loading) refreshCi().then(update, update);
      const on = !!(ci.status?.enabled && ci.status.running);
      return html`<span class="row">${sw(t('set.ci'), on, (v) => { void ciAction({ op: 'ci-on', on: v }).then(() => refreshCi()).then(update); })}${btn(t('set.ci.open'), () => { showCi('settings'); location.hash = '#/ci'; }, { kind: 'text', icon: 'fact_check' })}</span>`;
    },
  },
  // Encrypted storage keeps its settings per disk on its page; these rows lead there.
  {
    id: 'storage-open', section: 'connection', label: 'set.storage-open', help: 'set.storage-open.help',
    from: () => t('nav.storage'),
    control: () => btn(t('nav.storage'), () => { location.hash = '#/storage'; }, { kind: 'tonal', icon: 'enhanced_encryption' }),
  },
  {
    id: 'storage-upload', section: 'connection', label: 'set.storage-upload', help: 'set.storage-upload.help',
    from: () => t('nav.storage'),
    control: () => btn(t('set.storage-upload'), () => { location.hash = '#/storage/upload'; }, { kind: 'tonal', icon: 'call_split' }),
  },
  {
    id: 'storage-lock-all', section: 'connection', label: 'set.storage-lock-all', help: 'set.storage-lock-all.help',
    from: () => t('nav.storage'),
    control: () => btn(t('set.storage-lock-all'), async () => {
      if (!storageDisks()) await refreshStorage();
      const open = (storageDisks() ?? []).filter((d) => !d.locked);
      for (const d of open) await storageAction({ op: 'storage-lock', name: d.name });
      toast(open.length ? t('set.storage-lock-all.done') : t('set.storage-lock-all.none'));
    }, { kind: 'tonal', icon: 'lock' }),
  },
  onOff('demo', 'connection', 'demo', () => { resetBridgeCache(); refresh(); }),
  choice('look', 'appearance', 'look', () => [['modern', t('set.look.modern')], ['plain', t('set.look.plain')]], 'set.look.help', 'select'),
  choice('theme', 'appearance', 'theme', () => [['system', t('set.system')], ['light', t('set.theme.light')], ['dark', t('set.theme.dark')]]),
  {
    id: 'colour', section: 'appearance', label: 'set.colour', help: 'set.colour.help', keys: ['seedColor'],
    control: (s) => html`<input type="color" aria-label=${t('set.colour')} .value=${s.seedColor} @change=${(e: Event) => set({ seedColor: (e.target as HTMLInputElement).value }, 'theme colour')}>`,
    wide: (s) => html`<div class="swatches" role="group" aria-label=${t('set.colour')}>${SEEDS.map((c) => html`<button class="swatch" style="--swatch:${c}" aria-label="${t('set.colour')} ${c}" aria-pressed=${String(c === s.seedColor)} @click=${() => set({ seedColor: c }, 'theme colour')}></button>`)}</div>${plainNote()}`,
  },
  {
    id: 'layoutStart', section: 'appearance', label: 'set.layoutStart', help: 'set.layoutStart.help', keys: ['workspace.start'],
    control: (s) => pickOne(t('set.layoutStart'), s.workspace.start, [['restore', t('layouts.startRestore')], ['default', t('layouts.startDefault')]], (v) => set({ workspace: { ...settings.get().workspace, start: v === 'default' ? 'default' : 'restore' } }, 'layout at start'), 'set-layoutStart'),
  },
  { id: 'editor', section: 'data', label: 'set.editor', help: 'set.editor.help', control: () => html``, show: () => t('value.none'), wide: (_s, update) => editorSetting(update) },
  { id: 'extensions', section: 'data', label: 'set.extensions', help: 'set.extensions.help', control: () => html`<a href="#/extensions">${t('ext.manage')}</a>` },
  { ...choice('density', 'appearance', 'density', () => [['comfortable', t('set.density.comfortable')], ['compact', t('set.density.compact')]]), wide: plainNote },
  range('textSize', 'appearance', 'fontScale', 0.8, 1.6, 0.1),
  choice('motion', 'appearance', 'reducedMotion', () => [['system', t('set.system')], ['on', t('set.motion.reduce')], ['off', t('set.motion.full')]]),
  range('motionSpeed', 'appearance', 'motionSpeed', 0.5, 2, 0.1, 'set.motionSpeed.help'),
  { id: 'words', section: 'language', label: 'words.title', help: 'words.lede', keys: ['words'], show: (v) => t(`words.${v}`), control: () => html``, wide: (s, update) => wordsSetting(s.words, update) },
  {
    id: 'motionEach', section: 'appearance', label: 'set.motionEach',
    control: () => btn(t('set.motionEach.open'), () => { location.hash = '#/settings/motion'; }, { kind: 'tonal', icon: 'animation' }),
  },
  {
    id: 'studio', section: 'appearance', label: 'set.studio', help: 'set.studio.help',
    control: () => btn(t('nav.appearance'), () => { location.hash = '#/appearance'; }, { kind: 'tonal', icon: 'palette' }),
  },
  {
    id: 'locksLink', section: 'appearance', label: 'set.locksLink', help: 'set.locksLink.help',
    control: () => btn(t('nav.locks'), () => { location.hash = '#/locks'; }, { kind: 'tonal', icon: 'lock' }),
  },
  {
    id: 'drumroll', section: 'sound', label: 'set.drumroll', help: 'set.drumroll.help', from: () => tf(drumStore.get().on ? 'from.shipped' : 'from.changed', { value: t('value.on') }),
    flip: { get: () => drumStore.get().on, set: (on) => { drumStore.update((d) => ({ ...d, on })); record('setting', 'drumroll'); } },
    control: (_s, update) => sw(t('set.drumroll'), drumStore.get().on, (on) => { drumStore.update((d) => ({ ...d, on })); record('setting', 'drumroll'); update(); }),
  },
  {
    id: 'narratorTest', section: 'sound', label: 'set.narratorTest', help: 'set.narratorTest.help',
    control: (s) => btn(t('set.narratorTest'), () => { if (!s.narration) toast(t('set.narratorTest.off')); else say(tp('This is how the narrator sounds.', '旁白聽起嚟係咁。'), 'try'); }, { kind: 'tonal', icon: 'record_voice_over' }),
    wide: (s) => html`<p class="help">English: ${voiceStatus('en', voices(), s.narrationVoiceEn)}</p><p class="help">廣東話: ${voiceStatus('yue', voices(), s.narrationVoiceYue)}</p>`,
  },
  {
    id: 'shine', section: 'appearance', label: 'set.shine', keys: ['motion.kinds.shine'], show: () => t('value.on'),
    flip: { get: (s) => kindPrefs(s.motion, 'shine').on, set: (on) => setShine(on) },
    control: (s) => sw(t('set.shine'), kindPrefs(s.motion, 'shine').on, setShine),
    wide: plainNote,
  },
  choice('language', 'language', 'language', () => [['en', 'English'], ['yue', '廣東話（香港繁體中文）'], ['both', 'Both · 雙語']], 'set.language.help'),
  range('funnyEn', 'language', 'funnyEn', 1, 5, 1, 'set.funny.help'),
  range('funnyYue', 'language', 'funnyYue', 1, 5, 1, 'set.funny.help'),
  onOff('dialogEmoji', 'language', 'dialogEmoji'),
  onOff('documentLabel', 'language', 'documentLabel'),
  {
    id: 'wording', section: 'wording', label: 'set.wording', help: 'set.wording.help', from: () => t(loadVocabulary() ? 'from.wordingLoaded' : 'from.wording'),
    control: () => html``,
    wide: (_s, update) => {
      const v = loadVocabulary();
      return html`<p class="help">${tf('set.wording.limits', { kb: LIMITS.bytes / 1024, depth: LIMITS.depth, key: LIMITS.keyLength, value: LIMITS.valueLength })}</p>
        <p><strong>${v ? tf('set.wording.loaded', { count: Object.keys(v.entries).length }) : t('set.wording.none')}</strong></p>
        <div class="row"><label class="file-btn">${v ? t('set.wording.replace') : t('set.chooseFile')}<input type="file" accept="application/json,.json" @change=${async (e: Event) => {
          const f = (e.target as HTMLInputElement).files?.[0];
          if (!f) return;
          const r = saveVocabulary(await f.text());
          if (r.ok) { celebrate(r.vocabulary.name); record('wording', 'loaded'); update(); }
          else { sound('invalid'); toast(`${t('set.import.failed')} ${r.error}`, { tone: 'error' }); }
        }}></label>${v ? btn(t('set.wording.clear'), () => { clearVocabulary(); record('wording', 'cleared'); update(); }, { kind: 'text', icon: 'delete' }) : nothing}</div>`;
    },
  },
  aid('focus'), aid('lowStimulation'), aid('timeAwareness'), aid('oneThing'), aid('momentum'),
  onOff('contrast', 'access', 'contrast'),
  onOff('ring', 'access', 'strongFocus'),
  onOff('targets', 'access', 'largeTargets'),
  {
    ...onOff('accessBtn', 'access', 'accessButton'),
    control: (s, update) => sw(t('set.accessBtn'), s.accessButton, (on) => { void setAccessButton(on).then(update); }),
  },
  onOff('sounds', 'sound', 'sounds'),
  onOff('narration', 'sound', 'narration'),
  choice('voiceEn', 'sound', 'narrationVoiceEn', () => voiceOptions(/^en/i), undefined, 'select'),
  choice('voiceYue', 'sound', 'narrationVoiceYue', () => voiceOptions(/^(yue|zh-HK)/i), undefined, 'select'),
  range('rate', 'sound', 'narrationRate', 0.5, 2, 0.1),
  range('pitch', 'sound', 'narrationPitch', 0, 2, 0.1),
  {
    id: 'zone', section: 'time', label: 'set.zone', help: 'set.zone.help', keys: ['timeZone'],
    control: (s) => {
      const zones = ZONES.includes(s.timeZone) ? ZONES : [...ZONES, s.timeZone];
      return pickOne(t('set.zone'), s.timeZone, zones.map((z) => [z, z === 'device' ? t('set.zone.device') : z] as [string, string]), (v) => set({ timeZone: v }, 'time zone'), 'set-zone');
    },
    wide: () => html`<p class="help">${tf('set.zone.now', { time: formatTime(Date.now()) })}</p>`,
  },
  choice('clock', 'time', 'clock', () => [['24', t('set.clock.24')], ['12', t('set.clock.12')]]),
  { id: 'schedules', section: 'schedules', label: 'set.schedules', help: 'set.schedules.help', keys: ['schedules'], show: () => t('value.none'), control: () => html``, wide: (s, update) => schedules(s, update) },
  {
    id: 'school', section: 'school', label: 'set.school', help: 'set.school.help', keys: [], from: () => tf(settings.get().schoolMode ? 'from.changed' : 'from.shipped', { value: t('value.off') }),
    control: () => html``,
    wide: (s, update) => html`${textField(t('set.school.name'), s.schoolModeName, (v) => set({ schoolModeName: v }, 'school name'))}
      ${pinSupported()
        ? keyed(schoolSwitch, toggle(s.schoolModeName, s.schoolMode, async (v) => {
          if (await askPin(v)) set({ schoolMode: v }, v ? 'school on' : 'school off');
          // Cancelled: the switch already flipped itself, so build a fresh one.
          else schoolSwitch++;
          update();
        }, undefined, 'set-school'))
        : html`<p class="why">${t('set.school.insecure')}</p>`}`,
  },
  {
    id: 'appName', section: 'name', label: 'set.appName', keys: ['displayName'],
    // The draft keeps a half typed space; anything that changed the stored name since wins over it.
    control: (s) => textBox(t('set.appName'), nameDraft !== null && (nameDraft.trim() || SHIPPED_NAME) === s.displayName ? nameDraft : s.displayName, (v) => { nameDraft = v; set({ displayName: v }, `rename to ${v}`); }),
    wide: () => html`<p class="help">${tf('set.appName.help', { name: SHIPPED_NAME })}</p>`,
  },
  {
    id: 'dimSum', section: 'surprise', label: 'set.dimSum', help: 'set.dimSum.help',
    from: () => t('from.locked'),
    control: (_s, update) => sw(t('set.dimSum'), true, () => { toast(t('set.dimSum.locked')); update(); }),
  },
  {
    id: 'backup', section: 'data', label: 'set.backup', help: 'set.backup.help',
    control: () => html``,
    wide: (_s, update) => html`<div class="row">
      ${btn(t('set.export'), () => download('material-radicle-settings.json', exportSettings(), 'application/json'), { kind: 'tonal', icon: 'download' })}
      <label class="file-btn">${t('set.import')}<input type="file" accept="application/json,.json" @change=${async (e: Event) => { const input = e.target as HTMLInputElement; const f = input.files?.[0]; if (f) await importSettingsFile(f, update); input.value = ''; }}></label>
      ${btn(t('set.exportHistory'), () => download('material-radicle-history.json', JSON.stringify(history.all(), null, 2), 'application/json'), { kind: 'tonal', icon: 'history' })}</div>`,
  },
  {
    id: 'resetAll', section: 'data', label: 'set.resetAll', help: 'set.resetAll.help',
    control: (_s, update) => btn(t('set.resetAll'), async () => {
      if (await superConfirm(t('set.resetAll.what'), 'reset', t('set.resetAll.verb'))) { nameDraft = null; settings.reset(); record('setting', 'reset all'); resetBridgeCache(); refresh(); update(); }
    }, { kind: 'outlined', icon: 'restart_alt' }),
  },
];

export const ITEMS: SettingItem[] = EVERY.filter((i) => !phone()?.leftOut.settings.includes(i.id));

let scope: ReadonlySet<string> | null = null;
/** The website and the deploy app show only the settings that do something there. */
export const limitItems = (ids: string[] | null): void => { scope = ids && new Set(ids); };
export const activeItems = (): SettingItem[] => (scope ? ITEMS.filter((i) => scope!.has(i.id)) : ITEMS);
export const activeSections = (): SectionId[] => (scope || phone() ? SECTIONS.filter((id) => activeItems().some((i) => i.section === id)) : [...SECTIONS]);
