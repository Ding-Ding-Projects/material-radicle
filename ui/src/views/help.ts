// Offline help: every bundled article with search, plus the tour, setup and keyboard help.
import { html, nothing } from 'lit';
import { ARTICLES, inAppLink } from '../records/articles';
import { rendered } from '../records/rendered';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { pageHeader, card, empty } from './parts';
import { btn } from '../c';
import { t, tf } from '../i18n';
import { SHORTCUTS } from '../records/shortcuts';
import { startTour } from '../records/tour';
import { startOnboarding } from '../onboarding';

const search = newSearch();

export function helpView(params: string[], update: () => void) {
  const current = ARTICLES.find((a) => a.id === params[0]);
  const found = filterBy(search, ARTICLES, (a) => `${a.title}\n${a.body}`, update);
  return html`${pageHeader(t('nav.help'), t('help.about'), html`
      ${btn(t('tour.take'), () => startTour(), { kind: 'tonal', icon: 'tour' })}
      ${btn(t('help.setup'), () => startOnboarding(), { kind: 'text', icon: 'checklist' })}
      ${btn(t('nav.questions'), () => { location.hash = '#/questions'; }, { kind: 'text', icon: 'quiz' })}`)}
    <div class="help-layout"><nav aria-label=${t('help.articles')}>
      ${card(html`${searchBox({ label: t('help.search'), state: search, onChange: update })}
        <p class="muted" role="status">${tf('help.count', { shown: found.items.length, all: ARTICLES.length })}</p>
        ${found.items.length ? html`<ul class="article-list">${found.items.map((a) => html`<li><a href="#/help/${a.id}" aria-current=${a === current ? 'page' : nothing}>${a.title}</a></li>`)}</ul>` : empty(t('help.noMatch'), 'menu_book')}`)}
    </nav>
    <div>${current
      ? card(rendered(current.body, { label: current.title, link: (href) => inAppLink(current, href), base: 'https://github.com/Ding-Ding-Projects/material-radicle/blob/main/' + current.path }))
      : card(html`<h2 class="md-typescale-title-large">${t('help.keyboard')}</h2><dl class="faq">${SHORTCUTS.map((s) => html`<dt><kbd>${s.shown}</kbd></dt><dd>${t(s.label)}</dd>`)}</dl><p class="help">${t('help.pick')}</p>`)}</div></div>`;
}
