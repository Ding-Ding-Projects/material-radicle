// The changelog page: filter by kind and date, search, copy or export what is shown.
import { zh } from '../cantonese';
import { nothing } from 'lit';
import { html } from '../words';
import { CHANGELOG, ChangeKind, Release, REPOSITORY } from '../changelog';
import { Range, inRange, rangeFields } from '../records/filters';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { pageHeader, card, empty } from './parts';
import { btn, chip } from '../c';
import { t, tf } from '../i18n';
import { copy, formatTime, record } from '../ui';
import { download } from '../exports';

const search = newSearch();
const range: Range = { from: '', to: '' };
const kinds = new Set<ChangeKind>();
const KINDS: ChangeKind[] = ['added', 'changed', 'fixed', 'security'];

export const flatChanges = (list: Release[] = CHANGELOG) => list.flatMap((r) => r.items.map((i) => ({ ...i, version: r.version, date: r.date })));

export function toNotes(items: ReturnType<typeof flatChanges>, r: Range, query: string): string {
  const head = [`# Changelog`, ``, `Range: ${r.from || 'first release'} to ${r.to || 'latest'}${query ? `, search: ${query}` : ''}`];
  let version = '';
  for (const i of items) {
    if (i.version !== version) { version = i.version; head.push('', `## ${i.version} (${i.date})`, ''); }
    head.push(`- ${i.kind}: ${i.text}${i.sha ? ` (${i.sha})` : ''}`);
  }
  return head.join('\n') + '\n';
}

export function changelogView(update: () => void, updates = true) {
  const all = flatChanges().filter((i) => (!kinds.size || kinds.has(i.kind)) && inRange(i.date, range));
  const found = filterBy(search, all, (i) => `${i.version} ${i.kind} ${i.text} ${i.sha ?? ''}`, update);
  const notes = () => toNotes(found.items, range, search.text);
  const off = { disabled: !found.items.length, why: t('changelog.none') };
  const versions = [...new Set(found.items.map((i) => i.version))];
  return html`${pageHeader(t('nav.changelog'), t('changelog.about'), html`
      ${btn(t('action.copy'), () => void copy(notes(), t('nav.changelog')), { kind: 'tonal', icon: 'content_copy', ...off })}
      ${btn(t('action.export'), () => { download('material-radicle-changelog.md', notes(), 'text/markdown'); record('export', 'changelog as Markdown'); }, { kind: 'text', icon: 'download', ...off })}
      ${updates ? btn(t('nav.updates'), () => { location.hash = '#/updates'; }, { kind: 'text', icon: 'system_update_alt' }) : nothing}`)}
    ${card(html`${searchBox({ label: t('changelog.search'), state: search, onChange: update })}
      ${rangeFields(range, formatTime(Date.now()).slice(0, 10), update)}
      <div class="chip-row" role="group" aria-label=${t('changelog.kinds')}>${KINDS.map((k) => chip(t(`changelog.kind.${k}`), kinds.has(k), () => { kinds.has(k) ? kinds.delete(k) : kinds.add(k); update(); }))}</div>`)}
    ${versions.length ? versions.map((v) => card(html`<h2 class="md-typescale-title-large">${v} <span class="muted">${found.items.find((i) => i.version === v)!.date}</span></h2>
      <ul class="changes" data-user-text>${found.items.filter((i) => i.version === v).map((i) => html`<li data-m="change:${v}:${i.text}"><span class="badge">${t(`changelog.kind.${i.kind}`)}</span> <span>${zh(i.text)}</span>
        ${i.sha ? html`<a class="sha" href="${REPOSITORY}/commit/${i.sha}" target="_blank" rel="noreferrer" aria-label=${tf('changelog.commit', { sha: i.sha.slice(0, 7) })}><code>${i.sha.slice(0, 7)}</code></a>` : ''}</li>`)}</ul>`))
      : card(empty(t('changelog.none'), 'update'))}`;
}
