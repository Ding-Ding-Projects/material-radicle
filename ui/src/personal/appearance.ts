// Per-element appearance: what can be changed, how it is stored, and the style sheet it becomes.
// Changes are layers over the app's own look. Nothing in the page is rewritten, so every change can
// be undone and the element keeps its identity.
import { createStore, obj, num, text } from './store';

export const STATES = ['default', 'hover', 'focus', 'active', 'disabled'] as const;
export type State = (typeof STATES)[number];
const PSEUDO: Record<State, string> = { default: '', hover: ':hover', focus: ':focus-visible', active: ':active', disabled: ':is(:disabled, [aria-disabled="true"])' };

export interface Property { id: string; en: string; yue: string; group: 'type' | 'colour' | 'box' | 'effect' | 'motion'; kind: 'text' | 'colour' | 'number' | 'choice' | 'flag'; css: (v: string) => string; options?: string[]; min?: number; max?: number; step?: number }

const n = (id: string, en: string, yue: string, group: Property['group'], cssName: string, unit: string, min: number, max: number, step = 1): Property => ({ id, en, yue, group, kind: 'number', min, max, step, css: (v) => `${cssName}: ${v}${unit}` });
const c = (id: string, en: string, yue: string, group: Property['group'], make: (v: string) => string): Property => ({ id, en, yue, group, kind: 'colour', css: make });
const ch = (id: string, en: string, yue: string, group: Property['group'], cssName: string, options: string[]): Property => ({ id, en, yue, group, kind: 'choice', options, css: (v) => `${cssName}: ${v}` });
const flag = (id: string, en: string, yue: string, css: string): Property => ({ id, en, yue, group: 'type', kind: 'flag', css: () => css });

export const PROPERTIES: Property[] = [
  ch('family', 'Font', '字型', 'type', 'font-family', ['system-ui', 'serif', 'sans-serif', 'monospace', 'cursive', '"Roboto Flex Variable"', '"Roboto Mono Variable"']),
  n('size', 'Size (px)', '字號 (px)', 'type', 'font-size', 'px', 8, 72),
  n('weight', 'Weight', '粗幼', 'type', 'font-weight', '', 100, 900, 100),
  flag('italic', 'Italic', '斜體', 'font-style: italic'),
  flag('oblique', 'Oblique', '傾斜', 'font-style: oblique 10deg'),
  { id: 'decoration', en: 'Line through or under', yue: '底線同刪除線', group: 'type', kind: 'choice', options: ['underline', 'line-through', 'line-through double', 'overline', 'underline line-through'], css: (v) => `text-decoration: ${v}` },
  ch('transform', 'Capitals', '大小寫', 'type', 'text-transform', ['uppercase', 'lowercase', 'capitalize', 'none']),
  ch('variant', 'Small caps', '小型大寫', 'type', 'font-variant', ['small-caps', 'normal']),
  ch('position', 'Superscript or subscript', '上標下標', 'type', 'vertical-align', ['super', 'sub', 'baseline']),
  c('highlight', 'Highlight', '螢光底', 'type', (v) => `background-color: ${v}`),
  c('outline', 'Text outline', '字邊', 'effect', (v) => `-webkit-text-stroke: 1px ${v}`),
  c('textShadow', 'Text shadow', '字影', 'effect', (v) => `text-shadow: 1px 2px 4px ${v}`),
  c('glow', 'Glow', '光暈', 'effect', (v) => `box-shadow: 0 0 14px 2px ${v}`),
  n('letter', 'Letter spacing (px)', '字距 (px)', 'type', 'letter-spacing', 'px', -3, 12, 0.5),
  n('word', 'Word spacing (px)', '詞距 (px)', 'type', 'word-spacing', 'px', -4, 24),
  n('line', 'Line height', '行高', 'type', 'line-height', '', 0.8, 3, 0.1),
  { id: 'baseline', en: 'Baseline offset (px)', yue: '基線偏移 (px)', group: 'type', kind: 'number', min: -20, max: 20, css: (v) => `position: relative; top: ${-Number(v)}px` },
  ch('align', 'Alignment', '對齊', 'type', 'text-align', ['start', 'center', 'end', 'justify']),
  ch('direction', 'Direction', '方向', 'type', 'direction', ['ltr', 'rtl']),
  c('colour', 'Text colour', '文字顏色', 'colour', (v) => `color: ${v}; --md-sys-color-primary: ${v}`),
  c('background', 'Background', '背景', 'colour', (v) => `background-color: ${v}`),
  c('border', 'Border colour', '框線顏色', 'box', (v) => `border: 1px solid ${v}`),
  n('radius', 'Corner radius (px)', '圓角 (px)', 'box', 'border-radius', 'px', 0, 60),
  n('padding', 'Padding (px)', '內距 (px)', 'box', 'padding', 'px', 0, 60),
  n('elevation', 'Elevation', '浮起高度', 'effect', 'filter', '', 0, 5),
  n('opacity', 'Opacity (%)', '不透明度 (%)', 'effect', 'opacity', '%', 10, 100),
  ch('enter', 'Entrance', '出場動畫', 'motion', 'animation-name', ['mr-el-fade', 'mr-el-rise', 'mr-el-pop']),
  n('enterDuration', 'Duration (ms)', '時長 (ms)', 'motion', 'animation-duration', 'ms', 0, 5000, 50),
  n('enterDelay', 'Delay (ms)', '延遲 (ms)', 'motion', 'animation-delay', 'ms', 0, 3000, 50),
  ch('easing', 'Easing', '緩動曲線', 'motion', 'animation-timing-function', ['linear', 'ease', 'ease-in-out', 'cubic-bezier(.34,1.56,.64,1)', 'steps(6)']),
  ch('iterations', 'Repeat', '重複', 'motion', 'animation-iteration-count', ['1', '2', '3', 'infinite']),
];
PROPERTIES.find((p) => p.id === 'elevation')!.css = (v) => `filter: drop-shadow(0 ${Number(v) * 2}px ${Number(v) * 3}px rgb(0 0 0 / .3))`;

