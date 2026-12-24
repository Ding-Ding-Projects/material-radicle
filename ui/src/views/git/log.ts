// The history graph, search, and one commit with its changes and actions.
import { nothing, svg, TemplateResult } from 'lit';
import { btn, icon, textField } from '../../c';
import { card, empty, when } from '../parts';
import { confirm, copy, dialog, superConfirm } from '../../ui';
import { LogEntry, Row, lanes, parseLog, parseRefs, parseShow, Commit } from './parse';
import { act, ask, read } from './ops';
import { patchView, viewToggle } from './diffview';
import { html, say } from '../../words';

// One record per working copy, so two on screen side by side keep their own search.
const copies = new Map<string, { query: string; serverQuery: string; limit: number }>();
const STEP = 14;
const colour = (i: number) => `var(--md-sys-color-${['primary', 'tertiary', 'error', 'secondary', 'outline'][i % 5]})`;

export const historyHref = (dir: string, oid?: string) => `#/git/${encodeURIComponent(dir)}/history${oid ? `/${oid}` : ''}`;

export function matches(c: LogEntry, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || [c.subject, c.author, c.email, c.refs].some((v) => v.toLowerCase().includes(s)) || c.oid.startsWith(s);
}

function graphCell(r: Row): TemplateResult {
  const width = r.lanes * STEP + 4;
  const x = (i: number) => i * STEP + 8;
  return html`<span class="git-graph-cell" style="width:${width}px" aria-hidden="true">
    <svg viewBox="0 0 ${width} 2" preserveAspectRatio="none">${r.edges.map((e) => svg`<line x1=${x(e.x1)} y1=${e.y1} x2=${x(e.x2)} y2=${e.y2} stroke=${colour(e.y1 === 1 ? e.x2 : e.x1)} stroke-width="2" vector-effect="non-scaling-stroke"></line>`)}</svg>
    <span class="git-dot" style="left:${x(r.lane)}px; background:${colour(r.lane)}"></span></span>`;
}

export function commitRows(dir: string, log: LogEntry[], graph: Row[] | null, active?: string): TemplateResult {
  return html`<ol class="git-history" data-appear=${graph ? `graph:${dir}` : nothing}>${log.map((c, i) => html`<li data-m="commit:${c.oid}" class=${c.oid === active ? 'active' : ''}>
    ${graph ? graphCell(graph[i]) : nothing}
    <a href=${historyHref(dir, c.oid)} aria-current=${c.oid === active ? 'true' : 'false'}>
      <span class="git-refs">${parseRefs(c.refs).map((r) => html`<span class="git-ref git-ref-${r.kind}">${r.kind === 'tag' ? 'tag ' : ''}${r.name}</span>`)}</span>
      <span class="git-subject">${c.subject}</span>
      <span class="muted">${c.author} · ${when(c.time)} · <code>${c.oid.slice(0, 7)}</code></span></a></li>`)}</ol>`;
}

export function history(dir: string, oid: string | undefined, update: () => void): TemplateResult {
  let c = copies.get(dir);
  if (!c) copies.set(dir, (c = { query: '', serverQuery: '', limit: 300 }));
  const mine = c;
  const search = () => { mine.serverQuery = mine.query.trim(); update(); };
  return html`<form class="row git-search" role="search" @submit=${(e: Event) => { e.preventDefault(); search(); }}>
      ${textField('Search commits', mine.query, (v) => { mine.query = v; if (!v.trim()) mine.serverQuery = ''; update(); }, { type: 'search', placeholder: 'message, author, branch or id' })}
      ${btn('Search all messages', search, { kind: 'tonal', icon: 'search', disabled: !mine.query.trim(), why: 'Type something to search for.' })}
      ${mine.serverQuery ? btn('Clear', () => { mine.query = ''; mine.serverQuery = ''; update(); }, { kind: 'text' }) : nothing}
    </form>
    <div class=${oid ? 'git-columns git-detail-first' : ''}>
      ${read(`log:${dir}:${mine.limit}:${mine.serverQuery}`, { op: 'git-log', dir, limit: mine.limit, ...(mine.serverQuery ? { grep: mine.serverQuery } : {}) }, parseLog, (log) => {
        const list = mine.serverQuery ? log : log.filter((x) => matches(x, mine.query));
        const filtered = !!mine.query.trim();
        if (!log.length) return card(empty(mine.serverQuery ? 'No commit message matches.' : 'No commits yet. Make the first one on the Changes page.', 'commit'));
        return card(html`<p class="muted" role="status">${filtered ? say`${list.length} matching commit(s). The graph is hidden while searching.` : say`${list.length} commit(s)`}</p>
          ${list.length ? commitRows(dir, list, filtered ? null : lanes(list), oid) : html`<p>No loaded commit matches. Try "Search all messages".</p>`}
          ${log.length >= mine.limit && mine.limit < 2000 ? btn('Show older commits', () => { mine.limit = Math.min(mine.limit + 500, 2000); update(); }, { kind: 'text', icon: 'expand_more' }) : nothing}
          ${log.length >= 2000 ? html`<p class="muted">The newest 2000 commits are shown. Search to find older ones.</p>` : nothing}`, 'git-log-card');
      })}
      ${oid ? read(`show:${dir}:${oid}`, { op: 'git-show', dir, oid }, parseShow, (c) => details(dir, c, update)) : nothing}
    </div>`;
}

