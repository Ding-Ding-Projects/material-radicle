// Settings: one section at a time, compact rows, an undo only on what was changed, and an
// explanation on every row that says where its value comes from. Search looks across everything.
import { nothing, TemplateResult } from 'lit';
import { html, inWords, otherMode, otherName } from '../words';
import { settings, Settings, defaults } from '../settings';
import { t, tr, tf, hasKey } from '../i18n';
import { btn, icon, plain } from '../c';
import { toast, record } from '../ui';
import { pageHeader } from './parts';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { activeItems, activeSections, SECTION_ICONS, SectionId, SettingItem, sectionTitle, isChanged, resetItem } from './settings-items';
import { motionView } from './motion';

const search = newSearch();
let scrolledTo = '';
let section: SectionId = 'connection';
const open = new Set<string>();

/** The one line under a row's name. */
export const helpKey = (item: SettingItem): string | undefined =>
  [`set.${item.id}.line`, item.help, `set.${item.id}.help`].find((k): k is string => !!k && hasKey(k));

/** Both languages and both sets of words, so a setting is found by whichever name the person knows. */
export function searchText(item: SettingItem): string {
  const keys = [`settings.section.${item.section}`, item.label, helpKey(item), `x.${item.id}`].filter((k): k is string => !!k && hasKey(k));
  const now = () => keys.flatMap((k) => [tr(k, 'en'), tr(k, 'yue')]).join(' ');
  return `${now()} ${inWords(otherMode(), now)}`;
}

/** Only the words on screen, to tell when a setting was found by its other name. */
function shownText(item: SettingItem): string {
  return [`settings.section.${item.section}`, item.label, helpKey(item), `x.${item.id}`].flatMap((k) => (k && hasKey(k) ? [tr(k, 'en'), tr(k, 'yue')] : [])).join(' ');
}

/** "Radicle: Mirroring policy", for a search result found by the name that is not on screen. */
let direct: Set<SettingItem> | null = null;
function also(i: SettingItem) {
  const other = inWords(otherMode(), () => t(i.label));
  return direct && !direct.has(i) && other !== t(i.label) ? html`<p class="also-called">${otherName(other)}</p>` : nothing;
}

const read = (s: any, path: string) => path.split('.').reduce((o, k) => o?.[k], s);

/** Whether the value is the person's own or the one the app ships with, and what that one is. */
export function provenance(item: SettingItem, s: Settings): string {
  if (item.from) return item.from();
  const key = item.keys?.[0];
  if (!key) return t('from.action');
  const shipped = read(defaults, key);
  const value = item.show ? item.show(shipped) : String(shipped);
  return tf(isChanged(item, s) ? 'from.changed' : 'from.shipped', { value });
}

/** Undo one or more rows. Schedules are things the person built, so they can be brought back. */
function undo(items: SettingItem[], update: () => void): void {
  const rules = settings.get().schedules;
  items.forEach(resetItem);
  if (items.some((i) => i.id === 'schedules') && rules.length) {
    toast(t('settings.undone.schedules'), { timeout: 10000, action: t('draft.bringBack'), onAction: () => { settings.set({ schedules: rules }); record('setting', 'schedules brought back'); } });
  }
  update();
}

function row(i: SettingItem, s: Settings, update: () => void): TemplateResult {
  const changed = isChanged(i, s);
  const line = helpKey(i);
  const shown = open.has(i.id);
  const undoName = tf('settings.undo', { name: t(i.label) });
  return html`<div class="setting-item ${changed ? 'is-changed' : ''}" id="setting-${i.id}">
    <div class="setting-row">
      <div class="setting-text"><span class="label">${t(i.label)}${changed ? html`<span class="changed-dot" title=${t('settings.changed')}><span class="sr-only">${t('settings.changed')}</span></span>` : nothing}</span>${line ? html`<span class="help">${t(line)}</span>` : nothing}${also(i)}</div>
      <span class="setting-undo">${changed ? html`<button type="button" class="row-icon" aria-label=${undoName} title=${undoName} @click=${() => undo([i], update)}>${plain() ? '↶' : icon('undo')}</button>` : nothing}</span>
      <div class="setting-control">${i.control(s, update)}</div>
      <button type="button" class="row-icon explain-btn" aria-expanded=${String(shown)} aria-controls="explain-${i.id}" aria-label=${tf('settings.explain', { name: t(i.label) })} title=${tf('settings.explain', { name: t(i.label) })}
        @click=${() => { if (shown) open.delete(i.id); else open.add(i.id); update(); }}>${plain() ? '?' : icon('info')}</button>
    </div>
    ${shown ? html`<div class="explain" id="explain-${i.id}"><p>${t(`x.${i.id}`)}</p><p class="from">${provenance(i, s)}</p></div>` : nothing}
    ${i.wide ? html`<div class="setting-wide">${i.wide(s, update)}</div>` : nothing}
  </div>`;
}

