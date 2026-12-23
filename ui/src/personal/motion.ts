// The animation and transition editor's model: every kind of movement in the app, its values, the
// ready profiles, and the style sheet they become. Reduced motion always wins.
import { createStore, obj, num } from './store';

export interface Motion { on: boolean; duration: number; delay: number; stagger: number; easing: [number, number, number, number]; distance: number; scale: number }
type Mode = 'enter' | 'change' | 'loop';
export interface Kind { id: string; en: string; yue: string; selector: string; mode: Mode; base: Partial<Motion> }

export const KINDS: Kind[] = [
  { id: 'page', en: 'Page', yue: '頁面', selector: 'main#content', mode: 'enter', base: { duration: 450, distance: 12 } },
  { id: 'list', en: 'List items', yue: '清單項目', selector: 'ul.notices > li, .repo-grid > *, ul.personal-list > li, ol.history > li', mode: 'enter', base: { duration: 320, stagger: 40, distance: 8 } },
  { id: 'card', en: 'Panels', yue: '面板', selector: '.card', mode: 'enter', base: { duration: 500, stagger: 50, distance: 12 } },
  { id: 'dialog', en: 'Dialogs', yue: '對話框', selector: '.sheet, .super-confirm, .onboarding', mode: 'enter', base: { duration: 350, scale: 92, easing: [0.34, 1.56, 0.64, 1] } },
  { id: 'menu', en: 'Menus', yue: '選單', selector: '.context-menu', mode: 'enter', base: { duration: 160, scale: 96 } },
  { id: 'sheet', en: 'Sheets', yue: '彈出搜尋', selector: '.palette, .float-panel', mode: 'enter', base: { duration: 280, distance: 16 } },
  { id: 'tip', en: 'Tooltips', yue: '提示卡', selector: '.explainer', mode: 'enter', base: { duration: 120, distance: 4 } },
  { id: 'toast', en: 'Messages', yue: '訊息', selector: '.toast', mode: 'enter', base: { duration: 240, distance: 24 } },
  { id: 'switch', en: 'Switches', yue: '開關', selector: 'md-switch, md-filter-chip', mode: 'change', base: { duration: 200 } },
  { id: 'chart', en: 'Charts', yue: '圖表', selector: '.chart, svg.graph', mode: 'enter', base: { duration: 700 } },
  { id: 'progress', en: 'Progress', yue: '進度條', selector: 'md-linear-progress, progress', mode: 'loop', base: { duration: 1800 } },
  { id: 'live', en: 'Live pulse', yue: '即時脈動', selector: '.busy md-icon, .live-dot', mode: 'loop', base: { duration: 1000 } },
  { id: 'tabs', en: 'Tab changes', yue: '分頁切換', selector: '.tab, .tab a', mode: 'change', base: { duration: 200 } },
  { id: 'hover', en: 'Hover lift', yue: '指住浮起', selector: '.card', mode: 'change', base: { duration: 150, distance: 3 } },
  { id: 'shine', en: 'Main action light', yue: '主要掣流光', selector: '.shine::after', mode: 'loop', base: { duration: 6000 } },
  { id: 'drumroll', en: 'Actions off reveal', yue: 'Actions 停用揭曉', selector: '.drumroll-card', mode: 'enter', base: { duration: 600, scale: 80, easing: [0.34, 1.56, 0.64, 1] } },
];

const BASE: Motion = { on: true, duration: 300, delay: 0, stagger: 0, easing: [0.2, 0, 0, 1], distance: 0, scale: 100 };
export const standardFor = (k: Kind): Motion => ({ ...BASE, ...k.base });

export type ProfileId = 'calm' | 'standard' | 'expressive' | 'playful';
export const PROFILES: Record<ProfileId, (m: Motion) => Motion> = {
  calm: (m) => ({ ...m, duration: Math.round(m.duration * 0.6), stagger: 0, distance: 0, scale: 100, easing: [0.4, 0, 0.2, 1] }),
  standard: (m) => m,
  expressive: (m) => ({ ...m, duration: Math.round(m.duration * 1.35), distance: Math.round(m.distance * 1.5), easing: [0.34, 1.3, 0.64, 1] }),
  playful: (m) => ({ ...m, duration: Math.round(m.duration * 1.5), stagger: Math.round(m.stagger * 1.6), distance: Math.round(m.distance * 2.5), scale: m.scale === 100 ? 96 : m.scale - 6, easing: [0.34, 1.8, 0.64, 1] }),
};
export const EASINGS: Record<string, Motion['easing']> = { standard: [0.2, 0, 0, 1], strong: [0.05, 0.7, 0.1, 1], spring: [0.34, 1.56, 0.64, 1], even: [0, 0, 1, 1] };

export interface MotionSettings { on: boolean; kinds: Record<string, Motion>; mine: Record<string, Motion> | null }

