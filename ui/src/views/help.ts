// Offline help: every bundled article with search, plus the tour, setup and keyboard help.
import { zh } from '../cantonese';
import { nothing } from 'lit';
import { html } from '../words';
import { quickAddress } from './quick';
import { questions } from './copies/view';
import { ARTICLES, Article, inAppLink } from '../records/articles';
import { settings } from '../settings';
import { rendered } from '../records/rendered';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { pageHeader, card, empty } from './parts';
import { btn } from '../c';
import { t, tf } from '../i18n';
import { SHORTCUTS } from '../records/shortcuts';
import { startTour } from '../records/tour';
import { startOnboarding } from '../onboarding';

const search = newSearch();
const titleOf = (a: Article) => (settings.effective().language === 'yue' && a.titleYue) || zh(a.title);

export function helpView(params: string[] = [], update: () => void = () => {}) {
  const current = ARTICLES.find((a) => a.id === params[0]);
  const found = filterBy(search, ARTICLES, (a) => `${a.title}\n${a.titleYue ?? ''}\n${a.body}`, update);
  return html`${pageHeader(t('nav.help'), t('help.about'), html`
      ${btn(t('tour.take'), () => startTour(), { kind: 'tonal', icon: 'tour' })}
      ${btn(t('help.setup'), () => startOnboarding(), { kind: 'text', icon: 'checklist' })}
      ${btn(t('nav.questions'), () => { location.hash = '#/questions'; }, { kind: 'text', icon: 'quiz' })}`)}
    ${params[0] === 'copies' ? html`<div class="page-copies">${questions(update)}</div>` : nothing}
    <div class="help-layout"><nav aria-label=${t('help.articles')}>
      ${card(html`${searchBox({ label: t('help.search'), state: search, onChange: update })}
        <p class="muted" role="status">${tf('help.count', { shown: found.items.length, all: ARTICLES.length })}</p>
        ${found.items.length ? html`<ul class="article-list" data-user-text>${found.items.map((a) => html`<li data-m="article:${a.id}"><a href="#/help/${a.id}" aria-current=${a === current ? 'page' : nothing}>${titleOf(a)}</a></li>`)}</ul>` : empty(t('help.noMatch'), 'menu_book')}`)}
    </nav>
    <div>${current
      ? card(html`<div data-user-text>${rendered(current.body, { label: titleOf(current), link: (href) => inAppLink(current, href), base: 'https://github.com/Ding-Ding-Projects/material-radicle/blob/main/' + current.path })}</div>`)
      : html`${card(html`<h2 class="md-typescale-title-large">${t('help.what')}</h2><p>${t('help.what.body')}</p>`)}${card(html`<h2 class="md-typescale-title-large">${t('help.data')}</h2><p>${t('help.data.body')}</p>${quickAddress()}`)}${card(html`<h2 class="md-typescale-title-large">${t('help.keyboard')}</h2><dl class="faq">${SHORTCUTS.map((s) => html`<dt><kbd>${s.shown}</kbd></dt><dd>${t(s.label)}</dd>`)}</dl><dl class="faq"><dt>${t('help.tabs')}</dt><dd>${t('help.tabs.body')}</dd><dt>${t('help.rightClick')}</dt><dd>${t('help.rightClick.body')}</dd></dl><p class="help">${t('help.pick')}</p>`)}`}</div></div>
    ${params[0] === 'copies' ? nothing : html`<div class="page-copies">${questions(update)}</div>`}`;
}
