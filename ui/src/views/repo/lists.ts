// The issue and patch lists: state, label, assignee and text filters, loaded a page at a time.
import { zh } from '../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { api, authorName, Issue, Patch, RepoSummary, shortId } from '../../api';
import { btn, icon } from '../../c';
import { canAct, runBridge, WHY_NO_BRIDGE } from '../../bridge';
import { empty, labels, person, when } from '../parts';
import { t } from '../../i18n';
import { exportData } from '../../exports';
import { matcher, newSearch, searchBox } from '../search';
import { filterSelect, paged, plural, ridPath } from './common';
import { applyFilters, Filterable, Filters, noFilters, Order, sortItems } from './filters';
import { html, say } from '../../words';
import { bi, hub } from '../github/l';

const PER_PAGE = 30;
const ISSUE_STATES = ['open', 'closed', 'all'];
export const PATCH_STATES = ['open', 'draft', 'archived', 'merged', 'all'];

/**
 * Patches in one state. Some radicle-httpd versions list no patches that were opened by a push
 * until their list is rebuilt, though each patch opens by id; on a host with actions, fall back to
 * the node's own list of patch ids.
 */
export async function listPatches(rid: string, state: string, page = 0, perPage = PER_PAGE): Promise<Patch[]> {
  const list = await api.patches(rid, state, page, perPage);
  if (list.length || page > 0 || !canAct()) return list;
  const r = await runBridge({ op: 'cob-list', rid, type: 'xyz.radicle.patch' });
  const ids = [...new Set(r.ok ? r.output.match(/\b[0-9a-f]{40}\b/g) ?? [] : [])].slice(0, 200);
  const all = await Promise.all(ids.map((id) => api.patch(rid, id).catch(() => null)));
  return all.filter((p): p is Patch => !!p && p.state === state);
}

/** "All" asks for each state and puts the newest first. */
async function everyState<T extends { timestamp: number }>(states: string[], one: (s: string) => Promise<T[]>): Promise<T[]> {
  return (await Promise.all(states.map(one))).flat().sort((a, b) => b.timestamp - a.timestamp);
}

const issueSearch = newSearch();
const patchSearch = newSearch();
const issueFilters = noFilters();
const patchFilters = noFilters();

function filterBar(list: Filterable[], f: Filters, closed: boolean, update: () => void): TemplateResult {
  const labelSet = [...new Set(list.flatMap((x) => x.labels))].sort();
  const people = new Map(list.flatMap((x) => x.assignees).map((a) => [a.id, authorName(a)]));
  const authors = new Map(list.map((x) => [x.author.id, authorName(x.author as Issue['author'])]));
  const set = (k: 'label' | 'assignee' | 'reason' | 'author') => (v: string) => { f[k] = v; update(); };
  const withChosen = (values: [string, string][], chosen: string): [string, string][] => (!chosen || values.some(([v]) => v === chosen) ? values : [...values, [chosen, chosen]]);
  return html`<div class="filter-row list-filters">
    ${filterSelect(bi('Author', '作者'), f.author, withChosen([['', bi('Anyone', '任何人')], ...authors], f.author), set('author'))}
    ${filterSelect(bi('Label', '標籤'), f.label, withChosen([['', bi('Any label', '任何標籤')], ...labelSet.map((l): [string, string] => [l, l])], f.label), set('label'))}
    ${filterSelect(bi('Assignee', '負責人'), f.assignee, withChosen([['', bi('Anyone', '任何人')], ['-', bi('Nobody', '冇人')], ...people], f.assignee), set('assignee'))}
    ${closed ? filterSelect(bi('Closed as', '關閉原因'), f.reason, [['', bi('Either', '任何一種')], ['solved', bi('Solved', '已解決')], ['other', bi('Not solved', '未解決')]], set('reason')) : nothing}
    ${filterSelect(bi('Sort', '排序'), f.sort, [['newest', bi('Newest', '最新')], ['oldest', bi('Oldest', '最舊')], ['comments', bi('Most commented', '最多留言')]], (v) => { f.sort = v as Order; update(); })}
    ${f.label || f.assignee || f.reason || f.author ? btn(bi('Clear filters', '清除篩選'), () => { Object.assign(f, noFilters()); update(); }, { kind: 'text' }) : nothing}
  </div>`;
}

function stateLinks(rid: string, section: string, states: string[], state: string, count: (s: string) => number | undefined): TemplateResult {
  return html`<div class="chip-row" role="group" aria-label="State">${states.map((s) => html`<a class="state-link ${s === state ? 'active' : ''}" aria-current=${s === state ? 'page' : nothing} href=${ridPath(rid, section, s)}>${s === 'all' ? zh('All') : t(`state.${s}`)} ${count(s) ?? ''}</a>`)}</div>`;
}

