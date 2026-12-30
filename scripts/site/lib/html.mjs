// Shared pieces of every page: text in two languages, icons, header, footer and the page shell.
export const REPO = 'https://github.com/Ding-Ding-Projects/material-radicle';
export const DEMO = 'https://ding-ding-projects.github.io/material-radicle/app/';
export const IMAGE = 'ghcr.io/ding-ding-projects/material-radicle:latest';

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A title that does not break inside a hyphenated word or leave its last short word alone. */
export const keep = (title) => esc(title).replace(/\S+-\S+/g, '<span class="nw">$&</span>').replace(/ (\S{1,9})$/, '&nbsp;$1');

/** One piece of text in English and written Cantonese. CSS shows one or both. */
export const t = (en, yue) => `<span class="l-en">${en}</span><span class="l-yue" lang="yue-Hant-HK">${yue}</span>`;

const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icon = {
  arrow: I('<path d="M5 12h14M13 6l6 6-6 6"/>'), back: I('<path d="M19 12H5M11 6l-6 6 6 6"/>'), menu: I('<path d="M4 7h16M4 12h16M4 17h16"/>'), close: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  search: I('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'), copy: I('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"/>'),
  pause: I('<path d="M9 6v12M15 6v12"/>'), play: I('<path d="M8 5.5v13l10-6.5z"/>'), gear: I('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'),
  person: I('<circle cx="12" cy="4.8" r="1.8"/><path d="M4.5 9.2c5 1.2 10 1.2 15 0M12 10.2v4.3M12 14.5L8.8 21M12 14.5l3.2 6.5"/>'),
  check: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), down: I('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'), regex: I('<path d="M15 4v8M11.6 6l6.8 4M18.4 6l-6.8 4"/><circle cx="7" cy="18" r="1.4" fill="currentColor"/>'),
};

const NAV = [
  ['guide', 'How it works', '點樣運作'], ['docs', 'Docs', '文件'], ['features', 'Features', '功能'],
  ['host', 'Host it yourself', '自己開主機'], ['download', 'Download', '下載'],
];
/** Where each page lives. A page that was not built falls back to the public source. */
export const PAGE_PATHS = { home: 'index.html', guide: 'guide.html', docs: 'docs/index.html', features: 'features.html', host: 'host.html', download: 'download.html', canvas: 'canvas.html', settings: 'settings.html' };
export const FALLBACKS = { guide: `${REPO}#readme`, docs: `${REPO}#readme`, features: `${REPO}/blob/main/docs/FEATURES.md`, host: `${REPO}#run-the-docker-host`, download: `${REPO}/releases`, canvas: `${REPO}/tree/main/design`, settings: null };

/** A function that gives the address of a page, seen from a page that is `depth` folders down. */
export const linker = (built, depth) => (key, hash = '') => (built.has(key) ? '../'.repeat(depth) + PAGE_PATHS[key] + hash : FALLBACKS[key]);

function header(current, link, base) {
  const links = NAV.map(([k, en, yue]) => `<a href="${link(k)}"${k === current ? ' aria-current="page"' : ''}>${t(en, yue)}</a>`).join('');
  // The shared dropdown of the project (ui/src/select-box.ts); site.js gives it its choices.
  const lang = (id) => `<mr-select class="langpick" data-set="lang" aria-label="Language 語言" id="${id}"></mr-select>`;
  const settings = link('settings');
  return `<header class="top"><div class="wrap">
<a class="logo" href="${link('home')}"><img src="${base}icon.svg" alt="" width="34" height="34"><span>Material Radicle</span></a>
<nav aria-label="Main">${links}</nav>
${lang('lang-top')}
<button class="icon tool" type="button" data-open="search" aria-label="Search everything" data-yue-aria-label="搜尋全部" aria-keyshortcuts="Control+Shift+F">${icon.search}</button>
<button class="icon tool access-btn" type="button" data-open="access" aria-label="Accessibility tools" data-yue-aria-label="無障礙工具">${icon.person}</button>
${settings ? `<a class="icon gear" href="${settings}" aria-label="Site settings 網站設定">${icon.gear}</a>` : ''}
<a class="btn fill slim" href="${DEMO}">${t('Try the app', '試用')}</a>
<button class="icon menu" type="button" aria-label="Menu 選單" aria-expanded="false" aria-controls="sheet"><span class="shut">${icon.menu}</span><span class="open">${icon.close}</span></button>
</div><nav class="sheet" id="sheet" aria-label="Menu" hidden>${links}${settings ? `<a href="${settings}">${t('Site settings', '網站設定')}</a>` : ''}${lang('lang-sheet')}<a class="btn fill" href="${DEMO}">${t('Try the app', '試用')}</a></nav></header>`;
}

