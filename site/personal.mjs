// The app's personal features on the website: search, right-click menu, accessibility tools, colours,
// locks, narrator, schedules, own words, tour, questions, changelog and the Codex reset meter. They
// are the app's own modules (ui/src/companion). Nothing leaves this browser. The language, look,
// theme, colour, text size and motion live in site.js and are kept in step here.
import './personal-store.mjs';
import { render, nothing } from 'lit';
import './fonts/icons.css';
import * as ui from '../ui/src/companion/ui.ts';
import { prefs as meterPrefs } from '../ui/src/meter/source.ts';
import { toShared, toSite } from './personal-map.mjs';

const root = document.body.dataset.root ?? '';
const settingsPage = `${root}settings.html`;
const { tp } = ui;
const has = (key) => { try { return localStorage.getItem(key) !== null; } catch { return true; } };

const ITEMS = ['look', 'theme', 'colour', 'textSize', 'motion', 'motionSpeed', 'motionEach', 'shine', 'studio', 'locksLink', 'language', 'funnyEn', 'funnyYue', 'dialogEmoji', 'wording',
  'aid-focus', 'aid-lowStimulation', 'aid-timeAwareness', 'aid-oneThing', 'aid-momentum', 'contrast', 'ring', 'targets', 'accessBtn', 'sounds', 'narration', 'narratorTest', 'voiceEn', 'voiceYue', 'rate', 'pitch',
  'zone', 'clock', 'schedules', 'school', 'tour', 'backup', 'resetAll'];

const TOUR = [
  ['.top nav:not(.sheet)', 'nav', 'The pages', '各頁', 'How it works, the documents, the features, hosting and downloads.', '點樣運作、文件、功能、自己開主機同下載。'],
  ['[data-open="search"]', 'search', 'Find anything', '搵任何嘢', 'Pages, documents and settings, with Ctrl+Shift+F. It takes plain words or a pattern.', '頁面、文件同設定，撳 Ctrl+Shift+F。打字或者用 pattern 都得。'],
  ['[data-open="access"]', 'access', 'Make it easier to read', '等佢易睇啲', 'Text size, contrast, a stronger focus ring and reading aloud.', '字型大細、對比、粗啲嘅焦點框同朗讀。'],
  ['.top .langpick', 'language', 'Language', '語言', 'English, written Cantonese or both.', '英文、廣東話，或者兩樣一齊。'],
  ['#main', 'menu', 'Right-click anything', '撳右掣', 'The menu can change the colour, size and wording of one thing, or lock it.', '選單可以改一樣嘢嘅顏色、大細同字眼，或者鎖住佢。'],
].map(([target, key, en, yue, body, bodyYue]) => ({ hash: '', target, key, title: () => tp(en, yue), body: () => tp(body, bodyYue) }));

// The documents, read once when the search first opens.
let found = null;
const documents = (redraw) => { if (!found) { found = []; fetch(`${root}assets/search-index.json`).then((r) => r.json()).then((list) => { found = list; redraw(); }).catch(() => { found = null; }); } };
const visit = (href) => () => { location.href = href; };

const here = document.querySelector('[data-personal]'); // only the settings page has it
const cards = [...document.querySelectorAll('[data-meter-card]')];
const pathNow = () => (/^#\/./.test(location.hash) ? location.hash.slice(2) : '');
function draw() {
  if (here) {
    const path = pathNow(), shown = !!path && ui.showPage(here.querySelector('.shared-page'), path);
    here.hidden = !shown;
    document.querySelector('[data-site-settings]').hidden = shown;
    document.body.classList.toggle('on-shared', shown);
    for (const a of document.querySelectorAll('[data-shared-link]')) a.toggleAttribute('aria-current', shown && path.split('/')[0] === a.dataset.sharedLink);
  }
  for (const card of cards) render(ui.meterCard(`${settingsPage}#/meter`), card);
  let strip = document.querySelector('.site-aids');
  const aids = ui.aids(draw);
  if (aids !== nothing && !strip) { strip = document.createElement('div'); strip.className = 'site-aids'; document.getElementById('main').before(strip); }
  if (strip) render(aids, strip);
  document.body.classList.toggle('focus-mode', !!ui.settings.effective().adhd.focus);
}

let busy = false;
function fromSite() { busy = true; try { ui.settings.set(toShared(window.site.get(), ui.settings.get())); } finally { busy = false; } }

/** The site's own colours follow a colour that is not one of its own. */
function paintSite() {
  const own = document.documentElement.style, body = document.body.style;
  const custom = ui.settings.get().seedColor.toLowerCase() !== '#0b57d0' && ui.settings.effective().look !== 'plain';
  for (const name of [...body].filter((n) => n.startsWith('--md-sys-color-'))) body.removeProperty(name);
  if (custom) for (const name of [...own].filter((n) => n.startsWith('--md-sys-color-'))) body.setProperty(name, own.getPropertyValue(name));
  document.documentElement.toggleAttribute('data-plain', ui.settings.effective().look === 'plain');
  document.documentElement.dataset.theme = document.documentElement.dataset.dark === 'true' ? 'dark' : 'light';
}

if (!has('site.material-radicle.reset-meter.v1')) meterPrefs.update((p) => ({ ...p, notify: false })); // a visitor is only told after asking for it
ui.settings.set({ ...toShared(window.site.get(), ui.settings.get()), onboarded: true });
document.documentElement.dataset.personal = '';
ui.startCompanion({
  logo: document.querySelector('link[rel="icon"]').href,
  items: ITEMS,
  tour: TOUR,
  redraw: draw,
  open: (page) => { const to = `#/${page}`; if (here) location.hash = to; else location.href = settingsPage + to; },
  ways: () => [{ label: tp('Documentation', '文件'), href: `${root}docs/index.html` }, { label: tp('Questions and answers', '問題同答案'), href: `${settingsPage}#/questions` }],
  commands: () => [
    ...[...document.querySelectorAll('.foot li a')].map((a) => ({ id: `site:${a.getAttribute('href')}`, group: 'pages', label: a.innerText.trim() || a.textContent.trim(), run: visit(a.href) })),
    { id: 'site:app', group: 'pages', label: tp('Try the app', '試用個程式'), run: visit(`${root}app/`) },
    ...(found ?? []).map((e) => ({ id: `doc:${e.url}`, group: 'pages', label: tp(e.title, e.title_yue ?? e.title), detail: tp(e.where, e.where_yue), words: `${e.text} ${e.more ?? ''}`.slice(0, 4000), run: visit(root + e.url) })),
  ],
  more: documents,
  menu: (target) => window.siteMenu(target),
  changed: () => {
    paintSite();
    if (busy) return;
    const patch = toSite(ui.settings.get(), window.site.get());
    if (Object.keys(patch).length) window.site.set(patch);
  },
});
paintSite();
document.addEventListener('site:applied', () => { fromSite(); paintSite(); });
addEventListener('hashchange', () => { draw(); if (pathNow() && here && !here.hidden) scrollTo(0, 0); });
draw();

export const open = { search: ui.openSearch, access: ui.openAccess, tour: () => ui.startTour(0), menu: (e) => e.target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY })) };