/** What this editor cannot do, shown in the panel with the reason. */
export const UNSUPPORTED: [string, string, string, string][] = [
  ['Painting and retouching pixels', 'A web page styles elements. It holds no pixel layers to paint on.', '塗畫同修圖', '網頁係幫元件加樣式，冇像素圖層可以畫。'],
  ['Styling inside closed component internals', 'Material components only expose their public colour and shape values.', '改元件內部', 'Material 元件只開放公開嘅顏色同形狀值。'],
  ['Keyframe timeline with tracks', 'Not built yet. Entrance presets, duration, delay, easing and repeat are available.', '多軌關鍵影格時間線', '未做。暫時有出場預設、時長、延遲、緩動同重複。'],
  ['Kerning pairs and baseline grids', 'Browsers do not let a page set single kerning pairs.', '字偶間距同基線網格', '瀏覽器唔畀網頁逐對字調距。'],
];

export const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten'] as const;
export interface Layer { on: boolean; from: string; to: string; angle: number; opacity: number; blend: (typeof BLENDS)[number] }
export interface Style { values: Partial<Record<State, Record<string, string>>>; layers: Layer[] }
export interface Rule extends Style { selector: string; page: string; name: string }
export interface Appearance { rules: Rule[]; presets: { name: string; style: Style }[] }

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
export const validValue = (p: Property, v: string): boolean =>
  p.kind === 'colour' ? HEX.test(v) : p.kind === 'choice' ? p.options!.includes(v) : p.kind === 'flag' ? v === 'on' : v !== '' && Number.isFinite(Number(v)) && Number(v) >= p.min! && Number(v) <= p.max!;

export function cleanStyle(raw: unknown): Style {
  const r = obj(raw);
  const values: Style['values'] = {};
  for (const state of STATES) {
    const entries = Object.entries(obj(obj(r.values)[state])).filter(([id, v]) => { const p = PROPERTIES.find((x) => x.id === id); return !!p && typeof v === 'string' && validValue(p, v); });
    if (entries.length) values[state] = Object.fromEntries(entries) as Record<string, string>;
  }
  const layers = (Array.isArray(r.layers) ? r.layers : []).slice(0, 8).map(obj).filter((l) => HEX.test(l.from) && HEX.test(l.to)).map((l) => ({
    on: l.on !== false, from: l.from as string, to: l.to as string, angle: num(l.angle, 0, 360, 135), opacity: num(l.opacity, 0, 100, 100), blend: (BLENDS as readonly string[]).includes(l.blend) ? (l.blend as Layer['blend']) : 'normal' as const,
  }));
  return { values, layers };
}

