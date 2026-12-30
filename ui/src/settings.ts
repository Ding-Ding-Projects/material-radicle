// Persisted, versioned settings. Every value here is a user choice; nothing is sent anywhere.
import { own } from './storage-key';
import { WorkspacePrefs, workspaceDefaults, sanitizeWorkspace } from './workspace-prefs';
import { DEFAULT_MOTION, MotionPrefs, sanitizeMotion } from './motion-model';

export type LanguageMode = 'en' | 'yue' | 'both';
export type ThemeMode = 'system' | 'light' | 'dark';
export type Density = 'comfortable' | 'compact';

export interface Settings {
  version: 1;
  look: 'modern' | 'plain';
  words: 'radicle' | 'github';
  language: LanguageMode;
  funnyEn: number;
  funnyYue: number;
  dialogEmoji: boolean;
  theme: ThemeMode;
  seedColor: string;
  /** Which edition of the look this record was saved with. 3 is Google's Material look, in Google's blue; 2 was green glass, and before it the shipped accent was indigo. */
  lookEdition: number;
  density: Density;
  fontScale: number;
  reducedMotion: 'system' | 'on' | 'off';
  sounds: boolean;
  narration: boolean;
  narrationRate: number;
  narrationPitch: number;
  narrationVoiceEn: string;
  narrationVoiceYue: string;
  displayName: string;
  schoolMode: boolean;
  schoolModeName: string;
  adhd: { focus: boolean; lowStimulation: boolean; timeAwareness: boolean; oneThing: boolean; momentum: boolean };
  apiBase: string;
  demo: boolean;
  documentLabel: boolean;
  openTabs: string[];
  pinnedTabs: string[];
  recentCommands: string[];
  timeZone: string; // an IANA zone, or 'device' for this device's own zone
  clock: '24' | '12';
  motionSpeed: number; // 0.5 (slow) to 2 (fast)
  everOffered: string[];
  closedTabs: string[];
  onboarded: boolean;
  tourDone: boolean;
  lastCleanReminder: number;
  /** Tidy reminder, automatic updates, and where the tour and setup were left. */
  tidy: boolean; tidyHours: number; tidyQuiet: boolean; tidySince: number; autoUpdate: boolean; tourStep: number; setupStep: number;
  schedules: ScheduleRule[];
  favourites: string[];
  locks: string[];
  workspace: WorkspacePrefs;
  contrast: boolean;
  strongFocus: boolean;
  largeTargets: boolean;
  accessButton: boolean;
  motion: MotionPrefs;
}

export const RULE_KEYS = ['look', 'theme', 'language', 'density', 'seedColor', 'reducedMotion', 'fontScale', 'displayName'] as const;

/** Says whether an outside source currently switches a rule on, and with which value. */
export type RuleGate = (rule: ScheduleRule) => { on: boolean; value?: string };
let gate: RuleGate = () => ({ on: false });
export const setRuleGate = (g: RuleGate) => { gate = g; };

export interface ScheduleRule {
  id: string;
  key: (typeof RULE_KEYS)[number];
  name?: string;
  startDate?: string; // YYYY-MM-DD, inclusive
  endDate?: string;
  source?: 'time' | 'api' | 'ha'; // a condition on top of the times; absent means time only
  url?: string; // API address, or the Home Assistant base address
  entity?: string; // Home Assistant boolean entity id
  value: string;
  from: string; // HH:MM local time
  to: string; // HH:MM local time, may cross midnight
  days: number[]; // 0 = Sunday; empty = every day
  enabled: boolean;
}

export const SHIPPED_NAME = 'Material Radicle';
export const STORAGE_KEY = own('material-radicle.settings.v1');

export const defaults: Settings = {
  version: 1,
  look: 'modern',
  words: 'radicle',
  language: 'en',
  funnyEn: 5,
  funnyYue: 5,
  dialogEmoji: true,
  theme: 'system',
  seedColor: '#0b57d0',
  lookEdition: 3,
  density: 'comfortable',
  fontScale: 1,
  reducedMotion: 'system',
  sounds: true,
  narration: false,
  narrationRate: 1,
  narrationPitch: 1,
  narrationVoiceEn: '',
  narrationVoiceYue: '',
  displayName: SHIPPED_NAME,
  schoolMode: false,
  schoolModeName: 'School mode',
  adhd: { focus: false, lowStimulation: false, timeAwareness: false, oneThing: false, momentum: false },
  apiBase: '',
  demo: false,
  documentLabel: true,
  openTabs: [],
  pinnedTabs: [],
  recentCommands: [],
  timeZone: 'America/Toronto',
  clock: '24',
  motionSpeed: 1,
  everOffered: [],
  closedTabs: [],
  onboarded: false,
  tourDone: false,
  lastCleanReminder: 0,
  tidy: true, tidyHours: 3, tidyQuiet: false, tidySince: 0, autoUpdate: true, tourStep: 0, setupStep: 0,
  schedules: [],
  favourites: [],
  locks: [],
  workspace: workspaceDefaults,
  contrast: false,
  strongFocus: false,
  largeTargets: false,
  accessButton: true,
  motion: DEFAULT_MOTION,
};

