import { html, nothing, TemplateResult } from 'lit';
import { api, authorName, cloneCommand, Commit, DiffFile, Issue, Patch, RepoSummary, shortId } from '../api';
import { load, refresh } from '../load';
import { t } from '../i18n';
import { btn, chip, icon, textField, info, disabledWhy, select } from '../c';
import { pageHeader, card, idChip, person, when, stateBadge, empty, labels } from './parts';
import { md } from '../markdown';
import { copy, toast, sound, record, superConfirm, promptText } from '../ui';
import { runBridge, WHY_NO_BRIDGE, canAct } from '../bridge';
import { newSearch, searchBox, matcher } from './search';
import { exportData } from '../exports';
import { cliPanel } from './cli';
import { isWatching, toggleWatch } from '../watch';

const SECTIONS: [string, string, string][] = [
  ['source', 'repo.source', 'code'], ['commits', 'repo.commits', 'commit'], ['issues', 'repo.issues', 'adjust'], ['patches', 'repo.patches', 'merge'], ['peers', 'repo.remotes', 'group'], ['activity', 'nav.activity', 'bolt'], ['network', 'nav.network', 'sync'], ['git', 'nav.git', 'account_tree'],
];


export function repoView(params: string[], update: () => void): TemplateResult {
  const [rid, section = 'source', ...rest] = params;
  if (!rid) return empty('No repository chosen.');
  return load(`repo:${rid}`, () => api.repo(rid), (repo) => html`
    ${pageHeader(repo.name, repo.description || 'No description', html`
      ${btn(t('repo.clone'), () => copy(cloneCommand(rid), 'Clone command'), { icon: 'content_copy', important: true, title: cloneCommand(rid) })}
      ${btn(t('repo.seed'), () => act({ op: 'seed', rid }, 'Seeding started'), { kind: 'tonal', icon: 'eco', disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${btn(isWatching(rid) ? 'Stop watching' : 'Watch', () => { toggleWatch(rid, repo.name); toast(isWatching(rid) ? 'Watching: you will hear when a peer pushes' : 'Stopped watching'); update(); }, { kind: 'text', icon: isWatching(rid) ? 'notifications_off' : 'notifications_active' })}
      ${btn('Fork', () => act({ op: 'fork', rid }, 'Forked into your namespace'), { kind: 'text', icon: 'fork_right', disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${repo.visibility === 'private' ? btn('Make public', async () => { if (await superConfirm('this repository public on the Radicle network', repo.name, 'Make')) act({ op: 'publish', rid }, 'Now public'); }, { kind: 'text', icon: 'public', disabled: !canAct(), why: WHY_NO_BRIDGE }) : nothing}
      ${btn(t('repo.unseed'), async () => { if (await superConfirm('this repository on this node', repo.name, 'Stop seeding')) act({ op: 'unseed', rid }, 'Seeding stopped'); }, { kind: 'text', icon: 'block', disabled: !canAct(), why: WHY_NO_BRIDGE })}`)}
    <div class="repo-meta">${idChip(rid, 'Repository id')}<span>${repo.visibility}</span><span>${repo.seeding} seeding</span>
      <span>Delegates: ${repo.delegates.map((d) => person(d))}</span><span>Threshold ${repo.threshold}</span><code class="clone-cmd">${cloneCommand(rid)}</code></div>
    <nav class="sub-tabs" aria-label="Repository sections">${SECTIONS.map(([id, key, ic]) => html`<a href="#/repo/${encodeURIComponent(rid)}/${id}" class=${section === id || section.startsWith(id.slice(0, -1)) ? 'active' : ''} aria-current=${section === id ? 'page' : nothing}>${icon(ic)}${t(key)}${id === 'issues' ? html`<span class="count-pill">${repo.issues.open}</span>` : id === 'patches' ? html`<span class="count-pill">${repo.patches.open}</span>` : nothing}</a>`)}</nav>
    <div class="repo-body">${section_(repo, section, rest, update)}</div>`);
}

async function act(op: Parameters<typeof runBridge>[0], done: string) {
  const r = await runBridge(op);
  if (r.ok) { toast(done); sound('success'); record('action', `${op.op}`); refresh(); }
  else { toast(`That did not work: ${r.error ?? r.output}`, { tone: 'error', timeout: 9000 }); sound('error'); }
}

function section_(repo: RepoSummary, section: string, rest: string[], update: () => void): TemplateResult {
  switch (section) {
    case 'tree': return source(repo, rest.join('/'));
    case 'blob': return blob(repo, rest.join('/'));
    case 'commits': return commits(repo);
    case 'commit': return commitDetail(repo, rest[0]);
    case 'issues': return issues(repo, rest[0] ?? 'open', update);
    case 'issue': return issueDetail(repo, rest[0], update);
    case 'new-issue': return newIssue(repo, update);
    case 'patches': return patches(repo, rest[0] ?? 'open', update);
    case 'patch': return patchDetail(repo, rest[0], update);
    case 'peers': return peers(repo);
    case 'git': return gitLink(repo);
    case 'network': return repoNetwork(repo);
    case 'activity': return activity(repo);
    default: return source(repo, '');
  }
}

function crumbs(repo: RepoSummary, path: string) {
  const parts = path.split('/').filter(Boolean);
  return html`<nav class="crumbs" aria-label="Path"><a href="#/repo/${encodeURIComponent(repo.rid)}/tree">${repo.name}</a>${parts.map((p, i) => html` / <a href="#/repo/${encodeURIComponent(repo.rid)}/tree/${parts.slice(0, i + 1).join('/')}">${p}</a>`)}</nav>`;
}

// The revision being browsed: the canonical head, or a peer's branch picked in the switcher.
const revision = new Map<string, { label: string; sha: string }>();
function headOf(repo: RepoSummary) { return revision.get(repo.rid)?.sha || repo.head || repo.defaultBranch; }

function switcher(repo: RepoSummary) {
  if (!repo.head) return html``;
  return load(`remotes:${repo.rid}`, () => api.remotes(repo.rid), (list) => {
    const opts: [string, string][] = [[repo.head, `${repo.defaultBranch} (canonical)`]];
    for (const r of list) for (const [b, sha] of Object.entries(r.heads)) opts.push([sha, `${r.alias ?? shortId(r.id)} / ${b}`]);
    const cur = revision.get(repo.rid)?.sha ?? repo.head;
    return html`<label class="rev-switch">${icon('account_tree')}<select aria-label="Branch and peer" @change=${(e: Event) => { const v = (e.target as HTMLSelectElement).value; revision.set(repo.rid, { sha: v, label: opts.find((o) => o[0] === v)?.[1] ?? v }); refresh(`tree:${repo.rid}`); refresh(`readme:${repo.rid}`); }}>
      ${opts.map(([sha, label]) => html`<option value=${sha} ?selected=${sha === cur}>${label} · ${sha.slice(0, 7)}</option>`)}</select></label>`;
  }, () => html``);
}

function source(repo: RepoSummary, path: string) {
  const head = headOf(repo);
  return html`<div class="source-layout">${switcher(repo)}
    ${load(`tree:${repo.rid}:${head}:${path}`, () => api.tree(repo.rid, head, path), (tree) => card(html`
      ${crumbs(repo, path)}
      ${tree.lastCommit ? html`<p class="last-commit">${icon('commit')} <a href="#/repo/${encodeURIComponent(repo.rid)}/commit/${tree.lastCommit.id}">${tree.lastCommit.summary}</a> · ${tree.lastCommit.author.name} · ${when(tree.lastCommit.committer.time)}</p>` : nothing}
      <ul class="tree" role="list">${tree.entries.map((e) => html`<li><a href="#/repo/${encodeURIComponent(repo.rid)}/${e.kind === 'tree' ? 'tree' : 'blob'}/${e.path}">${icon(e.kind === 'tree' ? 'folder' : e.kind === 'submodule' ? 'folder_special' : 'description')}<span>${e.name}</span></a></li>`)}</ul>`, 'tree-card'))}
    ${path === '' ? load(`readme:${repo.rid}:${head}`, () => api.readme(repo.rid, head), (r) => r ? card(html`<h2 class="md-typescale-title-medium">${icon('menu_book')} ${r.path}</h2><article class="markdown">${md(r.content)}</article>`, 'readme') : html``) : nothing}
  </div>`;
}

function blob(repo: RepoSummary, path: string) {
  const head = headOf(repo);
  return load(`blob:${repo.rid}:${head}:${path}`, () => api.blob(repo.rid, head, path), (b) => card(html`
    ${crumbs(repo, path)}
    <div class="blob-actions">${btn(t('action.copy'), () => copy(b.content, 'File'), { kind: 'text', icon: 'content_copy' })}${btn('Download', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b.content])); a.download = b.name; a.click(); }, { kind: 'text', icon: 'download' })}</div>
    ${b.binary ? html`<p>This is a binary file, so it is not shown.</p>` : /\.(md|markdown)$/i.test(b.name) ? html`<article class="markdown">${md(b.content)}</article>`
      : html`<pre class="code" tabindex="0"><code>${b.content.split('\n').map((l, i) => html`<span class="ln">${i + 1}</span>${l}\n`)}</code></pre>`}`, 'blob-card'));
}

function commits(repo: RepoSummary) {
  return load(`commits:${repo.rid}`, () => api.commits(repo.rid, repo.head || undefined), (list: Commit[]) => list.length ? card(html`
    <div class="list-head">${btn(t('action.export'), () => exportData('commits', list), { kind: 'text', icon: 'download' })}</div>
    <ul class="commit-list">${list.map((c) => html`<li><a href="#/repo/${encodeURIComponent(repo.rid)}/commit/${c.id}"><strong>${c.summary}</strong></a><span class="muted">${c.author.name} · ${when(c.committer.time)}</span><button class="sha" title="Copy ${c.id}" @click=${() => copy(c.id, 'Commit id')}>${c.id.slice(0, 7)}</button></li>`)}</ul>`) : empty('No commits.'));
}

export function diffView(files: DiffFile[], notes: { path: string; line?: number; body: string; who: string }[] = []): TemplateResult {
  if (!files.length) return html`<p>No changes.</p>`;
  const noteAt = (path: string, n?: number) => notes.filter((x) => x.path === path && x.line !== undefined && x.line === n);
  return html`${files.map((f) => html`<details class="diff-file" open><summary><span class="badge">${f.state}</span> <code>${f.path}</code></summary>
    ${f.binary ? html`<p>Binary file changed.</p>` : f.hunks.map((h) => html`<div class="hunk"><div class="hunk-head">${h.header}</div><pre>${h.lines.map((l) => html`<span class="dl ${l.type}"><span class="ln">${l.old ?? ''}</span><span class="ln">${l.new ?? ''}</span>${l.type === 'addition' ? '+' : l.type === 'deletion' ? '-' : ' '}${l.line}\n</span>${noteAt(f.path, l.new).map((x) => html`<span class="inline-note"><strong>${x.who}</strong> ${x.body}</span>`)}`)}</pre></div>`)}
    ${notes.filter((x) => x.path === f.path && x.line === undefined).map((x) => html`<div class="inline-note"><strong>${x.who}</strong> on this file: ${x.body}</div>`)}
  </details>`)}`;
}

function commitDetail(repo: RepoSummary, sha: string) {
  return load(`commit:${repo.rid}:${sha}`, () => api.commit(repo.rid, sha), (d) => html`${card(html`<h2 class="md-typescale-title-large">${d.commit.summary}</h2>
    ${d.commit.description ? html`<pre class="commit-desc">${d.commit.description}</pre>` : nothing}
    <p class="muted">${d.commit.author.name} &lt;${d.commit.author.email}&gt; · ${when(d.commit.committer.time)}</p>
    <p>${idChip(d.commit.id, 'Commit id')} ${d.commit.parents.map((p) => html`Parent <a href="#/repo/${encodeURIComponent(repo.rid)}/commit/${p}"><code>${p.slice(0, 7)}</code></a> `)}</p>
    <p class="diffstat"><span class="add">+${d.stats.insertions}</span> <span class="del">-${d.stats.deletions}</span> in ${d.stats.files} files</p>`)}
    ${diffView(d.files)}`);
}

const issueSearch = newSearch();
function issues(repo: RepoSummary, state: string, update: () => void) {
  const rid = encodeURIComponent(repo.rid);
  return html`<div class="list-toolbar">
      <div class="chip-row" role="group" aria-label="Issue state">${['open', 'closed'].map((s) => html`<a class="state-link ${s === state ? 'active' : ''}" href="#/repo/${rid}/issues/${s}">${t(`state.${s}`)} ${s === 'open' ? repo.issues.open : repo.issues.closed}</a>`)}</div>
      ${searchBox('Search issues', issueSearch, update)}
      ${btn(t('action.newIssue'), () => (location.hash = `#/repo/${rid}/new-issue`), { icon: 'add', important: true, disabled: !canAct(), why: WHY_NO_BRIDGE })}
    </div>
    ${load(`issues:${repo.rid}:${state}`, () => api.issues(repo.rid, state), (list: Issue[]) => {
      const m = matcher(issueSearch);
      const shown = list.filter((i) => m.test(`${i.title} ${i.labels.join(' ')} ${authorName(i.author)}`));
      return shown.length ? html`${btn(t('action.export'), () => exportData('issues', shown), { kind: 'text', icon: 'download' })}<ul class="cob-list">${shown.map((i) => html`<li>
        <a href="#/repo/${rid}/issue/${i.id}">${icon(i.state === 'open' ? 'adjust' : 'check_circle')}<strong>${i.title}</strong></a>${labels(i.labels)}
        <span class="muted">${shortId(i.id)} opened by ${person(i.author)} ${when(i.timestamp)} · ${Math.max(0, i.discussion.length - 1)} comments</span></li>`)}</ul>` : empty(t('empty.issues'), 'task_alt');
    })}`;
}

function discussion(list: Issue['discussion'], rid: string, kind: 'issue' | 'patch', id: string) {
  return html`<ol class="discussion">${list.map((c, idx) => html`<li class="comment ${c.replyTo ? 'reply' : ''}" id="c-${c.id}">
    <header>${person(c.author)} ${idx === 0 ? 'opened this' : 'commented'} ${when(c.timestamp)}${c.edits > 1 ? html` · edited` : nothing}</header>
    <div class="markdown">${md(c.body)}</div>
    <footer>${c.reactions.map((r) => html`<span class="reaction" title=${r.authors.length + ' people'}>${r.emoji} ${r.authors.length}</span>`)}
      ${kind === 'issue' && idx > 0 ? html`<button class="react-btn" aria-label="Edit comment" ?disabled=${!canAct()} title=${canAct() ? 'Edit this comment' : WHY_NO_BRIDGE} @click=${async () => { const body = await promptText('Edit comment', c.body); if (body && body !== c.body) act({ op: 'issue-comment-edit', rid, id, comment: c.id, body } as any, 'Comment edited'); }}><span class="material-symbols-rounded" aria-hidden="true">edit</span></button>` : nothing}
      ${kind === 'issue' ? ['👍', '🎉', '❤️', '👀'].map((e) => html`<button class="react-btn" aria-label="React ${e}" ?disabled=${!canAct()} title=${canAct() ? `React ${e}` : WHY_NO_BRIDGE} @click=${() => act({ op: 'issue-react', rid, id, comment: c.id, emoji: e }, 'Reaction added')}>${e}</button>`) : nothing}
    </footer></li>`)}</ol>`;
}

const drafts = new Map<string, string>();
function composer(key: string, onSend: (body: string) => void, update: () => void) {
  const v = drafts.get(key) ?? '';
  return html`<div class="composer">${textField('Write a comment (Markdown)', v, (x) => { drafts.set(key, x); }, { multiline: true, rows: 4 })}
    <div class="row">${btn(t('action.comment'), () => { const b = (drafts.get(key) ?? '').trim(); if (!b) { toast('Write something first.'); return; } onSend(b); drafts.delete(key); update(); }, { icon: 'send', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div></div>`;
}

function issueDetail(repo: RepoSummary, id: string, update: () => void) {
  return load(`issue:${repo.rid}:${id}`, () => api.issue(repo.rid, id), (i) => html`
    <div class="detail-layout">
      <div class="detail-main">${card(html`<h2 class="md-typescale-headline-small">${i.title} ${stateBadge(i.state)}</h2>${discussion(i.discussion, repo.rid, 'issue', i.id)}
        ${composer(`issue:${i.id}`, (body) => act({ op: 'issue-comment', rid: repo.rid, id: i.id, body }, 'Comment posted'), update)}`)}</div>
      <aside class="detail-side">${card(html`<dl class="facts"><dt>Id</dt><dd>${idChip(i.id, 'Issue id')}</dd><dt>Author</dt><dd>${person(i.author)}</dd>
        <dt>Labels</dt><dd>${i.labels.length ? labels(i.labels) : 'None'}</dd><dt>Assignees</dt><dd>${i.assignees.length ? i.assignees.map(person) : 'Nobody'}</dd>
        ${i.reason ? html`<dt>Closed as</dt><dd>${i.reason}</dd>` : nothing}</dl>
        ${btn(i.state === 'open' ? 'Close issue' : 'Reopen issue', () => act({ op: 'issue-state', rid: repo.rid, id: i.id, state: i.state === 'open' ? 'closed' : 'open' }, i.state === 'open' ? 'Issue closed' : 'Issue reopened'), { kind: 'tonal', icon: i.state === 'open' ? 'check_circle' : 'replay', disabled: !canAct(), why: WHY_NO_BRIDGE })}
        ${issueTools(repo, i)}
        <p class="help">From the command line: <code>rad issue show ${shortId(i.id)}</code></p>`)}</aside>
    </div>`);
}

const newIssueDraft = { title: '', description: '', labels: '' };
function newIssue(repo: RepoSummary, update: () => void) {
  return card(html`<h2 class="md-typescale-headline-small">${t('action.newIssue')}</h2>
    <form class="guided-form" @submit=${(e: Event) => e.preventDefault()}>
      <p class="step-help">Step 1 of 2: say what is wrong or what you want, in one line.</p>
      ${textField('Title', newIssueDraft.title, (v) => { newIssueDraft.title = v; }, { supporting: 'Short and specific, for example "Clone button copies the wrong id".' })}
      <p class="step-help">Step 2 of 2: add the details someone needs to help.</p>
      ${textField('Description (Markdown)', newIssueDraft.description, (v) => { newIssueDraft.description = v; }, { multiline: true, rows: 8, supporting: 'What you did, what you expected, and what happened instead.' })}
      ${textField('Labels, separated by commas', newIssueDraft.labels, (v) => { newIssueDraft.labels = v; })}
      <div class="row">${btn('Open issue', async () => {
        if (!newIssueDraft.title.trim()) { toast('Add a title first.'); return; }
        await act({ op: 'issue-open', rid: repo.rid, title: newIssueDraft.title, description: newIssueDraft.description, labels: newIssueDraft.labels.split(',').map((s) => s.trim()).filter(Boolean) }, 'Issue opened');
        Object.assign(newIssueDraft, { title: '', description: '', labels: '' });
        location.hash = `#/repo/${encodeURIComponent(repo.rid)}/issues`;
      }, { icon: 'send', important: true, disabled: !canAct(), why: WHY_NO_BRIDGE })}${btn(t('action.cancel'), () => history.back(), { kind: 'text' })}</div>
    </form>`);
}

const patchSearch = newSearch();
function patches(repo: RepoSummary, state: string, update: () => void) {
  const rid = encodeURIComponent(repo.rid);
  const counts: Record<string, number> = repo.patches as any;
  return html`<div class="list-toolbar"><div class="chip-row" role="group" aria-label="Patch state">${['open', 'draft', 'archived', 'merged'].map((s) => html`<a class="state-link ${s === state ? 'active' : ''}" href="#/repo/${rid}/patches/${s}">${t(`state.${s}`)} ${counts[s] ?? 0}</a>`)}</div>${searchBox('Search patches', patchSearch, update)}</div>
    ${load(`patches:${repo.rid}:${state}`, () => listPatches(repo.rid, state), (list: Patch[]) => {
      const m = matcher(patchSearch);
      const shown = list.filter((p) => m.test(`${p.title} ${p.labels.join(' ')} ${authorName(p.author)}`));
      return shown.length ? html`<ul class="cob-list">${shown.map((p) => html`<li><a href="#/repo/${rid}/patch/${p.id}">${icon('merge')}<strong>${p.title}</strong></a>${labels(p.labels)}
        <span class="muted">${shortId(p.id)} by ${person(p.author)} ${when(p.timestamp)} · ${p.revisions.length} revisions · ${p.revisions.flatMap((r) => r.reviews).filter((r) => r.verdict === 'accept').length} accepted</span></li>`)}</ul>` : empty(t('empty.patches'), 'merge');
    })}`;
}

const reviewDraft = { summary: '' };
let patchLabel = '';
let patchAssignee = '';
let netScope = 'followed';
let watchRef = 'refs/heads/main';
let watchTarget = '';
let patchMessage = '';
function patchDetail(repo: RepoSummary, id: string, update: () => void) {
  return load(`patch:${repo.rid}:${id}`, () => api.patch(repo.rid, id), (p) => {
    const latest = p.revisions[p.revisions.length - 1];
    return html`<div class="detail-layout"><div class="detail-main">
      ${card(html`<h2 class="md-typescale-headline-small">${p.title} ${stateBadge(p.state)}</h2>
        <ol class="revisions">${p.revisions.map((r, n) => html`<li><header><strong>Revision ${n + 1}</strong> ${person(r.author)} ${when(r.timestamp)} <code>${r.oid.slice(0, 7)}</code> on <code>${r.base.slice(0, 7)}</code></header>
          ${r.description ? html`<div class="markdown">${md(r.description)}</div>` : nothing}
          ${r.reviews.map((v) => html`<div class="review ${v.verdict ?? 'comment'}">${icon(v.verdict === 'accept' ? 'thumb_up' : v.verdict === 'reject' ? 'thumb_down' : 'rate_review')} ${person(v.author)} ${v.verdict === 'accept' ? 'accepted' : v.verdict === 'reject' ? 'rejected' : 'reviewed'} ${when(v.timestamp)}${v.summary ? html`<div class="markdown">${md(v.summary)}</div>` : nothing}</div>`)}
          ${r.discussions.length ? discussion(r.discussions, repo.rid, 'patch', p.id) : nothing}</li>`)}</ol>
        ${composer(`patch:${p.id}`, (body) => act({ op: 'patch-comment', rid: repo.rid, id: p.id, body }, 'Comment posted'), update)}`)}
      ${latest ? card(html`<h3 class="md-typescale-title-medium">Changes in the latest revision</h3>${load(`diff:${repo.rid}:${latest.base}:${latest.oid}`, () => api.diff(repo.rid, latest.base, latest.oid), (files) => diffView(files, latest.reviews.flatMap((v) => v.comments.concat(latest.discussions).filter((c) => c.location).map((c) => ({ path: c.location!.path, line: c.location!.line, body: c.body, who: authorName(c.author) })))))}`) : nothing}
    </div><aside class="detail-side">${card(html`<dl class="facts"><dt>Id</dt><dd>${idChip(p.id, 'Patch id')}</dd><dt>Author</dt><dd>${person(p.author)}</dd><dt>Labels</dt><dd>${p.labels.length ? labels(p.labels) : 'None'}</dd>
      <dt>Merged</dt><dd>${p.merges.length ? p.merges.map((m) => html`<code>${m.commit.slice(0, 7)}</code> ${when(m.timestamp)}`) : 'Not yet'}</dd></dl>
      <h3 class="md-typescale-title-small">Review</h3>
      ${textField('Review summary', reviewDraft.summary, (v) => { reviewDraft.summary = v; }, { multiline: true, rows: 3 })}
      <div class="row">${btn('Accept', () => act({ op: 'patch-review', rid: repo.rid, id: p.id, verdict: 'accept', summary: reviewDraft.summary }, 'Review sent'), { kind: 'tonal', icon: 'thumb_up', disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${btn('Reject', () => act({ op: 'patch-review', rid: repo.rid, id: p.id, verdict: 'reject', summary: reviewDraft.summary }, 'Review sent'), { kind: 'outlined', icon: 'thumb_down', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>
      <div class="row">${btn('Check out', () => act({ op: 'patch-checkout', rid: repo.rid, id: p.id }, 'Checked out'), { kind: 'text', icon: 'download', disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${p.state === 'draft' ? btn('Mark ready', () => act({ op: 'patch-ready', rid: repo.rid, id: p.id }, 'Marked ready'), { kind: 'text', disabled: !canAct(), why: WHY_NO_BRIDGE }) : p.state === 'open' ? btn('Back to draft', () => act({ op: 'patch-ready', rid: repo.rid, id: p.id, undo: true }, 'Back to draft'), { kind: 'text', disabled: !canAct(), why: WHY_NO_BRIDGE }) : nothing}
      ${btn(p.state === 'archived' ? 'Unarchive' : 'Archive', () => act({ op: 'patch-archive', rid: repo.rid, id: p.id, undo: p.state === 'archived' }, p.state === 'archived' ? 'Unarchived' : 'Archived'), { kind: 'text', icon: 'archive', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>
      <details class="tools"><summary>Edit or redact</summary>
        ${textField('New description', patchMessage || (latest?.description ?? ''), (v) => (patchMessage = v), { multiline: true, rows: 3 })}
        <div class="row">${btn('Save description', () => act({ op: 'patch-edit', rid: repo.rid, id: p.id, message: patchMessage || (latest?.description ?? '') } as any, 'Patch edited'), { kind: 'tonal', disabled: !canAct(), why: WHY_NO_BRIDGE })}
        ${latest ? btn('Redact latest revision', async () => { if (await superConfirm('revision', latest.id.slice(0, 7), 'Redact')) act({ op: 'patch-redact', rid: repo.rid, revision: latest.id } as any, 'Revision redacted'); }, { kind: 'text', icon: 'visibility_off', disabled: !canAct(), why: WHY_NO_BRIDGE }) : nothing}</div>
        <p class="help">To push a new revision or merge, check the patch out and use the Git page: commit, then Push to Radicle on the patch branch, or merge it into the default branch and push.</p></details>
      <div class="row">${textField('Add a label', patchLabel, (v) => (patchLabel = v.trim()))}${btn('Add', () => act({ op: 'patch-label', rid: repo.rid, id: p.id, add: [patchLabel] }, 'Label added'), { kind: 'text', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>
      <div class="row">${textField('Person (did:key:…)', patchAssignee, (v) => (patchAssignee = v.trim()))}${btn('Assign', () => act({ op: 'patch-assign', rid: repo.rid, id: p.id, add: [patchAssignee] } as any, 'Assigned'), { kind: 'text', disabled: !canAct(), why: WHY_NO_BRIDGE })}${btn('Unassign', () => act({ op: 'patch-assign', rid: repo.rid, id: p.id, remove: [patchAssignee] } as any, 'Unassigned'), { kind: 'text', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>
      <div class="row">${btn('Delete patch', async () => { if (await superConfirm('patch', p.title, 'Delete')) act({ op: 'patch-delete', rid: repo.rid, id: p.id } as any, 'Patch deleted'); }, { kind: 'text', icon: 'delete', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>
      <p class="help">Check it out locally: <code>rad patch checkout ${shortId(p.id)}</code> ${info('This makes a local branch with the patch so you can build and test it.')}</p>`)}</aside></div>`;
  });
}

/**
 * Patches in one state. Some radicle-httpd versions list no patches that were opened by a push
 * until their list is rebuilt, though each patch opens by id; on a host with actions, fall back to
 * the node's own list of patch ids.
 */
async function listPatches(rid: string, state: string): Promise<Patch[]> {
  const list = await api.patches(rid, state);
  if (list.length || !canAct()) return list;
  const r = await runBridge({ op: 'cob-list', rid, type: 'xyz.radicle.patch' } as any);
  const ids = [...new Set(r.ok ? r.output.match(/\b[0-9a-f]{40}\b/g) ?? [] : [])].slice(0, 200);
  const all = await Promise.all(ids.map((id) => api.patch(rid, id).catch(() => null)));
  return all.filter((p): p is Patch => !!p && p.state === state);
}

function peers(repo: RepoSummary) {
  return load(`remotes:${repo.rid}`, () => api.remotes(repo.rid), (list) => list.length ? card(html`<ul class="peer-list">${list.map((r) => html`<li>${person({ id: r.id, alias: r.alias })}${r.delegate ? html`<span class="badge">delegate</span>` : nothing}
    <span class="heads">${Object.entries(r.heads).map(([b, sha]) => html`<code title=${sha}>${b} ${sha.slice(0, 7)}</code> `)}</span></li>`)}</ul>`) : empty('No peers have pushed to this repository yet.', 'group_off'));
}

function gitLink(repo: RepoSummary) {
  if (!canAct()) return card(html`<p>Git operations run on the host.</p>${disabledWhy(WHY_NO_BRIDGE)}`);
  return load(`git:link:${repo.rid}`, async () => JSON.parse((await runBridge({ op: 'git-workspaces' } as any)).output || '[]') as { name: string; rid: string }[], (list) => {
    const w = list.find((x) => x.rid === repo.rid);
    return card(w ? html`<p>This repository is checked out as <strong>${w.name}</strong>.</p>${btn('Open in Git', () => (location.hash = `#/git/${encodeURIComponent(w.name)}/changes`), { icon: 'account_tree', important: true })}`
      : html`<p>No working copy yet.</p>${btn('Check out', () => act({ op: 'git-checkout-rid', rid: repo.rid } as any, 'Checked out'), { icon: 'download', important: true })}`);
  });
}

function repoNetwork(repo: RepoSummary) {
  const rid = repo.rid;
  return html`${card(html`<h2 class="md-typescale-title-large">Sync with the network</h2><p class="help">Fetch the newest refs from seeds, or announce yours so others fetch them.</p>
    <div class="row">${btn('Sync', () => act({ op: 'sync', rid }, 'Synced'), { icon: 'sync', important: true, disabled: !canAct(), why: WHY_NO_BRIDGE })}
    ${btn('Fetch only', () => act({ op: 'sync', rid, mode: 'fetch' }, 'Fetched'), { kind: 'tonal', disabled: !canAct(), why: WHY_NO_BRIDGE })}
    ${btn('Announce only', () => act({ op: 'sync', rid, mode: 'announce' }, 'Announced'), { kind: 'tonal', disabled: !canAct(), why: WHY_NO_BRIDGE })}
    ${btn('Remove local copy', async () => { if (await superConfirm('the local copy of this repository', repo.name, 'Remove')) act({ op: 'clean', rid }, 'Removed'); }, { kind: 'text', icon: 'delete', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>`)}
  ${card(html`<h2 class="md-typescale-title-large">Seeding</h2><p class="help">Seed this repository with a scope: followed fetches only delegates and people you follow; all fetches everyone.</p>
    <div class="row">${select('Scope', netScope, [['followed', 'Followed'], ['all', 'All']], (v) => (netScope = v))}
    ${btn('Seed', () => act({ op: 'seed', rid, scope: netScope } as any, 'Seeding policy saved'), { kind: 'tonal', icon: 'eco', disabled: !canAct(), why: WHY_NO_BRIDGE })}
    ${btn('Stop seeding', () => act({ op: 'unseed', rid }, 'Stopped seeding'), { kind: 'text', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>`)}
  ${card(html`<h2 class="md-typescale-title-large">Watch a ref</h2><p class="help">Wait up to 55 seconds for a branch or tag to change, or to reach a commit.</p>
    <form class="row" @submit=${(e: Event) => e.preventDefault()}>${textField('Ref', watchRef, (v) => (watchRef = v.trim()), { placeholder: 'refs/heads/main' })}${textField('Target commit (optional)', watchTarget, (v) => (watchTarget = v.trim()))}
    ${btn('Watch', () => act({ op: 'watch', rid, ref: watchRef, target: watchTarget || undefined, seconds: 55 } as any, 'The ref changed'), { kind: 'tonal', icon: 'visibility', disabled: !canAct(), why: WHY_NO_BRIDGE })}</form>`)}
  <div class="grid">
    ${cliPanel('Sync status', 'Which seeds have the same refs as you.', { op: 'sync-status', rid }, canAct(), `sync:${rid}`)}
    ${cliPanel('Delegates', 'Who can sign changes to this repository.', { op: 'inspect', rid, what: 'delegates' }, canAct(), `del:${rid}`)}
    ${cliPanel('Identity document', 'The signed document that defines the repository.', { op: 'inspect', rid, what: 'identity' }, canAct(), `idd:${rid}`)}
    ${cliPanel('Identity changes', 'Proposed and accepted changes to the identity document.', { op: 'id-list', rid }, canAct(), `idl:${rid}`)}
    ${cliPanel('Refs', 'Every signed ref of every peer.', { op: 'inspect', rid, what: 'refs' }, canAct(), `refs:${rid}`)}
    ${cliPanel('Collaborative objects: issues', 'Every issue object stored in the repository (rad cob list).', { op: 'cob-list', rid, type: 'xyz.radicle.issue' } as any, canAct(), `cobi:${rid}`)}
    ${cliPanel('Collaborative objects: patches', 'Every patch object.', { op: 'cob-list', rid, type: 'xyz.radicle.patch' } as any, canAct(), `cobp:${rid}`)}
    ${cliPanel('Seeding policy', 'How your node treats this repository.', { op: 'inspect', rid, what: 'policy' }, canAct(), `pol:${rid}`)}
  </div>`;
}

const issueForm = { label: '', assignee: '', title: '', description: '' };
function issueTools(repo: RepoSummary, i: Issue) {
  return html`<details class="tools"><summary>Labels, people and editing</summary>
    <div class="row">${textField('Label', issueForm.label, (v) => (issueForm.label = v.trim()))}
      ${btn('Add', () => act({ op: 'issue-label', rid: repo.rid, id: i.id, add: [issueForm.label] }, 'Label added'), { kind: 'text', disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${btn('Remove', () => act({ op: 'issue-label', rid: repo.rid, id: i.id, remove: [issueForm.label] }, 'Label removed'), { kind: 'text', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>
    <div class="row">${textField('Person (did:key:…)', issueForm.assignee, (v) => (issueForm.assignee = v.trim()))}
      ${btn('Assign', () => act({ op: 'issue-assign', rid: repo.rid, id: i.id, add: [issueForm.assignee] }, 'Assigned'), { kind: 'text', disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${btn('Unassign', () => act({ op: 'issue-assign', rid: repo.rid, id: i.id, remove: [issueForm.assignee] }, 'Unassigned'), { kind: 'text', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>
    ${textField('New title', issueForm.title || i.title, (v) => (issueForm.title = v))}
    ${textField('New description', issueForm.description || (i.discussion[0]?.body ?? ''), (v) => (issueForm.description = v), { multiline: true, rows: 4 })}
    <div class="row">${btn('Save edit', () => act({ op: 'issue-edit', rid: repo.rid, id: i.id, title: issueForm.title || i.title, description: issueForm.description || (i.discussion[0]?.body ?? '') }, 'Issue edited'), { kind: 'tonal', disabled: !canAct(), why: WHY_NO_BRIDGE })}
    ${btn('Delete issue', async () => { if (await superConfirm('issue', i.title, 'Delete')) act({ op: 'issue-delete', rid: repo.rid, id: i.id }, 'Issue deleted'); }, { kind: 'text', icon: 'delete', disabled: !canAct(), why: WHY_NO_BRIDGE })}</div>
  </details>`;
}

function activity(repo: RepoSummary) {
  return load(`activity:${repo.rid}`, async () => {
    const [issues, patches, commits] = await Promise.all([
      Promise.all(['open', 'closed'].map((s) => api.issues(repo.rid, s).catch(() => [] as Issue[]))).then((x) => x.flat()),
      Promise.all(['open', 'draft', 'merged', 'archived'].map((s) => listPatches(repo.rid, s).catch(() => [] as Patch[]))).then((x) => x.flat()),
      api.commits(repo.rid, repo.head || undefined).catch(() => [] as Commit[]),
    ]);
    const ev: { at: number; icon: string; text: string; href: string }[] = [];
    const rid = encodeURIComponent(repo.rid);
    for (const i of issues) for (const [n, c] of i.discussion.entries()) ev.push({ at: c.timestamp, icon: n ? 'chat' : 'adjust', text: `${authorName(c.author)} ${n ? 'commented on' : 'opened'} issue ${i.title}`, href: `#/repo/${rid}/issue/${i.id}` });
    for (const p of patches) for (const [n, r] of p.revisions.entries()) {
      ev.push({ at: r.timestamp, icon: 'merge', text: `${authorName(r.author)} ${n ? `pushed revision ${n + 1} of` : 'opened'} patch ${p.title}`, href: `#/repo/${rid}/patch/${p.id}` });
      for (const v of r.reviews) ev.push({ at: v.timestamp, icon: 'rate_review', text: `${authorName(v.author)} ${v.verdict === 'accept' ? 'accepted' : v.verdict === 'reject' ? 'rejected' : 'reviewed'} patch ${p.title}`, href: `#/repo/${rid}/patch/${p.id}` });
    }
    for (const c of commits) ev.push({ at: c.committer.time, icon: 'commit', text: `${c.author.name} committed ${c.summary}`, href: `#/repo/${rid}/commit/${c.id}` });
    return ev.sort((a, b) => b.at - a.at).slice(0, 200);
  }, (ev) => ev.length ? card(html`<ol class="activity">${ev.map((e) => html`<li>${icon(e.icon)}<a href=${e.href}>${e.text}</a>${when(e.at)}</li>`)}</ol>`) : empty('No activity yet.', 'bolt'));
}