function panel(id: SectionId, items: SettingItem[], s: Settings, update: () => void): TemplateResult {
  const changed = items.filter((i) => isChanged(i, s));
  return html`<section class="settings-panel" aria-labelledby="settings-${id}">
    <header><h2 id="settings-${id}">${sectionTitle(id)}</h2>
      ${changed.length ? btn(tf('settings.undoSection', { count: changed.length }), () => undo(changed, update), { kind: 'text', icon: 'undo' }) : nothing}</header>
    ${items.map((i) => row(i, s, update))}
  </section>`;
}

export function settingsView(params: string[], update: () => void) {
  if (params[0] === 'motion') return motionView(update);
  const s = settings.get();
  const items = activeItems(), sections = activeSections();
  const want = params.slice(0, 2).join('/');
  const [asked, item] = params;
  if (!sections.includes(section)) section = sections[0];
  if (want !== scrolledTo) {
    scrolledTo = want;
    section = (sections as readonly string[]).includes(asked) ? (asked as SectionId) : sections[0];
    search.text = '';
    if (item) requestAnimationFrame(() => {
      const el = document.getElementById(`setting-${item}`);
      el?.scrollIntoView?.({ block: 'center' });
      el?.querySelector<HTMLElement>('.setting-control :is(input, select, button, mr-select, md-switch, md-filled-tonal-button, md-outlined-button)')?.focus({ preventScroll: true });
    });
  }
  const found = filterBy(search, items, searchText, update);
  const searching = !!search.text;
  direct = searching ? new Set(filterBy(search, found.items, shownText, update).items) : null;
  const count = (id: SectionId) => found.items.filter((i) => i.section === id).length;
  const shown = searching ? sections.filter((id) => count(id)) : [section];
  const link = (id: SectionId) => {
    const current = !searching && id === section;
    const n = searching ? count(id) : 0;
    const dirty = items.some((i) => i.section === id && isChanged(i, s));
    return html`<a href="#/settings/${id}" class=${current ? 'current' : ''} aria-current=${current ? 'page' : 'false'} @click=${() => { section = id; search.text = ''; scrolledTo = id; update(); }}>
      ${icon(SECTION_ICONS[id])}<span>${sectionTitle(id)}</span>${searching ? html`<span class="count-pill" aria-label=${tf('settings.matches', { count: n })}>${n}</span>` : dirty ? html`<span class="changed-dot" title=${t('settings.changed')}><span class="sr-only">${t('settings.changed')}</span></span>` : nothing}</a>`;
  };
  return html`<div class="settings-page">${pageHeader(t('nav.settings'), t('settings.about'), html`<div class="settings-search">${searchBox({ label: t('settings.search'), state: search, onChange: update })}</div>`)}
    <div class="settings-layout">
      ${searching ? nothing : html`<details class="spick"><summary aria-label=${t('settings.pick')}>${icon(SECTION_ICONS[section])}<span>${sectionTitle(section)}</span><span class="muted">${tf('settings.of', { at: sections.indexOf(section) + 1, count: sections.length })}</span></summary>
        <nav aria-label=${t('settings.sections')} @click=${(e: Event) => (e.currentTarget as HTMLElement).closest('details')?.removeAttribute('open')}>${sections.map(link)}</nav></details>`}
      <nav class="settings-nav" aria-label=${t('settings.sections')}>${sections.map(link)}</nav>
      <div class="settings-body">${searching && !found.pending && shown.length ? html`<p class="settings-count" role="status">${tf('settings.matches', { count: found.items.length })}</p>` : nothing}${found.pending ? html`<p aria-busy="true">${t('regex.running')}</p>`
        : shown.length ? shown.map((id) => panel(id, found.items.filter((i) => i.section === id), s, update))
        : html`<div class="settings-none"><p role="status">${t('settings.noMatch')}</p>${btn(t('settings.clearSearch'), () => { search.text = ''; update(); }, { kind: 'text', icon: 'close' })}</div>`}</div>
    </div></div>`;
}
