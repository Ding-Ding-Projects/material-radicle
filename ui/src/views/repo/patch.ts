// One patch: conversation, changes between any two revisions, commits, and merging.
import { zh } from '../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { api, authorName, Commit, Patch, RepoSummary, Revision, shortId } from '../../api';
import { load } from '../../load';
import { btn, icon, textField } from '../../c';
import { card, idChip, person, stateBadge, when } from '../parts';
import { md } from '../../markdown';
import { superConfirm, toast } from '../../ui';
import { t } from '../../i18n';
import { act, actionBtn, filterSelect, ridPath } from './common';
import { composer, getDraft, setDraft, thread } from './comments';
import { diffView, Note } from './diff';
import { commitList } from './commits';
import { assigneeEditor, labelEditor } from './people';
import { mergePanel } from './patch-merge';
import { html, say } from '../../words';
import { hub } from '../github/l';
import { hubPull } from '../github/pull';
import { ciMark } from '../ci';

const TABS: [string, string][] = [['talk', 'Conversation'], ['changes', 'Changes'], ['commits', 'Commits'], ['merge', 'Merge']];
const edits = new Map<string, { title: string; description: string }>();
const revisionEdits = new Map<string, string>();
const review = new Map<string, { revision: string; summary: string }>();
const compare = new Map<string, { from: string; to: string }>();
const chosen = new Map<string, string>();
const lineNote = new Set<string>();

/** A patch message is its title, a blank line, then the description. */
export function splitMessage(message: string, title: string): string {
  const [first, ...rest] = message.split('\n');
  return first.trim() === title.trim() ? rest.join('\n').trim() : message.trim();
}

