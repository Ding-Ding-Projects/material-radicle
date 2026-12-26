// One issue, and the form for a new one.
import { zh } from '../../cantonese';
import { extensionBar } from '../extensions';
import { presetBar } from '../../presets';
import { nothing, TemplateResult } from 'lit';
import { discardText } from '../../discard';
import { api, Issue, RepoSummary, shortId } from '../../api';
import { load } from '../../load';
import { btn, textField } from '../../c';
import { card, idChip, person, stateBadge } from '../parts';
import { superConfirm, toast } from '../../ui';
import { t } from '../../i18n';
import { act, actionBtn, ridPath } from './common';
import { composer, thread } from './comments';
import { assigneeEditor, labelEditor, LABEL } from './people';
import { html, say } from '../../words';
import { hub } from '../github/l';
import { hubIssue } from '../github/issue';

const edits = new Map<string, { title: string; description: string }>();

function heading(repo: RepoSummary, i: Issue, update: () => void): TemplateResult {
  const draft = edits.get(i.id);
  if (draft) {
    return html`<form class="guided-form" aria-label="Edit issue" @submit=${(e: Event) => e.preventDefault()}>
      ${textField('Title', draft.title, (v) => { draft.title = v; })}
      ${textField('Description (Markdown)', draft.description, (v) => { draft.description = v; }, { multiline: true, rows: 8 })}
      <div class="row">${actionBtn('Save changes', async () => {
        if (!draft.title.trim()) { toast('The title cannot be empty.'); return; }
        if (await act({ op: 'issue-edit', rid: repo.rid, id: i.id, title: draft.title.trim(), description: draft.description }, 'Issue edited')) { edits.delete(i.id); update(); }
      }, { kind: 'tonal' })}${btn(t('action.cancel'), () => { edits.delete(i.id); update(); }, { kind: 'text' })}</div></form>`;
  }
  return html`<div class="title-row"><h2 class="md-typescale-headline-small">${i.title} ${stateBadge(i.state)}</h2>
    ${actionBtn('Edit title and description', () => { edits.set(i.id, { title: i.title, description: i.discussion[0]?.body ?? '' }); update(); }, { kind: 'text', icon: 'edit' })}</div>`;
}

export function issueDetail(repo: RepoSummary, id: string, update: () => void): TemplateResult {
  return load(`issue:${repo.rid}:${id}`, () => api.issue(repo.rid, id), (i) => {
    if (hub()) return hubIssue(repo, i, edits.has(i.id) ? heading(repo, i, update) : undefined, () => { edits.set(i.id, { title: i.title, description: i.discussion[0]?.body ?? '' }); update(); }, update);
    const rid = repo.rid;
    const base = { rid, id: i.id };
    const state = (s: 'open' | 'closed', reason: string | undefined, done: string) => act({ op: 'issue-state', ...base, state: s, reason }, done);
    return html`<div class="detail-layout">
      <div class="detail-main">${card(html`${heading(repo, i, update)}
        ${thread(i.discussion, {
          key: `issue:${i.id}`, update, rootId: i.discussion[0]?.id,
          comment: (body, replyTo) => act({ op: 'issue-comment', ...base, body, replyTo }, 'Comment posted'),
          edit: (comment, body) => act({ op: 'issue-comment-edit', ...base, comment, body }, 'Comment edited'),
          react: (comment, emoji) => act({ op: 'issue-react', ...base, comment, emoji }, 'Reaction added'),
        })}
        ${composer(`issue:${i.id}`, 'Write a comment (Markdown)', (body) => act({ op: 'issue-comment', ...base, body }, 'Comment posted'), update)}`)}</div>
      <aside class="detail-side">${card(html`<dl class="facts"><dt>Id</dt><dd>${idChip(i.id, 'Issue id')}</dd><dt>Author</dt><dd>${person(i.author)}</dd>
          ${i.state === 'closed' ? html`<dt>Closed as</dt><dd>${i.reason === 'solved' ? 'Solved' : zh('Closed')}</dd>` : nothing}</dl>
        <div class="row">${i.state === 'open'
          ? html`${actionBtn('Close as solved', () => state('closed', 'solved', 'Issue closed as solved'), { kind: 'tonal', icon: 'check_circle' })}${actionBtn('Close', () => state('closed', undefined, 'Issue closed'), { kind: 'outlined', icon: 'cancel' })}`
          : actionBtn('Reopen issue', () => state('open', undefined, 'Issue reopened'), { kind: 'tonal', icon: 'replay' })}</div>
        ${labelEditor(i.id, i.labels, (add, remove) => act({ op: 'issue-label', ...base, add, remove }, add.length ? 'Label added' : 'Label removed'), update)}
        ${assigneeEditor(repo, i.id, i.assignees, (add, remove) => act({ op: 'issue-assign', ...base, add, remove }, add.length ? 'Assigned' : 'Unassigned'), update)}
        <div class="row">${actionBtn('Delete issue', async () => {
          if (!(await superConfirm(say('issue and its comments, on your node'), i.title, 'Delete'))) return;
          if (await act({ op: 'issue-delete', ...base }, 'Issue deleted')) location.hash = ridPath(rid, 'issues');
        }, { kind: 'text', icon: 'delete' })}</div>
        <details class="cli-hint"><summary>For the command line</summary><code>rad issue show ${shortId(i.id)}</code></details>`)}</aside>
    </div>`;
  });
}

const fresh = { title: '', description: '', labels: '' };
export function newIssue(repo: RepoSummary, update: () => void): TemplateResult {
  return card(html`<h2 class="md-typescale-headline-small">${t('action.newIssue')}</h2>
    <form class="guided-form" @submit=${(e: Event) => e.preventDefault()}>
      ${presetBar('issue', () => fresh, (v) => { Object.assign(fresh, v); update(); })}
      ${extensionBar('issue.new', () => fresh, (v) => { Object.assign(fresh, v); update(); }, update)}
      <p class="step-help">Step 1 of 2: say what is wrong or what you want, in one line.</p>
      ${textField('Title', fresh.title, (v) => { fresh.title = v; }, { supporting: 'Short and specific, for example "Clone button copies the wrong id".' })}
      <p class="step-help">Step 2 of 2: add the details someone needs to help.</p>
      ${textField('Description (Markdown)', fresh.description, (v) => { fresh.description = v; }, { multiline: true, rows: 8, supporting: 'What you did, what you expected, and what happened instead.' })}
      ${textField('Labels, separated by commas', fresh.labels, (v) => { fresh.labels = v; })}
      <div class="row">${actionBtn('Open issue', async () => {
        if (!fresh.title.trim()) { toast('Add a title first.'); return; }
        const list = fresh.labels.split(',').map((s) => s.trim()).filter(Boolean);
        const bad = list.find((l) => !LABEL.test(l));
        if (bad) { toast(`The label "${bad}" has characters that are not allowed.`); return; }
        if (!(await act({ op: 'issue-open', rid: repo.rid, title: fresh.title.trim(), description: fresh.description, labels: list }, 'Issue opened'))) return;
        Object.assign(fresh, { title: '', description: '', labels: '' });
        update();
        location.hash = ridPath(repo.rid, 'issues');
      }, { icon: 'send', important: true })}${btn(t('draft.discard'), () => discardText(fresh, 'new issue', update), { kind: 'text', icon: 'delete' })}${btn(t('action.cancel'), () => history.back(), { kind: 'text' })}</div>
    </form>`);
}
