// The main app's personal features in this window: search, right-click menu, accessibility tools,
// colours, element editing, locks, narrator, schedules, the tour and the first run. The language,
// look, theme, motion and app name stay in this app's own settings file and are kept in step here.
import { html, nothing } from 'lit';
import * as ui from '../../ui/src/companion/index.ts';
import { api, state, tr, tx, heard, titleOf } from './common.mjs';
import { onSaved, saveSettings } from './views/pages.mjs';
import { applyTheme } from './theme.mjs';

export const shared = ui;
export const SHARED_PAGES = Object.keys(ui.PAGES);

/** The shared page the address names, or nothing. This app has a Settings page of its own. */
export function sharedPath(hash = location.hash) {
  const path = hash.replace(/^#\/?/, '');
  const [name, rest] = path.split('/');
  return SHARED_PAGES.includes(name) && (name !== 'settings' || rest) ? path : null;
}

const LANG = { en: 'en', 'zh-HK': 'yue', both: 'both' };
const MOTION = { system: 'system', reduced: 'on', full: 'off' };
const back = (map, value) => Object.keys(map).find((k) => map[k] === value);

/** This app's settings, in the shared parts' words. */
export const toShared = (s) => ({ language: LANG[s.language] ?? 'en', theme: s.theme, look: s.look, reducedMotion: MOTION[s.motion] ?? 'system', sounds: s.sound !== false, displayName: s.displayName || tr('app') });
/** The other way round: only what this app keeps itself, and only what differs. */
export function toOwn(shared, own) {
  const next = { language: back(LANG, shared.language), theme: shared.theme, look: shared.look, motion: back(MOTION, shared.reducedMotion), sound: shared.sounds, displayName: shared.displayName === tr('app') ? '' : shared.displayName };
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== undefined && v !== own[k]));
}

/** The shared settings that do something here. */
export const ITEMS = ['look', 'theme', 'colour', 'textSize', 'motion', 'motionSpeed', 'motionEach', 'shine', 'studio', 'locksLink', 'language', 'funnyEn', 'funnyYue', 'dialogEmoji', 'wording',
  'aid-focus', 'aid-lowStimulation', 'aid-timeAwareness', 'aid-oneThing', 'aid-momentum', 'contrast', 'ring', 'targets', 'accessBtn', 'sounds', 'narration', 'narratorTest', 'voiceEn', 'voiceYue', 'rate', 'pitch',
  'zone', 'clock', 'schedules', 'school', 'appName', 'tour', 'backup', 'resetAll'];

const w = (en, zh) => tx({ en, 'zh-HK': zh });
const TOUR = [
  { hash: '#/home', target: '#main', key: 'where', title: () => w('Choose where it runs', '揀喺邊度行'), body: () => w('Pick a place. A greyed-out one says why when you point at it.', '揀個地方。灰咗嘅，指住佢就會講原因。') },
  { hash: '#/instances', target: '#main', key: 'instances', title: () => w('What you made', '你整咗嘅'), body: () => w('Open, update, restart or remove a deployment here.', '喺度打開、更新、重開或者移除。') },
  { hash: '', target: '.companion-search', key: 'search', title: () => w('Find anything', '搵任何嘢'), body: () => w('Pages, settings and actions, with Ctrl+Shift+F.', '頁面、設定同動作，撳 Ctrl+Shift+F。') },
  { hash: '', target: '.access-btn', key: 'access', title: () => w('Make it easier to read', '等佢易睇啲'), body: () => w('Text size, contrast, a stronger focus ring and reading aloud.', '字型大細、對比、粗啲嘅焦點框同朗讀。') },
  { hash: '#/confusion', target: '#main', key: 'now', title: () => w('What is going on', '發生緊乜'), body: () => w('Every running job, its steps and its output.', '每件做緊嘅工作、步驟同輸出。') },
];