export function quoteLine(path: string, line: number, text: string): string {
  // Source is quoted as code, with a fence longer than any run of backticks in it.
  const fence = '`'.repeat(Math.max(3, ...(text.match(/`+/g) ?? []).map((run) => run.length + 1)));
  return `On \`${path}\` line ${line}:\n\n> ${fence}\n> ${text.replace(/\s+$/, '')}\n> ${fence}\n\n`;
}

/** Commits from `head` back to, but not including, `base`. */
export async function commitsBetween(fetchPage: (page: number) => Promise<Commit[]>, base: string, perPage = 50, maxPages = 6): Promise<{ list: Commit[]; complete: boolean }> {
  const list: Commit[] = [];
  for (let page = 0; page < maxPages; page++) {
    const got = await fetchPage(page);
    for (const c of got) {
      if (c.id === base) return { list, complete: true };
      list.push(c);
    }
    if (got.length < perPage) break;
  }
  return { list, complete: false };
}

const number = (p: Patch, r: Revision) => p.revisions.indexOf(r) + 1;
const revisionLabel = (p: Patch, r: Revision) => say`Revision ${number(p, r)} (${r.oid.slice(0, 7)})`;

function pickRevision(p: Patch, label: string, value: string, onChange: (id: string) => void) {
  return filterSelect(label, value, p.revisions.map((r) => [r.id, revisionLabel(p, r)]), onChange);
}

function selected(p: Patch, update: () => void): { r: Revision; picker: TemplateResult } {
  const r = p.revisions.find((x) => x.id === chosen.get(p.id)) ?? p.revisions[p.revisions.length - 1];
  return { r, picker: html`<div class="filter-row">${pickRevision(p, say('Revision'), r.id, (id) => { chosen.set(p.id, id); update(); })}</div>` };
}

/** The comment actions of one revision, shared by both layouts. */
export function patchCommentActions(base: { rid: string; id: string; revision: string }) {
  return {
    comment: (body: string, replyTo?: string) => act({ op: "patch-comment", ...base, body, replyTo }, "Comment posted"),
    edit: (edit: string, body: string) => act({ op: "patch-comment", ...base, body, edit }, "Comment edited"),
    react: (comment: string, emoji: string, undo: boolean) => act({ op: "patch-comment-react", ...base, comment, emoji, undo }, undo ? "Reaction removed" : "Reaction added"),
    redact: (comment: string) => act({ op: "patch-comment-redact", ...base, comment }, "Comment redacted"),
  };
}

function revisionCard(repo: RepoSummary, p: Patch, r: Revision, update: () => void): TemplateResult {
  const rid = repo.rid;
  const n = number(p, r);
  const latest = n === p.revisions.length;
  const description = n === 1 ? splitMessage(r.description, p.title) : r.description;
  const editing = revisionEdits.get(r.id);
  const base = { rid, id: p.id, revision: r.id };
  return html`<li><details class="revision" ?open=${latest || p.revisions.length === 1}>
    <summary><strong>Revision ${n}</strong> by ${authorName(r.author)} ${when(r.timestamp)} <code>${r.oid.slice(0, 7)}</code> on <code>${r.base.slice(0, 7)}</code> ${ciMark(rid, r.oid)}</summary>
    ${editing !== undefined
      ? html`${textField(say('Revision description (Markdown)'), editing, (v) => revisionEdits.set(r.id, v), { multiline: true, rows: 5 })}
        <div class="row">${actionBtn('Save', async () => {
          const message = (revisionEdits.get(r.id) ?? '').trim();
          if (!message) { toast('The description cannot be empty.'); return; }
          const full = n === 1 ? `${p.title}\n\n${message}` : message;
          if (await act({ op: 'patch-edit', rid, id: p.id, revision: r.id, message: full }, say('Revision edited'))) { revisionEdits.delete(r.id); update(); }
        }, { kind: 'tonal' })}${btn(t('action.cancel'), () => { revisionEdits.delete(r.id); update(); }, { kind: 'text' })}</div>`
      : description ? html`<div class="markdown">${md(description)}</div>` : html`<p class="muted">No description.</p>`}
    <div class="row">${actionBtn('Edit description', () => { revisionEdits.set(r.id, description); update(); }, { kind: 'text', icon: 'edit' })}
      ${actionBtn(say('Check out this revision'), () => act({ op: 'patch-checkout', ...base }, 'Checked out'), { kind: 'text', icon: 'download' })}
      ${n > 1 ? actionBtn(say('Redact revision'), async () => { if (await superConfirm(say('revision and its comments from view'), r.id.slice(0, 7), 'Redact')) await act({ op: 'patch-redact', rid, revision: r.id }, say('Revision redacted')); }, { kind: 'text', icon: 'visibility_off' }) : nothing}</div>
    ${r.reviews.map((v) => html`<div class="review ${v.verdict ?? 'comment'}">${icon(v.verdict === 'accept' ? 'thumb_up' : v.verdict === 'reject' ? 'thumb_down' : 'rate_review')} ${person(v.author)} ${say(v.verdict === 'accept' ? 'accepted' : v.verdict === 'reject' ? 'rejected' : 'reviewed')} ${when(v.timestamp)}
      ${v.summary ? html`<div class="markdown">${md(v.summary)}</div>` : nothing}
      ${v.comments.map((c) => html`<div class="inline-note">${c.location ? html`<code>${c.location.path}${c.location.line ? `:${c.location.line}` : ''}</code> ` : nothing}<div class="markdown">${md(c.body)}</div></div>`)}</div>`)}
    ${r.discussions.length ? thread(r.discussions, {
      key: `rev:${r.id}`, update, canUnreact: true,
      ...patchCommentActions(base),
    }) : nothing}
    ${composer(`rev:${r.id}`, say`Comment on revision ${n} (Markdown)`, (body) => act({ op: 'patch-comment', ...base, body }, 'Comment posted'), update)}
  </details></li>`;
}

function talk(repo: RepoSummary, p: Patch, update: () => void): TemplateResult {
  return card(html`<ol class="revisions">${p.revisions.map((r) => revisionCard(repo, p, r, update))}</ol>
    <p class="help">To add a revision, check the patch out, commit, then push from the Git page.</p>`);
}

export function changes(repo: RepoSummary, p: Patch, update: () => void): TemplateResult {
  const latest = p.revisions[p.revisions.length - 1];
  const c = compare.get(p.id) ?? { from: latest.base, to: latest.oid };
  const to = p.revisions.find((r) => r.oid === c.to) ?? latest;
  const froms: [string, string][] = [
    ...p.revisions.map((r): [string, string] => [r.base, say`Base of revision ${number(p, r)} (${r.base.slice(0, 7)})`]),
    ...p.revisions.map((r): [string, string] => [r.oid, revisionLabel(p, r)]),
  ].filter(([v], i, all) => all.findIndex((x) => x[0] === v) === i);
  const notes: Note[] = [...to.reviews.flatMap((v) => v.comments), ...to.discussions].filter((x) => x.location)
    .map((x) => ({ path: x.location!.path, line: x.location!.line, body: x.body, who: authorName(x.author) }));
  const noteKey = `line:${to.id}`;
  const set = (next: { from: string; to: string }) => { compare.set(p.id, next); update(); };
  return html`${card(html`<div class="filter-row">${filterSelect('Compare from', c.from, froms, (from) => set({ ...c, from }))}
      ${filterSelect('to', c.to, p.revisions.map((r) => [r.oid, revisionLabel(p, r)]), (v) => set({ ...c, to: v }))}</div>
    <p class="help">This rad version has no command that writes a comment on a single line. It can mark an existing review comment resolved (rad patch resolve), which this page does not do yet. Select a line number to quote that line in a comment on revision ${number(p, to)}.</p>`)}
    ${c.from === c.to ? html`<p>Both sides are the same commit, so there are no changes.</p>`
      : load(`diff:${repo.rid}:${c.from}:${c.to}`, () => api.diff(repo.rid, c.from, c.to), (files) => diffView(files, {
        key: `patch:${p.id}:${c.from}:${c.to}`, update, notes, viewed: hub() ? `${repo.rid}:${p.id}:${c.to}` : undefined,
        onLine: (path, line, text) => {
          setDraft(noteKey, `${getDraft(noteKey)}${getDraft(noteKey) ? '\n' : ''}${quoteLine(path, line, text)}`);
          lineNote.add(noteKey);
          update();
          setTimeout(() => document.getElementById(`composer-${noteKey.replace(/\W/g, '-')}`)?.focus(), 0);
        },
      }))}
    ${lineNote.has(noteKey) ? html`<div class="line-composer">${card(composer(noteKey, say`Comment on revision ${number(p, to)} (Markdown)`, async (body) => {
      const ok = await act({ op: 'patch-comment', rid: repo.rid, id: p.id, revision: to.id, body }, 'Comment posted');
      if (ok) lineNote.delete(noteKey);
      return ok;
    }, update, { onCancel: () => { lineNote.delete(noteKey); update(); } }))}</div>` : nothing}`;
}

export function commitsTab(repo: RepoSummary, p: Patch, update: () => void): TemplateResult {
  const { r, picker } = selected(p, update);
  return html`${picker}${load(`patch-commits:${repo.rid}:${r.base}:${r.oid}`, () => commitsBetween((page) => api.commits(repo.rid, r.oid, page, 50), r.base), ({ list, complete }) => card(html`
    ${complete ? nothing : html`<p class="help">The base commit was not reached, so this is the newest ${list.length} commits of the revision's history.</p>`}
    ${list.length ? commitList(repo.rid, list) : html`<p>No commits in this revision.</p>`}`))}`;
}

function reviewBox(repo: RepoSummary, p: Patch, update: () => void): TemplateResult {
  const latest = p.revisions[p.revisions.length - 1];
  const d = review.get(p.id) ?? { revision: latest.id, summary: '' };
  const keep = () => review.set(p.id, d);
  const send = async (verdict: 'accept' | 'reject') => {
    if (await act({ op: 'patch-review', rid: repo.rid, id: p.id, revision: d.revision, verdict, summary: d.summary }, 'Review sent')) { review.delete(p.id); update(); }
  };
  return html`<h3 class="md-typescale-title-small">Review</h3>
    ${pickRevision(p, say('Revision to review'), d.revision, (id) => { d.revision = id; keep(); update(); })}
    ${textField('Review summary', d.summary, (v) => { d.summary = v; keep(); }, { multiline: true, rows: 3 })}
    <div class="row">${actionBtn('Accept', () => send('accept'), { kind: 'tonal', icon: 'thumb_up' })}${actionBtn('Reject', () => send('reject'), { kind: 'outlined', icon: 'thumb_down' })}</div>`;
}

/** Starts editing the title and description of a patch. */
export function editTitle(p: Patch): void { edits.set(p.id, { title: p.title, description: splitMessage(p.revisions[0]?.description ?? "", p.title) }); }

/** The form for the title and description, while they are being edited. */
export function titleEditor(repo: RepoSummary, p: Patch, update: () => void): TemplateResult | undefined {
  const draft = edits.get(p.id);
  if (!draft) return undefined;
  return html`<form class="guided-form" aria-label="Edit patch" @submit=${(e: Event) => e.preventDefault()}>
      ${textField('Title', draft.title, (v) => { draft.title = v; })}
      ${textField('Description (Markdown)', draft.description, (v) => { draft.description = v; }, { multiline: true, rows: 6 })}
      <div class="row">${actionBtn('Save changes', async () => {
        if (!draft.title.trim()) { toast('The title cannot be empty.'); return; }
        const message = `${draft.title.trim()}\n\n${draft.description.trim()}`.trim();
        if (await act({ op: 'patch-edit', rid: repo.rid, id: p.id, message }, say('Patch edited'))) { edits.delete(p.id); update(); }
      }, { kind: 'tonal' })}${btn(t('action.cancel'), () => { edits.delete(p.id); update(); }, { kind: 'text' })}</div></form>`;
}

function heading(repo: RepoSummary, p: Patch, update: () => void): TemplateResult {
  const editor = titleEditor(repo, p, update);
  if (editor) return editor;
  return html`<div class="title-row"><h2 class="md-typescale-headline-small">${p.title} ${stateBadge(p.state)}</h2>
    ${actionBtn('Edit title and description', () => { editTitle(p); update(); }, { kind: 'text', icon: 'edit' })}</div>`;
}

export function patchDetail(repo: RepoSummary, id: string, tab: string, update: () => void): TemplateResult {
  return load(`patch:${repo.rid}:${id}`, () => api.patch(repo.rid, id), (p) => {
    if (hub()) return hubPull(repo, p, tab, update);
    const rid = repo.rid;
    const base = { rid, id: p.id };
    const current = TABS.some(([k]) => k === tab) ? tab : 'talk';
    const has = p.revisions.length > 0;
    const body = !has ? card(html`<p>This patch has no revisions to show.</p>`)
      : current === 'changes' ? changes(repo, p, update)
      : current === 'commits' ? commitsTab(repo, p, update)
      : current === 'merge' ? (() => { const { r, picker } = selected(p, update); return html`${picker}${mergePanel(repo, p, r, number(p, r), update)}`; })()
      : talk(repo, p, update);
    return html`${card(html`${heading(repo, p, update)}
        <nav class="sub-tabs" aria-label="Patch sections">${TABS.map(([k, l]) => html`<a class=${current === k ? 'active' : ''} aria-current=${current === k ? 'page' : nothing} href=${ridPath(rid, 'patch', p.id, k)}>${zh(l)}</a>`)}</nav>`)}
      <div class="detail-layout"><div class="detail-main">${body}</div>
      <aside class="detail-side">${card(html`<dl class="facts"><dt>Id</dt><dd>${idChip(p.id, say('Patch id'))}</dd><dt>Author</dt><dd>${person(p.author)}</dd>
          <dt>Merged</dt><dd>${p.merges.length ? p.merges.map((m) => html`<code>${m.commit.slice(0, 7)}</code> ${when(m.timestamp)}`) : say('Not yet')}</dd></dl>
        ${has && p.state !== 'merged' ? reviewBox(repo, p, update) : nothing}
        <div class="row">
          ${p.state === 'draft' ? actionBtn('Mark ready', () => act({ op: 'patch-ready', ...base }, 'Marked ready'), { kind: 'tonal' })
            : p.state === 'open' ? actionBtn('Back to draft', () => act({ op: 'patch-ready', ...base, undo: true }, 'Back to draft'), { kind: 'text' }) : nothing}
          ${p.state === 'merged' ? nothing : actionBtn(p.state === 'archived' ? 'Unarchive' : 'Archive', () => act({ op: 'patch-archive', ...base, undo: p.state === 'archived' }, p.state === 'archived' ? 'Unarchived' : 'Archived'), { kind: 'text', icon: 'archive' })}
          ${actionBtn('Check out', () => act({ op: 'patch-checkout', ...base }, 'Checked out'), { kind: 'text', icon: 'download' })}</div>
        ${labelEditor(p.id, p.labels, (add, remove) => act({ op: 'patch-label', ...base, add, remove }, add.length ? 'Label added' : 'Label removed'), update)}
        ${assigneeEditor(repo, p.id, p.assignees, (add, remove) => act({ op: 'patch-assign', ...base, add, remove }, add.length ? 'Assigned' : 'Unassigned'), update)}
        <div class="row">${actionBtn(say('Delete patch'), async () => {
          if (!(await superConfirm(say('patch, its revisions and comments, on your node'), p.title, 'Delete'))) return;
          if (await act({ op: 'patch-delete', ...base }, say('Patch deleted'))) location.hash = ridPath(rid, 'patches');
        }, { kind: 'text', icon: 'delete' })}</div>
        <details class="cli-hint"><summary>For the command line</summary><code>rad patch checkout ${shortId(p.id)}</code></details>`)}</aside></div>`;
  });
}
