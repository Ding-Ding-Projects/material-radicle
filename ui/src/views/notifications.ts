import { nothing } from 'lit';
import { notifications, filterNotices, Notice, NoticeFilter } from '../notifications';
import { watches } from '../watch';
import { isDemo } from '../api';
import { t, tf } from '../i18n';
import { btn, chip } from '../c';
import { confirm, formatTime } from '../ui';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { pageHeader, card, empty } from './parts';
import { html, say, jobName } from '../words';
import { noticeTabs } from './github/notice-tabs';

let filter: NoticeFilter = 'all';
const search = newSearch();

const samples = (): Notice[] => [
  { id: 'sample-1', at: Date.now() - 120_000, source: 'watch', tone: 'info', title: 'demo-garden: alice/main changed', href: '#/repos', read: false },
  { id: 'sample-2', at: Date.now() - 3_600_000, source: 'fetch', tone: 'error', title: 'Could not load /repos', detail: say('The node did not answer.'), href: '#/confusion', read: true },
];

export function notificationsView(update: () => void) {
  const stored = notifications.all();
  const sample = isDemo() && !stored.length;
  const all = sample ? samples() : stored;
  const found = filterBy(search, filterNotices(all, filter), (n) => `${n.title} ${n.detail ?? ''}`, update);
  const filters: NoticeFilter[] = ['all', 'unread', 'problems', 'watched'];
  const count = watches().length;
  return html`${pageHeader(t('nav.notifications'), t('notices.about'))}
    ${noticeTabs('notifications')}
    ${card(html`
      <p class="muted">${tf('notices.summary', { unread: filterNotices(all, 'unread').length, watched: count })}${sample ? html` <strong>${t('notices.sample')}</strong>` : nothing}</p>
      <div class="chip-row" role="group" aria-label=${t('notices.filter')}>${filters.map((f) => chip(t(`notices.filter.${f}`), filter === f, () => { filter = f; update(); }))}</div>
      ${searchBox({ label: t('notices.search'), state: search, onChange: update })}
      <div class="row">
        ${btn(t('notices.markAll'), () => { notifications.markAllRead(); update(); }, { kind: 'tonal', disabled: sample || !notifications.unread(), why: t('notices.noUnread') })}
        ${btn(t('notices.clear'), async () => { if (await confirm(t('notices.clear'), t('notices.clear.lost'), t('notices.clear'))) { notifications.clear(); update(); } }, { kind: 'text', disabled: !stored.length, why: t('notices.nothing') })}
      </div>
      ${found.pending ? html`<p aria-busy="true">${t('regex.running')}</p>` : found.items.length ? html`<ul class="notices">${found.items.map((n) => html`<li data-m="notice:${n.id}" class="notice ${n.tone} ${n.read ? '' : 'unread'}">
          <div><strong>${n.read ? nothing : html`<span class="badge">${t('notices.new')}</span> `}${jobName(n.title)}</strong>
          ${n.detail ? html`<span class="help">${n.detail}</span>` : nothing}
          <span class="help">${t(`notices.source.${n.source}`)} · ${formatTime(n.at)}</span></div>
          <span class="row"><a class="notice-link" href=${n.href} @click=${() => notifications.markRead(n.id)}>${t('notices.open')}</a>
          ${sample ? nothing : btn(t('notices.dismiss'), () => { notifications.remove(n.id); update(); }, { kind: 'text' })}</span></li>`)}</ul>`
        : empty(all.length ? t('notices.noMatch') : t('notices.empty'), 'notifications', all.length
          ? btn(t('empty.clearFilters'), () => { filter = 'all'; search.text = ''; update(); }, { kind: 'tonal', icon: 'filter_alt_off' })
          : btn(t('empty.browse'), () => { location.hash = '#/repos'; }, { kind: 'tonal', icon: 'folder_open' }))}
    `)}`;
}
