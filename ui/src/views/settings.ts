import { nothing } from 'lit';
import { settings } from '../settings';
import { t, tr, tf } from '../i18n';
import { btn } from '../c';
import { pageHeader, card } from './parts';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { ITEMS, SECTIONS, SettingItem, sectionTitle, isChanged, resetItem } from './settings-items';
import { inWords, otherMode, otherName } from '../words';
import { html } from '../words';

const search = newSearch();
let scrolledTo = '';

/** Both languages, so a setting is found whichever one the person reads. */
export function searchText(item: SettingItem): string {
  const keys = [`settings.section.${item.section}`, item.label, item.help].filter((k): k is string => !!k);
  const now = () => keys.flatMap((k) => [tr(k, 'en'), tr(k, 'yue')]).join(' ');
  return `${now()} ${inWords(otherMode(), now)}`;
}

/** Only the words on screen, to tell when a setting was found by its other name. */
function shownText(item: SettingItem): string {
  return [`settings.section.${item.section}`, item.label, item.help].flatMap((k) => (k ? [tr(k, 'en'), tr(k, 'yue')] : [])).join(' ');
}

export function settingsView(params: string[], update: () => void) {
  const s = settings.get();
  const want = params.slice(0, 2).join('/');
  if (want !== scrolledTo) {
    scrolledTo = want;
    const [section, item] = params;
    if (section) requestAnimationFrame(() => {
      const el = document.getElementById(item ? `setting-${item}` : `settings-${section}`);
      el?.scrollIntoView({ block: 'start' });
      if (item) el?.querySelector<HTMLElement>('input, select, md-switch, md-slider, md-outlined-select, mr-select, md-outlined-text-field, button')?.focus({ preventScroll: true });
    });
  }
  const found = filterBy(search, ITEMS, searchText, update);
  const direct = new Set(filterBy(search, found.items, shownText, update).items);
  const also = (i: SettingItem) => {
    const other = inWords(otherMode(), () => t(i.label));
    return search.text && !direct.has(i) && other !== t(i.label) ? html`<p class="also-called">${otherName(other)}</p>` : nothing;
  };
  const shown = SECTIONS.map((id) => ({ id, items: found.items.filter((i) => i.section === id) })).filter((g) => g.items.length);
  return html`${pageHeader(t('nav.settings'), t('settings.about'))}
    <div class="settings-search">${searchBox({ label: t('settings.search'), state: search, onChange: update })}</div>
    <div class="settings-layout"><nav class="settings-nav" aria-label=${t('settings.sections')}>${SECTIONS.map((id) => html`<a href="#/settings/${id}">${sectionTitle(id)}</a> `)}</nav>
    <div class="settings-body">${found.pending ? html`<p aria-busy="true">${t('regex.running')}</p>`
      : shown.length ? shown.map((g) => card(html`<h2 id="settings-${g.id}" class="md-typescale-title-large">${sectionTitle(g.id)}</h2>
        ${g.items.map((i) => html`<div class="setting-item" id="setting-${i.id}">${also(i)}${i.control(s, update)}
          ${isChanged(i, s) ? html`<div class="setting-reset">${btn(tf('settings.reset', { name: t(i.label) }), () => { resetItem(i); update(); }, { kind: 'text', icon: 'undo' })}</div>` : nothing}</div>`)}`, 'settings-card'))
      : html`<p role="status">${t('settings.noMatch')}</p>`}</div></div>`;
}