type Listener = (s: Settings, changed: (keyof Settings)[]) => void;

function clamp(n: unknown, lo: number, hi: number, fallback: number): number {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return Math.min(hi, Math.max(lo, v));
}

/** Validates a stored record field by field, so one bad value never resets everything else. */
export function sanitize(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const pick = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  const str = (v: unknown, d: string, max = 200) => (typeof v === 'string' && v.length <= max ? v : d);
  const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 200) : []);
  const adhd = (r.adhd && typeof r.adhd === 'object' ? r.adhd : {}) as Record<string, unknown>;
  return {
    version: 1,
    look: pick(r.look, ['modern', 'plain'] as const, defaults.look),
    words: pick(r.words, ['radicle', 'github'] as const, 'radicle'),
    language: pick(r.language, ['en', 'yue', 'both'] as const, defaults.language),
    funnyEn: Math.round(clamp(r.funnyEn, 1, 5, defaults.funnyEn)),
    funnyYue: Math.round(clamp(r.funnyYue, 1, 5, defaults.funnyYue)),
    dialogEmoji: bool(r.dialogEmoji, defaults.dialogEmoji),
    theme: pick(r.theme, ['system', 'light', 'dark'] as const, defaults.theme),
    // An older record that still holds the old shipped accent gets the new one; a colour someone chose stays.
    seedColor: /^#[0-9a-f]{6}$/i.test(String(r.seedColor)) && !(r.version === 1 && ((!(r.lookEdition >= 2) && r.seedColor === '#5b5bd6') || (r.lookEdition === 2 && r.seedColor === '#0b6e63'))) ? String(r.seedColor) : defaults.seedColor,
    lookEdition: 3,
    density: pick(r.density, ['comfortable', 'compact'] as const, defaults.density),
    fontScale: clamp(r.fontScale, 0.8, 1.6, 1),
    reducedMotion: pick(r.reducedMotion, ['system', 'on', 'off'] as const, 'system'),
    sounds: bool(r.sounds, true),
    narration: bool(r.narration, false),
    narrationRate: clamp(r.narrationRate, 0.5, 2, 1),
    narrationPitch: clamp(r.narrationPitch, 0, 2, 1),
    narrationVoiceEn: str(r.narrationVoiceEn, ''),
    narrationVoiceYue: str(r.narrationVoiceYue, ''),
    displayName: str(r.displayName, SHIPPED_NAME, 60).trim() || SHIPPED_NAME,
    schoolMode: bool(r.schoolMode, false),
    schoolModeName: str(r.schoolModeName, 'School mode', 40).trim() || 'School mode',
    adhd: {
      focus: bool(adhd.focus, false),
      lowStimulation: bool(adhd.lowStimulation, false),
      timeAwareness: bool(adhd.timeAwareness, false),
      oneThing: bool(adhd.oneThing, false),
      momentum: bool(adhd.momentum, false),
    },
    apiBase: str(r.apiBase, '', 500),
    demo: bool(r.demo, false),
    documentLabel: bool(r.documentLabel, true),
    openTabs: strList(r.openTabs),
    pinnedTabs: strList(r.pinnedTabs),
    recentCommands: strList(r.recentCommands).slice(0, 8),
    timeZone: validZone(r.timeZone) ? r.timeZone : defaults.timeZone,
    clock: pick(r.clock, ['24', '12'] as const, '24'),
    motionSpeed: clamp(r.motionSpeed, 0.5, 2, 1),
    everOffered: strList(r.everOffered),
    closedTabs: strList(r.closedTabs),
    onboarded: bool(r.onboarded, false),
    tourDone: bool(r.tourDone, false),
    lastCleanReminder: typeof r.lastCleanReminder === 'number' ? r.lastCleanReminder : 0,
    tidy: bool(r.tidy, true), tidyHours: [3, 6, 12, 24].includes(r.tidyHours as number) ? (r.tidyHours as number) : 3, tidyQuiet: bool(r.tidyQuiet, false),
    tidySince: typeof r.tidySince === 'number' ? r.tidySince : 0, autoUpdate: bool(r.autoUpdate, true),
    tourStep: typeof r.tourStep === 'number' ? r.tourStep : 0, setupStep: typeof r.setupStep === 'number' ? r.setupStep : 0,
    schedules: Array.isArray(r.schedules) ? r.schedules.filter(validRule).slice(0, 50) : [],
    favourites: strList(r.favourites),
    locks: strList(r.locks),
    workspace: sanitizeWorkspace(r.workspace),
    contrast: bool(r.contrast, false),
    strongFocus: bool(r.strongFocus, false),
    largeTargets: bool(r.largeTargets, false),
    accessButton: bool(r.accessButton, true),
    motion: sanitizeMotion(r.motion),
  };
}