export async function resetTo(dir: string, oid: string): Promise<void> {
  const mode = await dialog(`Reset the current branch to ${oid.slice(0, 7)}?`, html`<p>Commits after this one leave the branch. Choose what happens to their changes and yours.</p>
    <ul><li><strong>Soft:</strong> keeps every change, staged.</li>
    <li><strong>Mixed:</strong> keeps every change in your files, unstaged.</li>
    <li><strong>Hard:</strong> throws away the changes, including uncommitted ones.</li></ul>`,
  [{ label: 'Cancel', value: 'cancel' }, { label: 'Soft', value: 'soft' }, { label: 'Mixed', value: 'mixed' }, { label: 'Hard', value: 'hard' }], 'danger');
  if (mode !== 'soft' && mode !== 'mixed' && mode !== 'hard') return;
  if (mode === 'hard' && !(await superConfirm('all uncommitted changes and later commits', oid.slice(0, 7), 'Hard reset'))) return;
  await act({ op: 'git-reset', dir, oid, mode }, `Reset (${mode})`);
}

export async function branchHere(dir: string, oid: string): Promise<void> {
  const name = await ask('New branch here', 'Branch name');
  if (name) await act({ op: 'git-branch-create', dir, name, from: oid, noSwitch: true }, `Branch ${name} created`);
}

function details(dir: string, c: Commit, update: () => void): TemplateResult {
  const merge = c.parents.length > 1;
  const [subject, ...body] = c.message.split('\n');
  const short = c.oid.slice(0, 7);
  const apply = async (op: 'git-cherry-pick' | 'git-revert', verb: string) => {
    if (merge && !(await confirm(`${verb} a merge commit?`, 'It is compared with its first parent, the branch that received the merge.', verb))) return;
    await act({ op, dir, oid: c.oid, mainline: merge }, `${verb} done`);
  };
  return card(html`<div class="row git-group-head"><h2 class="md-typescale-title-large">${subject}</h2>
      <a class="git-close" href=${historyHref(dir)}>${icon('close')} Close</a></div>
    ${body.join('\n').trim() ? html`<p class="git-body">${body.join('\n').trim()}</p>` : nothing}
    <dl class="git-facts">
      <dt>Commit</dt><dd><code>${c.oid}</code></dd>
      <dt>Author</dt><dd>${c.author} &lt;${c.email}&gt;, ${when(c.time)}</dd>
      ${c.committer !== c.author ? html`<dt>Committed by</dt><dd>${c.committer}, ${when(c.committed)}</dd>` : nothing}
      <dt>Parents</dt><dd>${c.parents.length ? c.parents.map((p) => html`<a href=${historyHref(dir, p)}><code>${p.slice(0, 7)}</code></a> `) : 'none (first commit)'}</dd>
      ${c.refs ? html`<dt>Refs</dt><dd>${c.refs}</dd>` : nothing}
    </dl>
    <div class="row">
      ${btn('Copy id', () => copy(c.oid, 'Commit id'), { kind: 'tonal', icon: 'content_copy' })}
      ${btn('Branch here', () => branchHere(dir, c.oid), { kind: 'tonal', icon: 'account_tree' })}
      ${btn('Tag', async () => { const name = await ask('Tag this commit', 'Tag name'); if (name) act({ op: 'git-tag-create', dir, name, oid: c.oid }, `Tag ${name} created`); }, { kind: 'tonal', icon: 'sell' })}
      ${btn('Cherry-pick', () => apply('git-cherry-pick', 'Cherry-pick'), { kind: 'outlined' })}
      ${btn('Revert', () => apply('git-revert', 'Revert'), { kind: 'outlined' })}
      ${btn('Check out this commit', async () => { if (await confirm(`Check out ${short}?`, 'You will not be on a branch. Make a branch before committing, or the new commits are easy to lose.', 'Check out')) act({ op: 'git-switch-commit', dir, oid: c.oid }, 'Checked out'); }, { kind: 'text' })}
      ${btn('Reset branch to here', () => resetTo(dir, c.oid), { kind: 'text', icon: 'history' })}
    </div>
    ${viewToggle(update)}${patchView(c.patch)}`, 'git-commit-card');
}
