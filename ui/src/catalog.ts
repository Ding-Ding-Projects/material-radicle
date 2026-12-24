// The New tab dialog: every destination in the app, with search. It is also the More sheet of the
// bottom bar, so nothing is out of reach on a narrow window.
import { nothing } from 'lit';
import { PAGES } from './pages';
import { t, tr } from './i18n';
import { icon } from './c';
import { api, RepoSummary } from './api';
import { openModal, Modal } from './modal';
import { newSearch, searchBox, filterBy } from './regex/search-box';
import { openEveryTab, tabHref } from './tabs';
import { inWords, otherMode, otherName } from './words';
import { SECTIONS, sectionTitle } from './views/settings-items';
import { html } from './words';

export interface Destination { href: string; label: string; detail: string; icon: string; words: string; other?: string }

/** Every destination, indexed by both sets of words. */
export function destinations(repos: RepoSummary[] = []): Destination[] {
  const list = () => destinationsNow(repos);
  const others = new Map(inWords(otherMode(), list).map((d) => [d.href, d]));
  return list().map((d) => {
    const o = others.get(d.href);
    if (!o || d.icon === 'folder') return d;
    return { ...d, words: `${d.words} ${o.label} ${o.words}`, other: o.label !== d.label ? o.label : undefined };
  });
}

function destinationsNow(repos: RepoSummary[]): Destination[] {
  const words = (key: string) => `${tr(key, 'en')} ${tr(key, 'yue')}`;
  return [
    ...PAGES.map((p) => ({ href: tabHref(p.id), label: p.emojiOnly ? `${p.emojiOnly} ${t(p.key)}` : t(p.key), detail: t('command.group.pages'), icon: p.icon, words: words(p.key) })),
    { href: '#/settings/motion', label: t('motion.title'), detail: t('nav.settings'), icon: 'animation', words: words('motion.title') },
    ...SECTIONS.map((id) => ({ href: `#/settings/${id}`, label: sectionTitle(id), detail: t('nav.settings'), icon: 'tune', words: words(`settings.section.${id}`) })),
    ...repos.map((r) => ({ href: tabHref(`repo/${r.rid}`), label: r.name, detail: r.rid, icon: 'folder', words: r.description })),
  ];
}

let modal: Modal | null = null;
let repos: RepoSummary[] = [];

export function openCatalog(): void {
  if (modal) return;
  const search = newSearch();
  const redraw = () => modal?.redraw();
  const title = t('catalog.title');
  modal = openModal((m) => {
    const found = filterBy(search, destinations(repos), (d) => `${d.label} ${d.detail} ${d.words}`, redraw);
    const direct = new Set(filterBy(search, found.items, (d) => `${d.label} ${d.detail}`, redraw).items);
    return html`<div class="sheet-head"><h2>${title}</h2><button class="plain-btn sheet-close" aria-label=${t('action.close')} @click=${() => m.close()}>×</button></div>
      ${searchBox({ label: t('catalog.search'), state: search, onChange: redraw, id: 'catalog-input' })}
      <ul class="catalog-list">${found.items.map((d) => html`<li><a href=${d.href} @click=${() => m.close()}>${icon(d.icon)}<span>${d.label}<small>${d.detail}</small>${search.text && d.other && !direct.has(d) ? html`<small class="also-called">${otherName(d.other)}</small>` : nothing}</span></a></li>`)}</ul>
      <p class="muted" role="status">${found.pending ? t('regex.running') : found.items.length ? '' : t('command.none')}</p>
      ${found.items.length || search.text ? html`<button class="plain-btn" @click=${() => { openEveryTab(); m.close(); }}>${t('action.openEveryTab')}</button>` : nothing}`;
  }, { label: title, className: 'sheet catalog', onClose: () => { modal = null; } });
  api.repos('all').then((r) => { repos = r; modal?.redraw(); }, () => {});
}
