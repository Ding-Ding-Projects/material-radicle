// One issue in the GitHub layout. The same actions as the issue page with Radicle words.
import { TemplateResult } from 'lit';
import { authorName, Issue, RepoSummary, shortId } from '../../api';
import { btn, icon } from '../../c';
import { superConfirm, toast } from '../../ui';
import { isWatching, toggleWatch } from '../../watch';
import { act, actionBtn, ridPath } from '../repo/common';
import { composer, thread } from '../repo/comments';
import { assigneeEditor, labelEditor } from '../repo/people';
import { card, idChip, when } from '../parts';
import { html, say } from '../../words';
import { bi } from './l';
import { statePill } from './pull';

export function hubIssue(repo: RepoSummary, i: Issue, heading: TemplateResult | undefined, edit: () => void, update: () => void): TemplateResult {
  const rid = repo.rid;
  const base = { rid, id: i.id };
  const comments = Math.max(0, i.discussion.length - 1);
  const state = (s: 'open' | 'closed', reason: string | undefined, done: string) => act({ op: 'issue-state', ...base, state: s, reason }, done);
  return html`<div class="hub-issue">
    ${heading ?? html`<div class="hub-issue-title"><h2><span data-user-text>${i.title}</span> <span class="muted">${shortId(i.id)}</span></h2>
      <div class="row">${actionBtn(bi('Edit', '編輯'), edit, { kind: 'outlined', icon: 'edit' })}${btn(bi('New issue', '開新議題'), () => (location.hash = ridPath(rid, 'new-issue')), { kind: 'tonal' })}</div></div>`}
    <p class="hub-sub">${statePill(i.state === 'open' ? 'open' : 'archived', i.state === 'open' ? 'adjust' : 'check_circle')} <span><strong data-user-text>${authorName(i.author)}</strong> ${bi('opened this', '開咗呢個議題')} ${when(i.timestamp)}, ${comments} ${bi(comments === 1 ? 'comment' : 'comments', '則留言')}${i.state === 'closed' ? ` · ${i.reason === 'solved' ? bi('closed as completed', '做完關閉') : bi('closed', '已關閉')}` : ''}</span></p>
    <div class="hub-columns"><div class="hub-main">
      <div class="hub-thread">${thread(i.discussion, {
        key: `issue:${i.id}`, update, rootId: i.discussion[0]?.id,
        comment: (body, replyTo) => act({ op: 'issue-comment', ...base, body, replyTo }, bi('Comment posted', '留言咗')),
        edit: (comment, body) => act({ op: 'issue-comment-edit', ...base, comment, body }, bi('Comment edited', '改咗留言')),
        react: (comment, emoji) => act({ op: 'issue-react', ...base, comment, emoji }, bi('Reaction added', '加咗回應')),
      })}</div>
      ${composer(`issue:${i.id}`, bi('Add a comment', '加留言'), (body) => act({ op: 'issue-comment', ...base, body }, bi('Comment posted', '留言咗')), update)}
      <div class="row hub-end">${i.state === 'open'
        ? html`${actionBtn(bi('Close as completed', '做完，關閉'), () => state('closed', 'solved', bi('Closed as completed', '做完關閉咗')), { kind: 'outlined', icon: 'check_circle' })}${actionBtn(bi('Close for another reason', '其他原因關閉'), () => state('closed', undefined, bi('Closed', '關閉咗')), { kind: 'text' })}`
        : actionBtn(bi('Reopen issue', '重開議題'), () => state('open', undefined, bi('Reopened', '重開咗')), { kind: 'tonal', icon: 'replay' })}</div>
    </div>
    <aside class="hub-side">${card(html`
      ${assigneeEditor(repo, i.id, i.assignees, (add, remove) => act({ op: 'issue-assign', ...base, add, remove }, add.length ? bi('Assigned', '指派咗') : bi('Unassigned', '取消指派')), update)}
      ${labelEditor(i.id, i.labels, (add, remove) => act({ op: 'issue-label', ...base, add, remove }, add.length ? bi('Label added', '加咗標籤') : bi('Label removed', '移除咗標籤')), update)}
      <h3>${bi('Notifications', '通知')}</h3>
      ${btn(isWatching(rid) ? bi('Stop watching', '唔再留意') : bi('Watch this repository', '留意呢個倉庫'), () => { toggleWatch(rid, repo.name); toast(isWatching(rid) ? bi('Watching', '留意緊') : bi('Stopped watching', '唔再留意')); update(); }, { kind: 'outlined', icon: 'visibility' })}
      <p class="help">${bi('Watching covers the whole repository.', '留意係成個倉庫一齊計。')}</p>
      <h3>${bi('Issue ID', '議題 ID')}</h3>${idChip(i.id, 'Issue id')}
      <details class="cli-hint"><summary>${bi('For the command line', '用指令列嘅話')}</summary><code>rad issue show ${shortId(i.id)}</code></details>`)}
      ${actionBtn(bi('Delete issue', '刪除議題'), async () => {
        if (!(await superConfirm(say('issue and its comments, on your node'), i.title, bi('Delete', '刪除')))) return;
        if (await act({ op: 'issue-delete', ...base }, bi('Deleted', '刪咗'))) location.hash = ridPath(rid, 'issues');
      }, { kind: 'text', icon: 'delete' })}
      <p class="help">${bi('Deleting removes it from your server. Copies on other servers may keep it.', '刪除只係喺你部伺服器移走，其他伺服器可能仲有副本。')}</p>
    </aside></div></div>`;
}