export function validZone(z: unknown): z is string {
  if (typeof z !== 'string' || z.length > 60) return false;
  if (z === 'device') return true;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: z });
    return true;
  } catch {
    return false;
  }
}

function validRule(x: any): x is ScheduleRule {
  return (
    x && typeof x.id === 'string' && (RULE_KEYS as readonly string[]).includes(x.key) && typeof x.value === 'string' && x.value.length <= 60 &&
    [x.startDate, x.endDate].every((d) => d === undefined || d === '' || /^\d{4}-\d\d-\d\d$/.test(d)) && (x.source === undefined || ['time', 'api', 'ha'].includes(x.source)) &&
    [x.name, x.url, x.entity].every((v) => v === undefined || (typeof v === 'string' && v.length <= 300)) &&
    /^\d\d:\d\d$/.test(x.from) && /^\d\d:\d\d$/.test(x.to) && Array.isArray(x.days) && typeof x.enabled === 'boolean'
  );
}

/** Returns the value a schedule rule imposes right now, or undefined. Rules later in the list win. */
export function scheduledOverrides(rules: ScheduleRule[], now = new Date()): Partial<Settings> {
  const out: Partial<Record<string, string>> = {};
  const minutes = now.getHours() * 60 + now.getMinutes();
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  for (const r of rules) {
    if (!r.enabled) continue;
    const from = toMin(r.from);
    const to = toMin(r.to);
    const crosses = to <= from;
    // For a rule that crosses midnight, the part after midnight belongs to the previous day's rule.
    const inWindow = crosses ? minutes >= from || minutes < to : minutes >= from && minutes < to;
    if (!inWindow) continue;
    const day = crosses && minutes < to ? (now.getDay() + 6) % 7 : now.getDay();
    if (r.days.length && !r.days.includes(day)) continue;
    const started = new Date(now.getTime() - (crosses && minutes < to ? 86_400_000 : 0));
    const date = `${started.getFullYear()}-${String(started.getMonth() + 1).padStart(2, '0')}-${String(started.getDate()).padStart(2, '0')}`;
    if ((r.startDate && date < r.startDate) || (r.endDate && date > r.endDate)) continue;
    let value = r.value;
    if (r.source && r.source !== 'time') {
      const outside = gate(r);
      if (!outside.on) continue;
      value = outside.value ?? value;
    }
    out[r.key] = value;
  }
  return sanitizePartial(out);
}

function sanitizePartial(o: Partial<Record<string, string>>): Partial<Settings> {
  // Asked for on every translated word; with no schedule running there is nothing to check.
  if (!Object.keys(o).length) return {};
  const s = sanitize({ ...defaults, ...o, ...(o.fontScale ? { fontScale: Number(o.fontScale) } : {}) });
  const result: Partial<Settings> = {};
  for (const k of Object.keys(o) as (keyof Settings)[]) (result as any)[k] = (s as any)[k];
  return result;
}

class Store {
  private value: Settings;
  private listeners = new Set<Listener>();
  constructor() {
    let raw: unknown = undefined;
    try {
      raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    } catch {
      raw = undefined;
    }
    this.value = sanitize(raw ?? defaults);
  }
  get(): Settings {
    return this.value;
  }
  /** The settings in effect: the saved base values with any active schedule applied on top. */
  effective(): Settings {
    return { ...this.value, ...scheduledOverrides(this.value.schedules) };
  }
  set(patch: Partial<Settings>): void {
    const next = sanitize({ ...this.value, ...patch });
    const changed = (Object.keys(patch) as (keyof Settings)[]).filter(
      (k) => JSON.stringify((this.value as any)[k]) !== JSON.stringify((next as any)[k]),
    );
    this.value = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage full or blocked: the setting still applies for this session */
    }
    if (changed.length) for (const l of this.listeners) l(next, changed);
  }
  /** Every choice back to default. Tabs, favourites and the School mode lock are not choices and stay. */
  reset(): void {
    const { openTabs, pinnedTabs, closedTabs, everOffered, favourites, locks, onboarded, tourDone, schoolMode, schoolModeName } = this.value;
    this.set({ ...defaults, openTabs, pinnedTabs, closedTabs, everOffered, favourites, locks, onboarded, tourDone, schoolMode, schoolModeName });
  }
  /** Reads the saved record again, after another tab of this app wrote it. */
  reload(): void {
    let raw: unknown;
    try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'); } catch { return; }
    if (!raw) return;
    const next = sanitize(raw);
    const changed = (Object.keys(next) as (keyof Settings)[]).filter((k) => JSON.stringify(this.value[k]) !== JSON.stringify(next[k]));
    this.value = next;
    if (changed.length) for (const l of this.listeners) l(next, changed);
  }
  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

export const settings = new Store();