function footer(link, base) {
  const li = (k, en, yue) => (link(k) ? `<li><a href="${link(k)}">${t(en, yue)}</a></li>` : '');
  return `<footer class="foot"><div class="wrap">
<div class="about"><a class="logo" href="${link('home')}"><img src="${base}icon.svg" alt="" width="34" height="34"><span>Material Radicle</span></a>
<p class="small muted">${t('An independent client for Radicle. It is not made by the Radicle team. MIT licence with additional terms.', '獨立嘅 Radicle 用戶端，唔係 Radicle 團隊出品。MIT 授權，另有附加條款。')}</p>
<p class="small muted">${t('This website is information and downloads. The hosted app runs on sample data and has no node behind it.', '呢個網站淨係提供資料同下載。網上版個程式用示範資料，後面冇節點。')}</p>
<label class="plainpick"><input type="checkbox" data-set="plain"> <span>${t('Plain look', '樸素外觀')}</span></label></div>
<div class="cols">
<div><h3>${t('Use it', '使用')}</h3><ul>${li('download', 'Download', '下載')}${li('host', 'Host it yourself', '自己開主機')}${li('features', 'Features', '功能')}</ul></div>
<div><h3>${t('Learn', '學習')}</h3><ul>${li('guide', 'How a patch travels', '補丁點樣傳開')}${li('docs', 'Documentation', '文件')}${li('canvas', 'Design canvas', '設計畫布')}</ul></div>
<div><h3>${t('Project', '專案')}</h3><ul><li><a href="${REPO}">${t('Source on GitHub', 'GitHub 原始碼')}</a></li><li><a href="${REPO}/releases">${t('Releases', '發佈版本')}</a></li>${li('settings', 'Site settings', '網站設定')}</ul></div>
</div></div></footer>`;
}

/** The first script of every page: applies the saved choices before anything is drawn. */
export const BOOT = `(function(){var d=document.documentElement,s={};try{s=JSON.parse(localStorage.getItem('material-radicle-site')||'{}')||{};if(s.look!==3&&s.accent==='#0b6e63')delete s.accent}catch(e){}
var dark=s.theme==='dark'||(s.theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);
d.dataset.theme=dark?'dark':'light';d.dataset.lang=['en','yue','both'].indexOf(s.lang)>=0?s.lang:'en';
d.lang=d.dataset.lang==='yue'?'yue-Hant-HK':'en';
if(s.plain)d.dataset.plain='';if(s.motion===false)d.dataset.still='';
if(/^#[0-9a-f]{6}$/i.test(s.accent||''))d.style.setProperty('--accent-choice',s.accent);
if(s.size>=80&&s.size<=160&&s.size!==100)d.style.setProperty('--scale',s.size/100);})();`;

/** A whole page. `depth` is how many folders down the page is; `link` comes from linker(). */
export function shell({ title, description, current, depth, link, body, scripts = [] }) {
  const base = '../'.repeat(depth) + 'assets/';
  return `<!doctype html>
<html lang="en" data-lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="color-scheme" content="light dark">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:image" content="https://ding-ding-projects.github.io/material-radicle/social-preview.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${base}icon.svg" type="image/svg+xml">
<link rel="preload" href="${base}fonts/google-sans-flex-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}site.css">
<script>${BOOT}</script>
</head>
<body class="mr" data-root="${'../'.repeat(depth)}">
<a class="skip" href="#main">${t('Skip to the content', '跳去內容')}</a>
${header(current, link, base)}
<main id="main">
${body.trim()}
</main>
${footer(link, base)}
<script src="${base}select-box.js" defer></script>
<script src="${base}site.js" defer></script>
<script src="${base}menu.js" defer></script>
${scripts.map((s) => `<script src="${base}${s}" defer></script>`).join('\n')}
</body>
</html>
`;
}
