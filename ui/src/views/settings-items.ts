// Every setting, grouped by the task it helps with. The settings page, its search, per-setting reset
// and the command palette all read this one list.
import { html, nothing, TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { settings, Settings, SHIPPED_NAME, defaults } from '../settings';
import { t, tf } from '../i18n';
import { btn, toggle, select, slider, textField, info } from '../c';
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

export const SECTIONS = ['connection', 'appearance', 'language', 'wording', 'access', 'sound', 'time', 'schedules', 'school', 'name', 'surprise', 'help', 'data'] as const;
export type SectionId = (typeof SECTIONS)[number];
export const sectionTitle = (id: SectionId) => t(`settings.section.${id}`);

export interface SettingItem {
  id: string;
  section: SectionId;
  /** i18n keys, used both for the control and for search. */
  label: string;
  help?: string;
  /** The stored values this setting owns, for reset. `adhd.x` names one focus aid. */
  keys?: string[];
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

export const isChanged = (item: SettingItem, s: Settings) => (item.keys ?? []).some((k) => JSON.stringify(read(s, k)) !== JSON.stringify(read(defaults, k)));

export function resetItem(item: SettingItem): void {
  const s = settings.get();
  const patch: Record<string, any> = {};
  for (const k of item.keys ?? []) {
    if (k.startsWith('adhd.')) patch.adhd = { ...(patch.adhd ?? s.adhd), [k.slice(5)]: false };
    else patch[k] = (defaults as any)[k];
  }
  set(patch as Partial<Settings>, `reset ${item.id}`);
}

type BoolKey = 'dialogEmoji' | 'documentLabel' | 'demo' | 'sounds' | 'narration' | 'tidy' | 'tidyQuiet' | 'autoUpdate';
function onOff(id: string, section: SectionId, key: BoolKey, after?: () => void): SettingItem {
  const apply = (on: boolean) => { set({ [key]: on }, id); after?.(); };
  return {
    id, section, label: `set.${id}`, help: `set.${id}.help`, keys: [key],
    flip: { get: (s) => s[key], set: apply },
    control: (s) => toggle(t(`set.${id}`), s[key], apply, t(`set.${id}.help`)),
  };
}

function aid(name: keyof Settings['adhd']): SettingItem {
  const id = `aid-${name}`;
  const apply = (on: boolean) => set({ adhd: { ...settings.get().adhd, [name]: on } }, id);
  return {
    id, section: 'access', label: `set.${id}`, help: `set.${id}.help`, keys: [`adhd.${name}`],
    flip: { get: (s) => s.adhd[name], set: apply },
    control: (s) => toggle(t(`set.${id}`), s.adhd[name], apply, t(`set.${id}.help`)),
  };
}

function choice(id: string, section: SectionId, key: keyof Settings, options: () => [string, string][], helpKey?: string): SettingItem {
  return {
    id, section, label: `set.${id}`, help: helpKey, keys: [key],
    control: (s) => html`${select(t(`set.${id}`), String(s[key]), options(), (v) => set({ [key]: v } as Partial<Settings>, id), `set-${id}`)}${helpKey ? html`<p class="help">${t(helpKey)}</p>` : nothing}`,
  };
}

function range(id: string, section: SectionId, key: 'fontScale' | 'motionSpeed' | 'funnyEn' | 'funnyYue' | 'narrationRate' | 'narrationPitch', min: number, max: number, step: number, helpKey?: string): SettingItem {
  return {
    id, section, label: `set.${id}`, help: helpKey, keys: [key],
    control: (s) => html`${slider(t(`set.${id}`), s[key], min, max, step, (v) => set({ [key]: v }, id))}${helpKey ? html`<p class="help">${t(helpKey)}</p>` : nothing}`,
  };
}

let nameDraft: string | null = null;
// Changes when the School switch must be rebuilt from the stored value.
let schoolSwitch = 0;

const voiceOptions = (match: RegExp): [string, string][] => [['', t('set.voice.auto')], ...voices().filter((v) => match.test(v.lang)).map((v) => [v.voiceURI, `${v.name} (${v.lang})`] as [string, string])];
const ZONES = ['America/Toronto', 'device', 'UTC', 'America/Vancouver', 'America/New_York', 'Europe/London', 'Europe/Berlin', 'Asia/Hong_Kong', 'Asia/Tokyo', 'Asia/Kolkata', 'Australia/Sydney'];
const SEEDS = ['#5b5bd6', '#006a6a', '#b3261e', '#7d5260', '#386a20', '#8b5000', '#0061a4', '#6750a4'];

const validAddress = (v: string) => v === '' || /^https?:\/\/[^\s/]+(\/\S*)?$/i.test(v);

export async function importSettingsFile(file: File, update: () => void): Promise<void> {
  const r = parseSettingsImport(await file.text());
  if (!r.ok) { sound('invalid'); toast(`${t('set.import.failed')} ${r.error}`, { tone: 'error' }); return; }
  const notes = [tf('set.import.count', { count: Object.keys(r.patch).length })];
  if (r.rejected.length) notes.push(`${t('set.import.rejected')} ${r.rejected.join(', ')}`);
  if (r.unknown.length) notes.push(`${t('set.import.unknown')} ${r.unknown.join(', ')}`);
  if (!(await confirm(t('set.import'), notes.join(' '), t('set.import')))) return;
  set(r.patch, 'import');
  toast(t('set.import.done'));
  update();
}

export const ITEMS: SettingItem[] = [
  onOff('tidy', 'help', 'tidy'),
  {
    id: 'tidyHours', section: 'help', label: 'set.tidyHours', help: 'set.tidyHours.help', keys: ['tidyHours'],
    control: (s) => html`${select(t('set.tidyHours'), String(s.tidyHours), [3, 6, 12, 24].map((h) => [String(h), tf('set.tidyHours.value', { hours: h })] as [string, string]), (v) => set({ tidyHours: Number(v) }, 'tidy interval'), 'set-tidyHours')}<p class="help">${t('set.tidyHours.help')}</p>`,
  },
  onOff('tidyQuiet', 'help', 'tidyQuiet'),
  onOff('autoUpdate', 'help', 'autoUpdate'),
  {
    id: 'tour', section: 'help', label: 'set.tour', help: 'set.tour.help',
    control: () => html`<p>${t('set.tour.help')}</p><div class="row">${btn(t('tour.take'), () => startTour(0), { kind: 'tonal', icon: 'tour' })}</div>`,
  },
  {
    id: 'api', section: 'connection', label: 'set.api', help: 'set.api.help', keys: ['apiBase'],
    control: (s) => html`${textField(t('set.api'), s.apiBase, (v) => set({ apiBase: v.trim() }, 'api address'), { supporting: `${t('set.api.inUse')} ${apiBase() || location.origin}` })}
      <p class="regex-error" role="status">${validAddress(s.apiBase) ? '' : t('set.api.bad')}</p>
      <div class="row">${btn(t('set.api.test'), async () => {
        try { await api.root(); toast(t('set.api.ok')); }
        catch (e) { toast(e instanceof Error && e.message ? e.message : t('set.api.none'), { tone: 'error' }); }
      }, { kind: 'tonal', icon: 'network_check' })}${btn(t('set.api.reload'), () => { resetBridgeCache(); refresh(); }, { kind: 'text', icon: 'refresh' })}${info(t('set.api.help'), { steps: [t('guide.api.step1'), t('guide.api.step2')], example: 'http://127.0.0.1:8080', tryOut: { label: t('set.api'), check: (v) => (validAddress(v) ? t('guide.ok') : t('set.api.bad')) } })}</div>`,
  },
  onOff('demo', 'connection', 'demo', () => { resetBridgeCache(); refresh(); }),
  choice('look', 'appearance', 'look', () => [['modern', t('set.look.modern')], ['plain', t('set.look.plain')]], 'set.look.help'),
  choice('theme', 'appearance', 'theme', () => [['system', t('set.system')], ['light', t('set.theme.light')], ['dark', t('set.theme.dark')]]),
  {
    id: 'colour', section: 'appearance', label: 'set.colour', help: 'set.colour.help', keys: ['seedColor'],
    control: (s) => html`<label class="row-control"><span class="text"><span class="label">${t('set.colour')}</span><span class="help">${t('set.colour.help')} ${s.seedColor}</span></span><input type="color" .value=${s.seedColor} @change=${(e: Event) => set({ seedColor: (e.target as HTMLInputElement).value }, 'seed colour')}></label>
      <div class="swatches" role="group" aria-label=${t('set.colour')}>${SEEDS.map((c) => html`<button class="swatch" style="background:${c}" aria-label="${t('set.colour')} ${c}" aria-pressed=${String(c === s.seedColor)} @click=${() => set({ seedColor: c }, 'seed colour')}></button>`)}</div>`,
  },
  choice('density', 'appearance', 'density', () => [['comfortable', t('set.density.comfortable')], ['compact', t('set.density.compact')]]),
  range('textSize', 'appearance', 'fontScale', 0.8, 1.6, 0.1),
  choice('motion', 'appearance', 'reducedMotion', () => [['system', t('set.system')], ['on', t('set.motion.reduce')], ['off', t('set.motion.full')]]),
  range('motionSpeed', 'appearance', 'motionSpeed', 0.5, 2, 0.1, 'set.motionSpeed.help'),
  choice('language', 'language', 'language', () => [['en', 'English'], ['yue', '廣東話（香港繁體中文）'], ['both', 'Both · 雙語']], 'set.language.help'),
  range('funnyEn', 'language', 'funnyEn', 1, 5, 1, 'set.funny.help'),
  range('funnyYue', 'language', 'funnyYue', 1, 5, 1, 'set.funny.help'),
  onOff('dialogEmoji', 'language', 'dialogEmoji'),
  onOff('documentLabel', 'language', 'documentLabel'),
  {
    id: 'wording', section: 'wording', label: 'set.wording', help: 'set.wording.help',
    control: (_s, update) => {
      const v = loadVocabulary();
      return html`<p>${t('set.wording.help')}</p>
        <p class="help">${tf('set.wording.limits', { kb: LIMITS.bytes / 1024, depth: LIMITS.depth, key: LIMITS.keyLength, value: LIMITS.valueLength })}</p>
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
  onOff('sounds', 'sound', 'sounds'),
  onOff('narration', 'sound', 'narration'),
  { ...choice('voiceEn', 'sound', 'narrationVoiceEn', () => voiceOptions(/^en/i)) },
  { ...choice('voiceYue', 'sound', 'narrationVoiceYue', () => voiceOptions(/^(yue|zh-HK)/i)) },
  range('rate', 'sound', 'narrationRate', 0.5, 2, 0.1),
  range('pitch', 'sound', 'narrationPitch', 0, 2, 0.1),
  {
    id: 'zone', section: 'time', label: 'set.zone', help: 'set.zone.help', keys: ['timeZone'],
    control: (s) => {
      const zones = ZONES.includes(s.timeZone) ? ZONES : [...ZONES, s.timeZone];
      return html`${select(t('set.zone'), s.timeZone, zones.map((z) => [z, z === 'device' ? t('set.zone.device') : z] as [string, string]), (v) => set({ timeZone: v }, 'time zone'), 'set-zone')}
        <p class="help">${t('set.zone.help')} ${formatTime(Date.now())}</p>`;
    },
  },
  choice('clock', 'time', 'clock', () => [['24', t('set.clock.24')], ['12', t('set.clock.12')]]),
  { id: 'schedules', section: 'schedules', label: 'set.schedules', help: 'set.schedules.help', keys: ['schedules'], control: (s, update) => schedules(s, update) },
  {
    id: 'school', section: 'school', label: 'set.school', help: 'set.school.help',
    control: (s, update) => html`${textField(t('set.school.name'), s.schoolModeName, (v) => set({ schoolModeName: v }, 'school name'))}
      ${pinSupported()
        ? keyed(schoolSwitch, toggle(s.schoolModeName, s.schoolMode, async (v) => {
          if (await askPin(v)) set({ schoolMode: v }, v ? 'school on' : 'school off');
          // Cancelled: the switch already flipped itself, so build a fresh one.
          else schoolSwitch++;
          update();
        }, t('set.school.help'), 'set-school'))
        : html`<p class="why">${t('set.school.insecure')}</p>`}`,
  },
  {
    id: 'appName', section: 'name', label: 'set.appName', keys: ['displayName'],
    control: (s, update) => html`${textField(t('set.appName'), nameDraft ?? s.displayName, (v) => { nameDraft = v; set({ displayName: v }, `rename to ${v}`); }, { supporting: tf('set.appName.help', { name: SHIPPED_NAME }) })}
      ${btn(t('set.appName.reset'), () => { nameDraft = null; set({ displayName: SHIPPED_NAME }, 'rename reset'); update(); }, { kind: 'text' })}`,
  },
  {
    id: 'dimSum', section: 'surprise', label: 'set.dimSum', help: 'set.dimSum.help',
    control: (_s, update) => html`<p>${t('set.dimSum.help')}</p>${toggle(t('set.dimSum'), true, () => { toast(t('set.dimSum.locked')); update(); }, t('set.dimSum.locked'))}`,
  },
  {
    id: 'backup', section: 'data', label: 'set.backup', help: 'set.backup.help',
    control: (_s, update) => html`<p>${t('set.backup.help')}</p><div class="row">
      ${btn(t('set.export'), () => download('material-radicle-settings.json', exportSettings(), 'application/json'), { kind: 'tonal', icon: 'download' })}
      <label class="file-btn">${t('set.import')}<input type="file" accept="application/json,.json" @change=${async (e: Event) => { const input = e.target as HTMLInputElement; const f = input.files?.[0]; if (f) await importSettingsFile(f, update); input.value = ''; }}></label>
      ${btn(t('set.exportHistory'), () => download('material-radicle-history.json', JSON.stringify(history.all(), null, 2), 'application/json'), { kind: 'tonal', icon: 'history' })}</div>`,
  },
  {
    id: 'resetAll', section: 'data', label: 'set.resetAll', help: 'set.resetAll.help',
    control: (_s, update) => html`<p>${t('set.resetAll.help')}</p><div class="row">${btn(t('set.resetAll'), async () => {
      if (await superConfirm(t('set.resetAll.what'), 'reset', t('set.resetAll.verb'))) { nameDraft = null; settings.reset(); record('setting', 'reset all'); update(); }
    }, { kind: 'outlined', icon: 'restart_alt' })}</div>`,
  },
];