export function startShared({ draw, go, targets, start, detect }) {
  const page = (id, icon, name) => ({ id: `own:${id}`, group: 'pages', label: name, run: () => go(id) });
  let busy = false;
  ui.settings.set(toShared(state.settings));
  ui.startCompanion({
    items: ITEMS,
    tour: TOUR,
    redraw: draw,
    open: (to) => go(to === 'settings' ? 'settings/appearance' : to),
    ways: () => [{ label: w('See what is going on', '睇下發生緊乜'), href: '#/confusion' }, { label: w('Questions and answers', '問題同答案'), href: '#/questions' }],
    commands: () => [
      page('home', '', tr('newDeployment')), page('instances', '', tr('instances')), page('settings', '', tr('settings')), page('source', '', tr('source')), page('confusion', '', '🐤'),
      ...targets().map((x) => ({ id: `target:${x.id}`, group: 'actions', label: `${tr('newDeployment')}: ${tx(x.title)}`, detail: tx(x.why), run: () => (x.available ? start(x.id) : go(`missing/${x.id}`)) })),
      ...state.instances.map((i) => ({ id: `instance:${i.id}`, group: 'repos', label: i.name, detail: titleOf(i.target), run: () => go(`instance/${i.id}`) })),
      { id: 'own:detect', group: 'actions', label: tr('checkAgain'), detail: tr('tools'), run: detect },
      { id: 'own:setup', group: 'actions', label: w('Set up again', '再設定一次'), run: () => setup(draw) },
    ],
    menu: (target) => {
      const row = target.closest('a[href^="#/instance/"]')?.getAttribute('href') ?? target.closest('tr')?.querySelector('a[href^="#/instance/"]')?.getAttribute('href');
      const item = row && state.instances.find((i) => row.endsWith(i.id));
      if (!item) return [];
      return [{ label: w(`Details of ${item.name}`, `${item.name} 詳情`), run: () => { location.hash = row; } },
        ...(item.url ? [{ label: tr('open'), run: () => api.open(item.url) }, { label: w('Copy address', '複製地址'), run: () => api.copy(item.url) }] : [])];
    },
    changed: (s) => {
      if (busy) return;
      const patch = toOwn(s, state.settings);
      if (Object.keys(patch).length) saveSettings(patch); else api.chrome?.(applyTheme(state.settings));
    },
    // Sizes here are fixed, so the whole window is drawn larger or smaller.
    scale: (by) => { document.documentElement.style.fontSize = ''; document.documentElement.style.setProperty('--scale', String(by)); },
  });
  heard.say = (message) => ui.narrate(message);
  onSaved.run = () => { busy = true; try { ui.settings.set(toShared(state.settings)); } finally { busy = false; } };
  if (!ui.settings.get().onboarded) setup(draw);
}

/** The first run: the choices that matter, each saved as it is made, then the tour. */
function setup(draw) {
  ui.setup([
    { title: () => w('Welcome', '歡迎'), body: () => html`<p>${w('This app puts a Material Radicle host where you choose and gives back a checked address. Two short questions first; everything can be changed later.', '呢個程式會喺你揀嘅地方裝好 Material Radicle 主機，再俾返一個檢查過嘅地址。先問兩條短問題，之後隨時改得。')}</p>` },
    { title: () => w('Language and look', '語言同外觀'), body: () => html`${ui.settingRow('language')}${ui.settingRow('look')}${ui.settingRow('theme')}` },
    { title: () => w('Who can open a new host', '邊個可以打開新主機'), body: () => html`<div role="radiogroup" aria-label=${tr('whoOpens')}>${[['lan', tr('reachShortLan')], ['local', tr('reachShortLocal')]].map(([v, l]) => html`<label class="row-control"><span class="label">${l}</span><input type="radio" name="setup-reach" .checked=${state.settings.reach === v} @change=${() => saveSettings({ reach: v })}></label>`)}</div>
      <p class="help">${w('Neither choice opens your router. You can choose again for each host.', '兩個選擇都唔會打開你個路由器。每部主機都可以再揀。')}</p>` },
    { title: () => w('Ready', '準備好'), body: () => html`<p>${w('Choose a place to run it. A short tour shows the rest.', '揀個地方行。短短嘅導覽會介紹其他嘢。')}</p>` },
  ], draw);
}
export { nothing };