function results<T extends Filterable & { id: string }>(kind: 'issues' | 'patches', items: T[], shown: T[], done: boolean, row: (x: T) => TemplateResult, emptyText: string, iconName: string, clear: () => void): TemplateResult {
  if (!items.length) return empty(emptyText, iconName);
  return html`<p class="count">${shown.length} of ${items.length}${done ? '' : zh(' loaded')} ${kind === 'patches' && hub() ? 'pull requests' : say(kind)}${done ? '' : '. Filters look at what is loaded; load more to search further.'}
      ${btn(t('action.export'), () => exportData(kind, shown), { kind: 'text', icon: 'download' })}</p>
    ${shown.length ? html`<ul class="cob-list ${hub() ? 'hub-rows hub-cob' : ''}">${shown.map(row)}</ul>` : empty('Nothing loaded matches these filters.', 'filter_alt', btn(t('empty.clearFilters'), clear, { kind: 'tonal', icon: 'filter_alt_off' }))}`;
}

export function issuesView(repo: RepoSummary, state: string, update: () => void): TemplateResult {
  const rid = repo.rid;
  if (!ISSUE_STATES.includes(state)) state = 'open';
  const fetchPage = (page: number) => (state === 'all'
    ? everyState(['open', 'closed'], (s) => api.issues(rid, s, page, PER_PAGE))
    : api.issues(rid, state, page, PER_PAGE));
  const counts: Record<string, number> = { open: repo.issues.open, closed: repo.issues.closed };
  return html`<div class="list-toolbar ${hub() ? 'hub-list-bar' : ''}">${stateLinks(rid, 'issues', ISSUE_STATES, state, (s) => counts[s])}
      ${searchBox('Search issues', issueSearch, update)}
      ${btn(t('action.newIssue'), () => (location.hash = ridPath(rid, 'new-issue')), { icon: 'add', important: true, disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>
    ${paged<Issue>(`issues:${rid}:${state}`, fetchPage, state === 'all' ? 1 : PER_PAGE, (i) => i.id, update, (list, done) => {
      const shown = sortItems(applyFilters(list, issueFilters, matcher(issueSearch).test), issueFilters.sort, (i) => Math.max(0, i.discussion.length - 1));
      return html`${filterBar(list, issueFilters, state === 'closed', update)}${results('issues', list, shown, done, (i) => html`<li data-m="cob:${i.id}">
        <a href=${ridPath(rid, 'issue', i.id)}>${icon(i.state === 'open' ? 'adjust' : 'check_circle')}<strong>${i.title}</strong></a>${labels(i.labels)}
        <span class="muted">${shortId(i.id)} ${say('opened by')} ${person(i.author)} ${when(i.timestamp)} · ${plural(Math.max(0, i.discussion.length - 1), 'comment')}${i.state === 'closed' ? ` · ${say(i.reason === 'solved' ? 'closed as solved' : 'closed')}` : ''}</span></li>`, t('empty.issues'), 'task_alt', () => { Object.assign(issueFilters, noFilters()); issueSearch.text = ''; update(); })}`;
    })}`;
}

export function patchesView(repo: RepoSummary, state: string, update: () => void): TemplateResult {
  const rid = repo.rid;
  if (!PATCH_STATES.includes(state)) state = 'open';
  const fetchPage = (page: number) => (state === 'all'
    ? everyState(PATCH_STATES.slice(0, -1), (s) => listPatches(rid, s, page))
    : listPatches(rid, state, page));
  const counts = repo.patches as unknown as Record<string, number>;
  return html`<div class="list-toolbar ${hub() ? 'hub-list-bar' : ''}">${stateLinks(rid, 'patches', PATCH_STATES, state, (s) => counts[s])}${searchBox(say('Search patches'), patchSearch, update)}</div>
    <p class="help">To open a patch, commit on a branch and use "Push as patch" on the Git page.</p>
    ${paged<Patch>(`patches:${rid}:${state}`, fetchPage, state === 'all' ? 1 : PER_PAGE, (p) => p.id, update, (list, done) => {
      const shown = sortItems(applyFilters(list, patchFilters, matcher(patchSearch).test), patchFilters.sort, (p) => p.revisions.reduce((n, r) => n + r.discussions.length, 0));
      return html`${filterBar(list, patchFilters, false, update)}${results('patches', list, shown, done, (p) => {
        const reviews = p.revisions.flatMap((r) => r.reviews);
        return html`<li data-m="cob:${p.id}"><a href=${ridPath(rid, 'patch', p.id)}>${icon('merge')}<strong>${p.title}</strong></a> <span class="badge state-${p.state}">${zh(p.state)}</span>${labels(p.labels)}
          <span class="muted">${shortId(p.id)} ${say('by')} ${person(p.author)} ${when(p.timestamp)} · ${plural(p.revisions.length, 'revision')} · ${reviews.filter((r) => r.verdict === 'accept').length} ${say(hub() ? 'approved' : 'accepted')}, ${reviews.filter((r) => r.verdict === 'reject').length} ${say(hub() ? 'requesting changes' : 'rejected')}</span></li>`;
      }, t('empty.patches'), 'merge', () => { Object.assign(patchFilters, noFilters()); patchSearch.text = ''; update(); })}`;
    })}`;
}