// A selector is only ever built by selectorFor; anything that could end the rule early is refused.
export const SAFE_SELECTOR = /^[A-Za-z0-9 #.>:_()[\]="'\/-]{1,500}$/;
export function cleanRule(raw: unknown): Rule | null {
  const r = obj(raw);
  if (typeof r.selector !== 'string' || !SAFE_SELECTOR.test(r.selector)) return null;
  return { selector: r.selector, page: /^[a-z*-]{1,40}$/.test(r.page) ? r.page : '*', name: text(r.name, 'element', 120), ...cleanStyle(r) };
}

export const appearance = createStore<Appearance>('material-radicle.appearance.v1', (raw) => ({
  rules: (Array.isArray(obj(raw).rules) ? obj(raw).rules : []).slice(0, 200).map(cleanRule).filter(Boolean) as Rule[],
  presets: (Array.isArray(obj(raw).presets) ? obj(raw).presets : []).slice(0, 40).map((p: unknown) => ({ name: text(obj(p).name, 'preset', 60), style: cleanStyle(obj(p).style) })),
}));

/** Which page an element is on. Docked panels show several pages at once, so each names its own. */
export const pageOf = (el: Element): string => el.closest<HTMLElement>('[data-route]')?.dataset.route?.split('/')[0] || (el.closest('main') && document.documentElement.dataset.page) || '*';

/** The style sheet selector of a rule, which also finds its elements in every panel showing its page. */
export const scoped = (selector: string, page: string, suffix = '') => {
  if (selector === '.dock-page' || selector.startsWith('.dock-page ')) {
    const panel = page === '*' ? '.dock-page' : `.dock-page:is([data-route="${page}"], [data-route^="${page}/"])`;
    return `${panel}${selector.slice('.dock-page'.length)}${suffix}`;
  }
  return `${page === '*' ? '' : `html[data-page="${page}"] `}${selector}${suffix}`;
};
const hexAlpha = (hex: string, opacity: number) => `${hex.slice(0, 7)}${Math.round(opacity * 2.55).toString(16).padStart(2, '0')}`;

export function appearanceCss(a: Appearance, reduced: boolean): string {
  const frames = '@keyframes mr-el-fade { from { opacity: 0 } } @keyframes mr-el-rise { from { opacity: 0; translate: 0 16px } } @keyframes mr-el-pop { from { opacity: 0; scale: .85 } }';
  const rules = a.rules.map((r) => STATES.map((state) => {
    const set = r.values[state] ?? {};
    const lines = PROPERTIES.filter((p) => p.id in set && !(reduced && p.group === 'motion')).map((p) => `${p.css(set[p.id]).split('; ').join(' !important; ')} !important;`);
    if (state === 'default') {
      const layers = r.layers.filter((l) => l.on);
      // The first layer in the list is the top one, as in an image editor.
      if (layers.length) lines.push(`background-image: ${layers.map((l) => `linear-gradient(${l.angle}deg, ${hexAlpha(l.from, l.opacity)}, ${hexAlpha(l.to, l.opacity)})`).join(', ')} !important;`, `background-blend-mode: ${layers.map((l) => l.blend).join(', ')} !important;`);
    }
    return lines.length ? `${scoped(r.selector, r.page, PSEUDO[state])} { ${lines.join(' ')} }` : '';
  }).filter(Boolean).join('\n')).filter(Boolean).join('\n');
  return rules ? `${frames}\n${rules}` : '';
}

/** A stable description of where an element is, without ids that change on every draw. */
export function selectorFor(el: Element): string {
  const parts: string[] = [];
  let at: Element | null = el;
  while (at && at !== document.body && at.id !== 'app') {
    // Inside a docked panel the path starts at the panel, so moving or splitting tabs keeps it.
    if (at.classList.contains('dock-page')) { parts.unshift('.dock-page'); return parts.join(' > '); }
    if (at.id && /^[A-Za-z][A-Za-z0-9_-]*$/.test(at.id) && !/^(cmd|notice)-/.test(at.id)) { parts.unshift(`#${at.id}`); return parts.join(' > '); }
    const tag = at.tagName.toLowerCase();
    const same = at.parentElement ? [...at.parentElement.children].filter((x) => x.tagName === at!.tagName) : [];
    parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(at) + 1})` : tag);
    at = at.parentElement;
  }
  if (at?.id === 'app') parts.unshift('#app');
  return parts.join(' > ');
}

export function nameOf(el: Element): string {
  const label = el.getAttribute('aria-label') || el.getAttribute('label') || el.textContent?.replace(/\s+/g, ' ').trim() || el.tagName.toLowerCase();
  return label.length > 40 ? `${label.slice(0, 39)}…` : label;
}
