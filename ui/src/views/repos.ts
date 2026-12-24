import { zh } from '../cantonese';
import { api, RepoSummary } from '../api';
import { load } from '../load';
import { t, tp } from '../i18n';
import { collapsible } from '../personal/collapse';
import { chip, btn, icon } from '../c';
import { pageHeader, card, idChip, empty } from './parts';
import { newSearch, searchBox, matcher } from './search';
import { settings } from '../settings';
import { exportData } from '../exports';
import { html, say } from '../words';
import { copyStrip } from './copies/view';
import { canAct } from '../bridge';
import { nothing } from 'lit';

const search = newSearch();
let show: 'all' | 'pinned' = 'all';
let onlyFav = false;

const newButton = () => btn(t('repos.new'), () => { location.hash = '#/git/new'; }, { icon: 'create_new_folder', important: true });

export function reposView(update: () => void) {
  return html`${pageHeader(t('nav.repos'), say('Repositories this node seeds. Open one to browse its source, issues and patches.'), newButton())}
  ${canAct() ? html`<p class="help">${t('copies.explain')}</p>` : nothing}
  ${collapsible('repos', tp('Search and filters', '搜尋同篩選'), [
    ...(search.text ? [{ label: search.text, clear: () => { search.text = ''; } }] : []),
    ...(show === 'pinned' ? [{ label: tp('Pinned', '置頂'), clear: () => { show = 'all'; } }] : []),
    ...(onlyFav ? [{ label: tp('Favourites', '最愛'), clear: () => { onlyFav = false; } }] : []),
  ], () => html`<div class="filters">${searchBox('Search repositories', search, update)}
    <div class="chip-row">${chip(say('All seeded'), show === 'all', () => { show = 'all'; update(); })}${chip('Pinned', show === 'pinned', () => { show = 'pinned'; update(); })}${chip('Favourites', onlyFav, () => { onlyFav = !onlyFav; update(); })}</div></div>`, update)}
  ${load(`repos:${show}`, () => api.repos(show), (repos: RepoSummary[]) => {
    const m = matcher(search);
    const favs = settings.get().favourites;
    const list = repos.filter((r) => m.test(`${r.name} ${r.description} ${r.rid}`) && (!onlyFav || favs.includes(r.rid)));
    if (!repos.length) return empty(t('empty.repos'), 'folder_off', btn(t('banner.connect'), () => { location.hash = '#/connect'; }, { kind: 'tonal', icon: 'lan' }));
    return html`<p class="count">${list.length} of ${repos.length} repositories ${btn(t('action.export'), () => exportData('repositories', list), { kind: 'text', icon: 'download' })}</p>
    <div class="repo-grid">${list.map((r) => html`<div class="row-key" data-m="repo:${r.rid}">${repoCard(r, update)}</div>`)}</div>`;
  })}`;
}

function repoCard(r: RepoSummary, update: () => void) {
  const fav = settings.get().favourites.includes(r.rid);
  return card(html`<a class="repo-card-link" href="#/repo/${encodeURIComponent(r.rid)}/source"><h2 class="md-typescale-title-large">${r.name}</h2></a>
    <p>${r.description || zh('No description')}</p>
    <div class="meta">${idChip(r.rid, 'Repository id')}
      <span class="stat" title="Open issues">${icon('adjust')} ${r.issues.open}</span><span class="stat" title="Open patches">${icon('merge')} ${r.patches.open}</span><span class="stat" title="Nodes seeding">${icon('eco')} ${r.seeding}</span>
      <button class="fav" aria-pressed=${String(fav)} aria-label=${say(fav ? 'Remove from favourites' : 'Add to favourites')} @click=${() => {
        const s = settings.get();
        settings.set({ favourites: fav ? s.favourites.filter((x) => x !== r.rid) : [...s.favourites, r.rid] });
        update();
      }}>${icon(fav ? 'star' : 'star_outline')}</button></div>
    ${copyStrip(r.rid)}`, 'repo-card');
}