export function cleanMotion(raw: unknown, d: Motion): Motion {
  const r = obj(raw);
  const e = Array.isArray(r.easing) && r.easing.length === 4 ? r.easing : d.easing;
  return {
    on: typeof r.on === 'boolean' ? r.on : d.on,
    duration: num(r.duration, 0, 10000, d.duration),
    delay: num(r.delay, 0, 3000, d.delay),
    stagger: num(r.stagger, 0, 500, d.stagger),
    easing: [num(e[0], 0, 1, d.easing[0]), num(e[1], -1, 2, d.easing[1]), num(e[2], 0, 1, d.easing[2]), num(e[3], -1, 2, d.easing[3])],
    distance: num(r.distance, 0, 200, d.distance),
    scale: num(r.scale, 50, 150, d.scale),
  };
}
const cleanKinds = (raw: unknown) => Object.fromEntries(KINDS.map((k) => [k.id, cleanMotion(obj(raw)[k.id], standardFor(k))]));

export const motionStore = createStore<MotionSettings>('material-radicle.motion.v1', (raw) => {
  const r = obj(raw);
  return { on: r.on !== false, kinds: cleanKinds(r.kinds), mine: r.mine ? cleanKinds(r.mine) : null };
});

export const profileKinds = (p: ProfileId) => Object.fromEntries(KINDS.map((k) => [k.id, PROFILES[p](standardFor(k))]));
export function currentProfile(s: MotionSettings): ProfileId | 'mine' | 'custom' {
  const now = JSON.stringify(s.kinds);
  for (const p of Object.keys(PROFILES) as ProfileId[]) if (JSON.stringify(cleanKinds(profileKinds(p))) === now) return p;
  return s.mine && JSON.stringify(s.mine) === now ? 'mine' : 'custom';
}

export const exportMotion = () => JSON.stringify({ format: 'material-radicle-motion', version: 1, on: motionStore.get().on, kinds: motionStore.get().kinds }, null, 2);
/** Returns the reason a file is refused, or null after it has been applied. */
export function importMotion(source: string): string | null {
  if (source.length > 64 * 1024) return 'The file is larger than 64 KiB.';
  let raw: any;
  try { raw = JSON.parse(source); } catch { return 'The file is not valid JSON.'; }
  if (raw?.format !== 'material-radicle-motion' || raw.version !== 1) return 'This is not a version 1 animation file.';
  const unknown = Object.keys(obj(raw.kinds)).filter((k) => !KINDS.some((x) => x.id === k));
  if (unknown.length) return `Unknown kinds: ${unknown.slice(0, 5).join(', ')}`;
  motionStore.update((s) => ({ ...s, on: raw.on !== false, kinds: cleanKinds(raw.kinds) }));
  return null;
}

/** The style sheet for the current values. `speed` shortens every time; `reduced` removes movement. */
export function motionCss(s: MotionSettings, speed: number, reduced: boolean): string {
  if (reduced || !s.on) return '*, *::before, *::after { animation: none !important; transition: none !important; }';
  const ms = (v: number) => `${Math.round(v / speed)}ms`;
  return KINDS.map((k) => {
    const m = s.kinds[k.id];
    const curve = `cubic-bezier(${m.easing.join(', ')})`;
    const each = (suffix: string) => k.selector.split(',').map((x) => `${x.trim()}${suffix}`).join(', ');
    if (k.id === 'hover') return m.on ? `${k.selector} { transition: transform ${ms(m.duration)} ${curve} ${ms(m.delay)}; }\n${each(':hover')} { transform: translateY(-${m.distance}px) scale(${m.scale / 100}); }` : '';
    if (!m.on) return `${k.selector} { animation: none !important; transition: none !important; }`;
    if (k.mode === 'change') return `${k.selector} { transition-duration: ${ms(m.duration)} !important; transition-timing-function: ${curve}; transition-delay: ${ms(m.delay)}; --md-switch-duration: ${ms(m.duration)}; }`;
    if (k.mode === 'loop') return `${k.selector} { animation-duration: ${ms(m.duration)} !important; animation-timing-function: ${curve}; animation-delay: ${ms(m.delay)}; }`;
    const frames = `@keyframes mr-${k.id} { from { opacity: 0; translate: 0 ${m.distance}px; scale: ${m.scale / 100}; } }`;
    const rule = `${k.selector} { animation: mr-${k.id} ${ms(m.duration)} ${curve} ${ms(m.delay)} backwards !important; }`;
    const steps = m.stagger ? Array.from({ length: 10 }, (_, i) => `${each(`:nth-child(${i + 2})`)} { animation-delay: ${ms(m.delay + (i + 1) * m.stagger)} !important; }`).join('\n') : '';
    return `${frames}\n${rule}\n${steps}`;
  }).join('\n');
}
