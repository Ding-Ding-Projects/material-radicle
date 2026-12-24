// Commit history of the chosen branch, and one commit with its diff.
import { zh } from '../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { api, Commit, RepoSummary } from '../../api';
import { load } from '../../load';
import { btn, icon } from '../../c';
import { card, empty, idChip, when } from '../parts';
import { copy } from '../../ui';
import { t } from '../../i18n';
import { exportData } from '../../exports';
import { paged, plural, ridPath } from './common';
import { diffView } from './diff';
import { headOf, switcher } from './source';
import { html } from '../../words';
import { ciMark } from '../ci';

const PER_PAGE = 30;

export function commitList(rid: string, list: Commit[]): TemplateResult {
  return html`<ul class="commit-list">${list.map((c) => html`<li data-m="commits:${c.id}"><a href=${ridPath(rid, 'commit', c.id)}><strong>${c.summary}</strong></a><span class="muted">${c.author.name} · ${when(c.committer.time)}</span>${ciMark(rid, c.id)}<button class="sha" aria-label="Copy commit id ${c.id}" title="Copy ${c.id}" @click=${() => copy(c.id, 'Commit id')}>${c.id.slice(0, 7)}</button><a class="browse" href="${ridPath(rid, 'tree')}?at=${c.id}" aria-label="Browse files at ${c.id.slice(0, 7)}">${icon('folder_open')}</a></li>`)}</ul>`;
}

export function commitsView(repo: RepoSummary, update: () => void): TemplateResult {
  const head = headOf(repo);
  return html`${switcher(repo, update)}${paged<Commit>(`commits:${repo.rid}:${head}`, (page) => api.commits(repo.rid, head === repo.defaultBranch ? undefined : head, page, PER_PAGE), PER_PAGE, (c) => c.id, update,
    (list, done) => list.length ? card(html`<div class="list-head"><span class="muted">${list.length} commits${done ? '' : zh(' loaded')}</span>
      ${btn(t('action.export'), () => exportData('commits', list), { kind: 'text', icon: 'download' })}</div>${commitList(repo.rid, list)}`) : empty('No commits.'))}`;
}

export function commitDetail(repo: RepoSummary, sha: string, update: () => void): TemplateResult {
  return load(`commit:${repo.rid}:${sha}`, () => api.commit(repo.rid, sha), (d) => html`${card(html`<h2 class="md-typescale-title-large">${d.commit.summary}</h2>
    ${d.commit.description ? html`<pre class="commit-desc">${d.commit.description}</pre>` : nothing}
    <p class="muted">${d.commit.author.name} &lt;${d.commit.author.email}&gt; · ${when(d.commit.committer.time)}</p>
    <p class="row">${idChip(d.commit.id, 'Commit id')} ${ciMark(repo.rid, d.commit.id)} ${d.commit.parents.map((p) => html`<span>Parent <a href=${ridPath(repo.rid, 'commit', p)}><code>${p.slice(0, 7)}</code></a></span>`)}</p>
    ${d.branches.length ? html`<p class="muted">On ${d.branches.join(', ')}</p>` : nothing}
    <p class="diffstat"><span class="add">+${d.stats.insertions}</span> <span class="del">-${d.stats.deletions}</span> in ${plural(d.stats.files, 'file')}</p>`)}
    ${diffView(d.files, { key: `commit:${sha}`, update })}`);
}
