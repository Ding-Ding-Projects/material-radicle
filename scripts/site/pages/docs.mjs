// The documentation: a task-led home, one page per article, and the wiki pages.
import { esc, icon, keep, t } from '../lib/html.mjs';
import { CATEGORIES, render } from '../lib/content.mjs';
import { searchBox } from '../lib/search-box.mjs';

const EXTERNAL = /^[a-z]+:/i;

export function docsHome(articles, wiki) {
  return ({ base }) => ({
    scripts: ['search.js'],
    body: `<div class="wrap"><div class="head-page"><h1 class="page">${t('What are you trying to do?', '你想做乜？')}</h1>
${searchBox('Search the documentation', 'review, seed, private', '搜尋文件', '審閱、做種、私人')}
<div class="hits" id="results" data-mode="all" data-index="${base}search-index.json" data-root="../" hidden></div>
<p><a class="go" href="../material-radicle-docs.pdf">${t('All of it as a PDF for a phone', '全部做成手機版 PDF')} ${icon.down}</a></p></div>
${CATEGORIES.map(([id, en, yue, shot]) => `<section class="group"><div><h2 id="${id}">${t(en, yue)}</h2><div class="peek"><div class="win"><img src="${base}shots/${shot}.webp" alt="" width="1280" height="860" loading="lazy" style="--x: -90px; --y: ${shot === 'nodes' ? -119 : -262}px"></div></div></div>
<ul class="tasks">${articles.filter((a) => a.category === id).map((a) => `<li><a href="${a.slug}.html"><strong>${t(esc(a.title), esc(a.title_yue))}</strong><span>${t(esc(a.summary), esc(a.summary_yue))}</span>${icon.arrow}</a></li>`).join('')}</ul></section>`).join('\n')}
<section class="group"><div><h2 id="wiki">${t('Wiki', 'Wiki')}</h2></div><ul class="tasks">${wiki.map((w) => `<li><a href="wiki/${w.slug}.html"><strong>${esc(w.title)}</strong>${icon.arrow}</a></li>`).join('')}</ul></section></div>`,
  });
}

const toc = (headings, extra = '') => (!headings.some((h) => h.depth === 2) ? '<nav class="toc"></nav>' : `<nav class="toc" aria-label="On this page"><div><h2>${t('On this page', '呢頁有乜')}</h2><ol>${headings.filter((h) => h.depth === 2).map((h) => `<li><a href="#${h.id}"><i></i>${h.html}</a></li>`).join('')}</ol>${extra}</div></nav>`);
const englishOnly = `<p class="small muted l-yue" lang="yue-Hant-HK">內文暫時只有英文。</p>`;
const crumb = (href) => `<p><a class="crumb" href="${href}">${icon.back}${t('All guides', '全部指南')}</a></p>`;
const pager = (prev, next) => `<nav class="pager" aria-label="Previous and next">${prev ? `<a rel="prev" href="${prev.href}">${icon.back}<span><small>${t('Previous', '上一篇')}</small>${prev.title}</span></a>` : '<span></span>'}${next ? `<a rel="next" href="${next.href}"><span><small>${t('Next', '下一篇')}</small>${next.title}</span>${icon.arrow}</a>` : ''}</nav>`;

export function article(a, prev, next) {
  return () => {
    const made = render(a.body, (to) => (EXTERNAL.test(to) || to.startsWith('#') ? to : to.replace(/\.md(?=#|$)/, '.html')));
    const step = (x) => x && { href: `${x.slug}.html`, title: esc(x.title) };
    return `<div class="wrap">${crumb('index.html')}<div class="read">${toc(made.headings)}
<article class="prose"><h1 class="page">${t(keep(a.title), esc(a.title_yue))}</h1><p class="lead">${t(esc(a.summary), esc(a.summary_yue))}</p>${englishOnly}
${made.html}${pager(step(prev), step(next))}</article></div></div>`;
  };
}

/** A link written in the wiki way (a bare page name) points at the page of that name. */
export const wikiHref = (to) => (EXTERNAL.test(to) || to.startsWith('#') ? to : `${to}.html`);

export function wikiPage(w, prev, next) {
  return () => {
    const made = render(w.body, wikiHref);
    const step = (x) => x && { href: `${x.slug}.html`, title: esc(x.title) };
    return `<div class="wrap">${crumb('../index.html')}<div class="read">${toc(made.headings)}
<article class="prose"><h1 class="page">${keep(w.title)}</h1>${englishOnly}
${made.html}${pager(step(prev), step(next))}</article></div></div>`;
  };
}
