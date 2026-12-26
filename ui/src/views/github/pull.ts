// The pull request page in the GitHub layout: Conversation, Commits and Files changed. Everything it
// does runs the same host action as the patch page.
import { nothing, TemplateResult } from 'lit';
import { api, authorName, Patch, RepoSummary, Revision, shortId } from '../../api';
import { load, refresh } from '../../load';
import { btn, disabledWhy, icon, progress, textField } from '../../c';
import { canAct, WHY_NO_BRIDGE } from '../../bridge';
import { md } from '../../markdown';
import { superConfirm, toast } from '../../ui';
import { act, actionBtn, didOf, ridPath, selfDid } from '../repo/common';
import { composer, thread } from '../repo/comments';
import { assigneeEditor, labelEditor } from '../repo/people';
import { changes, commitsBetween, commitsTab, patchCommentActions, splitMessage, titleEditor, editTitle } from '../repo/patch';
import { isMerging, mergeCopy, mergeOutput, runMerge, CopyState } from '../repo/patch-merge';
import { avatar, card, idChip, person, when } from '../parts';
import { html, say } from '../../words';
import { bi } from './l';
import { MergeLine, mergeLines, missingCount, verdicts } from './merge-state';

const reviewing = new Set<string>();
const reviewText = new Map<string, string>();
const revisionEdits = new Map<string, string>();

const STATES: Record<string, [string, string]> = { open: ['Open', '開放'], draft: ['Draft', '草稿'], merged: ['Merged', '已合併'], archived: ['Closed', '已關閉'] };
export const stateName = (s: string) => bi(...(STATES[s] ?? [s, s]));
export const statePill = (state: string, iconName: string) => html`<span class="hub-state ${state}">${icon(iconName)}${stateName(state)}</span>`;

const latestOf = (p: Patch) => p.revisions[p.revisions.length - 1];
const commentCount = (p: Patch) => p.revisions.reduce((n, r) => n + r.discussions.length, p.revisions.length ? 1 : 0);

export function hubPull(repo: RepoSummary, p: Patch, tab: string, update: () => void): TemplateResult {
  const rid = repo.rid;
  const current = tab === 'commits' || tab === 'changes' ? tab : 'talk';
  // The old Merge address opens Conversation at the merge box.
  if (tab === 'merge') setTimeout(() => document.getElementById('merge-box')?.scrollIntoView({ block: 'start' }), 50);
  const latest = latestOf(p);
  if (!latest) return card(html`<p>${bi('This pull request has no updates to show.', '呢個拉取請求冇任何更新。')}</p>`);
  const commits = load(`hub-pr-commits:${rid}:${latest.base}:${latest.oid}`, () => commitsBetween((page) => api.commits(rid, latest.oid, page, 50), latest.base), ({ list, complete }) => html`${complete ? list.length : `${list.length}+`}`, () => html``);
  const tabs: [string, string, [string, string], unknown][] = [
    ['talk', 'forum', ['Conversation', '對話'], commentCount(p)], ['commits', 'commit', ['Commits', '提交'], commits],
    ['changes', 'difference', ['Files changed', '改咗嘅檔案'], load(`hub-pr-files:${rid}:${latest.base}:${latest.oid}`, () => api.diff(rid, latest.base, latest.oid), (f) => html`${f.length}`, () => html``)],
  ];
  return html`<div class="hub-pr">
    ${titleEditor(repo, p, update) ?? html`<div class="hub-issue-title"><h2><span data-user-text>${p.title}</span> <span class="muted">${shortId(p.id)}</span></h2>
      <div class="row">${actionBtn(bi('Edit', '編輯'), () => { editTitle(p); update(); }, { kind: 'outlined', icon: 'edit' })}
        ${actionBtn(bi('Check out', '簽出'), () => act({ op: 'patch-checkout', rid, id: p.id }, bi('Checked out', '簽出咗')), { kind: 'tonal', icon: 'download' })}</div></div>`}
    <p class="hub-sub">${statePill(p.state, 'merge')} <span><strong data-user-text>${authorName(p.author)}</strong> ${p.state === 'merged' ? bi('merged into', '已合併入') : bi('wants to merge into', '想合併入')} <code>${repo.defaultBranch}</code></span></p>
    <nav class="sub-tabs" aria-label=${bi('Pull request sections', '拉取請求分頁')}>${tabs.map(([k, ic, label, n]) => html`<a class=${current === k ? 'active' : ''} aria-current=${current === k ? 'page' : nothing} href=${ridPath(rid, 'patch', p.id, k)}>${icon(ic)}${bi(...label)} <span class="count-pill">${n}</span></a>`)}</nav>
    ${current === 'commits' ? commitsTab(repo, p, update)
      : current === 'changes' ? html`<div class="row hub-review-row">${btn(bi('Review changes', '審查改動'), () => { if (!reviewing.delete(p.id)) reviewing.add(p.id); update(); }, { icon: 'rate_review', disabled: !canAct() || p.state === 'merged', why: p.state === 'merged' ? bi('This pull request is already merged.', '呢個拉取請求已經合併咗。') : WHY_NO_BRIDGE })}</div>
        ${reviewing.has(p.id) ? reviewForm(repo, p, update) : nothing}${changes(repo, p, update)}`
      : html`<div class="hub-columns"><div class="hub-main">${conversation(repo, p, update)}</div>${side(repo, p, update)}</div>`}
  </div>`;
}

function reviewForm(repo: RepoSummary, p: Patch, update: () => void): TemplateResult {
  const latest = latestOf(p);
  const send = async (verdict: 'comment' | 'accept' | 'reject') => {
    const summary = (reviewText.get(p.id) ?? '').trim();
    if (verdict === 'comment' && !summary) { toast(bi('Write something first.', '寫啲嘢先。')); return; }
    const op = verdict === 'comment'
      ? { op: 'patch-comment', rid: repo.rid, id: p.id, revision: latest.id, body: summary }
      : { op: 'patch-review', rid: repo.rid, id: p.id, revision: latest.id, verdict, summary };
    if (await act(op, bi('Review sent', '審查已送出'))) { reviewText.delete(p.id); reviewing.delete(p.id); update(); }
  };
  return card(html`${textField(bi('Review summary', '審查總結'), reviewText.get(p.id) ?? '', (v) => { reviewText.set(p.id, v); }, { multiline: true, rows: 3 })}
    <div class="row">${actionBtn(bi('Comment', '留言'), () => send('comment'), { kind: 'outlined' })}${actionBtn(bi('Approve', '批准'), () => send('accept'), { kind: 'tonal', icon: 'thumb_up' })}${actionBtn(bi('Request changes', '要求改動'), () => send('reject'), { kind: 'outlined', icon: 'thumb_down' })}</div>`, 'hub-review');
}

function box(who: Revision['author'], meta: TemplateResult, body: TemplateResult, tag = ''): TemplateResult {
  return html`<div class="hub-comment">${avatar(who)}<div class="hub-box"><div class="hub-box-head"><span><strong data-user-text>${authorName(who)}</strong> ${meta}</span>${tag ? html`<span class="hub-pill">${tag}</span>` : nothing}</div><div class="hub-box-body">${body}</div></div></div>`;
}
const event = (iconName: string, text: TemplateResult) => html`<p class="hub-event">${icon(iconName)}<span>${text}</span></p>`;

function updateBlock(repo: RepoSummary, p: Patch, r: Revision, n: number, update: () => void): TemplateResult {
  const base = { rid: repo.rid, id: p.id, revision: r.id };
  const description = n === 1 ? splitMessage(r.description, p.title) : r.description;
  const editing = revisionEdits.get(r.id);
  const save = async () => {
    const message = (revisionEdits.get(r.id) ?? '').trim();
    if (!message) { toast(bi('The description cannot be empty.', '描述唔可以留空。')); return; }
    if (await act({ op: 'patch-edit', rid: repo.rid, id: p.id, revision: r.id, message: n === 1 ? `${p.title}\n\n${message}` : message }, bi('Description saved', '描述儲存咗'))) { revisionEdits.delete(r.id); update(); }
  };
  const body = editing !== undefined
    ? html`${textField(bi('Description (Markdown)', '描述（Markdown）'), editing, (v) => revisionEdits.set(r.id, v), { multiline: true, rows: 5 })}
      <div class="row">${actionBtn(bi('Save', '儲存'), save, { kind: 'tonal' })}${btn(bi('Cancel', '取消'), () => { revisionEdits.delete(r.id); update(); }, { kind: 'text' })}</div>`
    : html`${description ? html`<div class="markdown">${md(description)}</div>` : html`<p class="muted">${bi('No description.', '冇描述。')}</p>`}`;
  const tools = html`<details class="hub-tools"><summary aria-label=${bi(`Actions for update ${n}`, `更新 ${n} 嘅動作`)}>${icon('more_horiz')}</summary><div class="row">
    ${actionBtn(bi('Edit description', '編輯描述'), () => { revisionEdits.set(r.id, description); update(); }, { kind: 'text', icon: 'edit' })}
    ${actionBtn(bi('Check out this update', '簽出呢次更新'), () => act({ op: 'patch-checkout', ...base }, bi('Checked out', '簽出咗')), { kind: 'text', icon: 'download' })}
    ${n > 1 ? actionBtn(bi('Redact update', '撤回呢次更新'), async () => { if (await superConfirm(say('revision and its comments from view'), r.id.slice(0, 7), bi('Redact', '撤回'))) await act({ op: 'patch-redact', rid: repo.rid, revision: r.id }, bi('Update redacted', '更新已撤回')); }, { kind: 'text', icon: 'visibility_off' }) : nothing}</div></details>`;
  return html`${n === 1 ? box(r.author, html`${bi('commented', '留言')} ${when(r.timestamp)}`, html`${body}${tools}`, bi('Author', '作者'))
    : html`${event('commit', html`<strong data-user-text>${authorName(r.author)}</strong> ${bi('pushed update', '推送咗更新')} ${n}: <code>${r.oid.slice(0, 7)}</code> ${when(r.timestamp)}`)}
      ${box(r.author, html`${bi('described update', '講解更新')} ${n}`, html`${body}${tools}`)}`}
    ${n === 1 ? event('commit', html`<strong data-user-text>${authorName(r.author)}</strong> ${bi('pushed update', '推送咗更新')} 1: <code>${r.oid.slice(0, 7)}</code> ${when(r.timestamp)}`) : nothing}
    ${r.discussions.length ? html`<div class="hub-thread">${thread(r.discussions, { key: `rev:${r.id}`, update, canUnreact: true, ...patchCommentActions(base) })}</div>` : nothing}
    ${r.reviews.map((v) => html`${event(v.verdict === 'accept' ? 'check' : v.verdict === 'reject' ? 'close' : 'rate_review', html`<strong data-user-text>${authorName(v.author)}</strong> ${v.verdict === 'accept' ? bi('approved update', '批准咗更新') : v.verdict === 'reject' ? bi('requested changes on update', '要求改動更新') : bi('reviewed update', '審查咗更新')} ${n}, ${when(v.timestamp)}`)}
      ${v.summary ? html`<div class="hub-review-text markdown">${md(v.summary)}</div>` : nothing}
      ${v.comments.map((c) => html`<div class="inline-note">${c.location ? html`<code>${c.location.path}${c.location.line ? `:${c.location.line}` : ''}</code> ` : nothing}<div class="markdown">${md(c.body)}</div></div>`)}`)}`;
}

function conversation(repo: RepoSummary, p: Patch, update: () => void): TemplateResult {
  const latest = latestOf(p);
  const n = p.revisions.length;
  const closed = p.state === 'archived';
  return html`${p.revisions.map((r, i) => updateBlock(repo, p, r, i + 1, update))}
    ${mergeBox(repo, p, latest, n, update)}
    ${composer(`rev:${latest.id}`, bi('Add a comment', '加留言'), (body) => act({ op: 'patch-comment', rid: repo.rid, id: p.id, revision: latest.id, body }, bi('Comment posted', '留言咗')), update)}
    <div class="row hub-end">${p.state === 'merged' ? nothing : actionBtn(closed ? bi('Reopen pull request', '重開拉取請求') : bi('Close pull request', '關閉拉取請求'), () => act({ op: 'patch-archive', rid: repo.rid, id: p.id, undo: closed }, closed ? bi('Reopened', '重開咗') : bi('Closed', '關閉咗')), { kind: 'outlined', icon: closed ? 'replay' : 'cancel' })}</div>`;
}

const LINE_ICON = { ok: 'check_circle', missing: 'cancel', later: 'pending', info: 'rate_review' } as const;

function lineText(l: MergeLine, i: { state: string; copy: CopyState | undefined; approvals: number; changes: number; repo: RepoSummary; merged: boolean }): { title: string; detail: unknown; action?: unknown } {
  const { repo, copy } = i;
  switch (l.id) {
    case 'state': return i.merged ? { title: bi('Merged', '已合併'), detail: bi('This pull request is merged.', '呢個拉取請求合併咗。') }
      : { title: i.state === 'draft' ? bi('This is a draft', '呢個係草稿') : bi('This pull request is closed', '呢個拉取請求關閉咗'), detail: bi('Make it open again before merging.', '合併之前要先開返佢。') };
    case 'host': return { title: bi('Nothing here can run actions', '呢度做唔到動作'), detail: say(WHY_NO_BRIDGE) };
    case 'clone': return copy?.copy ? { title: bi('You have a local clone', '你有本機副本'), detail: html`<span data-user-text>${copy.copy.name}</span>` }
      : { title: bi('There is no local clone on this computer', '呢部電腦冇本機副本'), detail: bi('Merging happens in a local clone.', '合併要喺本機副本做。'), action: btn(bi('Clone', '複製到本機'), () => act({ op: 'git-checkout-rid', rid: repo.rid }, bi('Cloned', '複製咗')), { kind: 'outlined' }) };
    case 'clean': {
      const open = btn(bi('Open local clone', '打開本機副本'), () => (location.hash = `#/git/${encodeURIComponent(copy!.copy!.name)}/changes`), { kind: 'outlined' });
      if (l.state === 'ok') return { title: bi('Your local clone is clean', '本機副本好乾淨'), detail: bi('Nothing is waiting to be committed.', '冇嘢未提交。') };
      if (copy?.error) return { title: bi('The local clone could not be checked', '檢查唔到本機副本'), detail: copy.error, action: open };
      return { title: bi(`Your local clone has ${l.count} uncommitted ${l.count === 1 ? 'change' : 'changes'}`, `本機副本有 ${l.count} 項改動未提交`), detail: html`<code data-user-text>${copy!.files.slice(0, 5).join(', ')}</code>${copy!.files.length > 5 ? ' …' : ''} ${bi('Commit or stash them first.', '先提交或者收埋佢哋。')}`, action: open };
    }
    case 'maintainer': return l.state === 'ok' ? { title: bi('You are a maintainer', '你係維護者'), detail: bi(`Only maintainers can merge into ${repo.defaultBranch}.`, `只有維護者可以合併入 ${repo.defaultBranch}。`) }
      : { title: l.state === 'missing' ? bi('You are not a maintainer', '你唔係維護者') : bi('Could not tell whether you are a maintainer', '睇唔出你係咪維護者'), detail: html`${bi('These people can merge:', '以下嘅人可以合併：')} ${repo.delegates.map((d) => person(d))}` };
    case 'reviews': return { title: bi(`${i.approvals} ${i.approvals === 1 ? 'approval' : 'approvals'}, ${i.changes ? `${i.changes} asking for changes` : 'no changes requested'}`, `${i.approvals} 個批准，${i.changes ? `${i.changes} 個要求改動` : '冇人要求改動'}`), detail: bi('Reviews are advice here and never lock a merge.', '喺度審查只係意見，唔會鎖住合併。') };
    case 'conflicts': return { title: bi('Conflicts are checked when you merge', '合併嗰陣先檢查衝突'), detail: bi('If there is a conflict, everything is put back as it was.', '有衝突就會原封不動放返晒。') };
    default: return { title: bi(`${l.count} maintainers must push this merge`, `要 ${l.count} 位維護者推送呢個合併`), detail: bi('It does not count until enough of them have. After you merge, this page shows who is still needed.', '夠人推送先算數。你合併之後，呢頁會顯示仲差邊個。') };
  }
}

function mergeBox(repo: RepoSummary, p: Patch, r: Revision, n: number, update: () => void): TemplateResult {
  const acts = canAct();
  const merged = p.merges.length > 0 || p.state === 'merged';
  const draw = (copy: CopyState | undefined, me: string) => {
    const v = verdicts(r.reviews);
    const lines = mergeLines({
      state: p.state, merged, canAct: acts, copy: copy === undefined ? undefined : copy.copy?.name ?? null, copyError: copy?.error ?? '', dirty: copy?.files ?? [],
      maintainer: me ? repo.delegates.some((d) => didOf(d.id) === me) : undefined, approvals: v.approvals, changesRequested: v.changesRequested, threshold: repo.threshold,
    });
    const missing = missingCount(lines);
    const loading = acts && !merged && copy === undefined;
    const head = merged ? bi('Merged', '已合併')
      : loading ? bi('Checking your local clone', '檢查緊本機副本')
      : missing ? bi(`${missing} ${missing === 1 ? 'thing is' : 'things are'} missing before you can merge`, `仲差 ${missing} 樣嘢先可以合併`)
      : bi('Ready to merge', '可以合併');
    return html`<section class="hub-merge ${missing || merged ? '' : 'ready'}" id="merge-box" aria-label=${bi('Merging', '合併')}>
      <h3>${head}</h3>
      ${loading ? progress() : html`<ul>${lines.map((l) => {
        const t = lineText(l, { state: p.state, copy, approvals: v.approvals, changes: v.changesRequested, repo, merged });
        return html`<li class=${l.state}>${icon(LINE_ICON[l.state])}<div><strong>${t.title}</strong><span>${t.detail}</span></div>${t.action ?? nothing}</li>`;
      })}</ul>`}
      ${merged ? html`<ul class="hub-merged">${p.merges.map((m) => html`<li><code>${m.commit.slice(0, 7)}</code> ${when(m.timestamp)}</li>`)}</ul>${neededMore(repo, p)}` : html`<div class="hub-merge-foot">
        ${isMerging(p, r) ? progress() : btn(bi('Merge pull request', '合併拉取請求'), () => runMerge(repo, p, r, n, update), { icon: 'merge', important: true, disabled: loading || missing > 0, why: bi('Merge is off until what is missing above is dealt with.', '上面差嘅嘢搞掂先可以合併。') })}
        ${acts ? btn(bi('Check again', '再檢查'), () => refresh(`hub-merge:${repo.rid}:${p.id}`), { kind: 'text', icon: 'refresh' }) : nothing}</div>`}
      ${mergeOutput(p, r)}</section>`;
  };
  if (!acts || merged) return draw(undefined, '');
  return load(`hub-merge:${repo.rid}:${p.id}`, async () => ({ copy: await mergeCopy(repo.rid), me: await selfDid() }), ({ copy, me }) => draw(copy, me), () => draw(undefined, ''));
}

/** After a merge, how many maintainers' own forks have it. Only shown when more than one is needed. */
function neededMore(repo: RepoSummary, p: Patch): TemplateResult | typeof nothing {
  if (repo.threshold < 2 || !p.merges.length) return nothing;
  const commit = p.merges[p.merges.length - 1].commit;
  return load(`remotes:${repo.rid}`, () => api.remotes(repo.rid), (list) => {
    const has = list.filter((x) => x.delegate && x.heads[repo.defaultBranch] === commit).length;
    if (has >= repo.threshold) return html`<p>${bi(`${has} maintainers have pushed it.`, `${has} 位維護者推送咗。`)}</p>`;
    return html`<p>${bi(`${has} of ${repo.threshold} maintainers have pushed it. Ask another maintainer to run these:`, `${repo.threshold} 位入面得 ${has} 位推送咗。叫另一位維護者行呢幾句：`)}</p>
      <pre class="cli-output" tabindex="0">git pull rad ${repo.defaultBranch}
git push rad ${repo.defaultBranch}</pre>`;
  }, () => html``);
}

function side(repo: RepoSummary, p: Patch, update: () => void): TemplateResult {
  const base = { rid: repo.rid, id: p.id };
  const reviews = latestOf(p).reviews.filter((v) => v.verdict);
  return html`<aside class="hub-side">
    ${card(html`<h3>${bi('Reviews', '審查')}</h3>
      ${reviews.length ? reviews.map((v) => html`<p class="hub-review-line">${person(v.author)} <span class="hub-pill ${v.verdict}">${v.verdict === 'accept' ? bi('Approved', '批准') : bi('Changes requested', '要求改動')}</span></p>`) : html`<p class="muted">${bi('No reviews of the latest update yet.', '最新更新未有人審查。')}</p>`}
      <p class="help">${bi('Anyone can review from Files changed. Radicle has no way to ask a person for one.', '任何人都可以喺「改咗嘅檔案」審查。Radicle 冇得指名叫人審。')}</p>
      ${assigneeEditor(repo, p.id, p.assignees, (add, remove) => act({ op: 'patch-assign', ...base, add, remove }, add.length ? bi('Assigned', '指派咗') : bi('Unassigned', '取消指派')), update)}
      ${labelEditor(p.id, p.labels, (add, remove) => act({ op: 'patch-label', ...base, add, remove }, add.length ? bi('Label added', '加咗標籤') : bi('Label removed', '移除咗標籤')), update)}
      <h3>${bi('Updates', '更新')}</h3>
      <ul class="hub-facts">${[...p.revisions].reverse().map((r, i) => html`<li><strong>${bi('Update', '更新')} ${p.revisions.length - i}</strong> ${when(r.timestamp)}</li>`)}</ul>
      <a href=${ridPath(repo.rid, 'patch', p.id, 'changes')}>${bi('Compare updates', '比較更新')}</a>
      <h3>${bi('Pull request ID', '拉取請求 ID')}</h3>${idChip(p.id, 'Pull request id')}
      <details class="cli-hint"><summary>${bi('For the command line', '用指令列嘅話')}</summary><code>rad patch checkout ${shortId(p.id)}</code></details>
      <h3>${bi('More', '更多')}</h3>
      <div class="row">${p.state === 'draft' ? actionBtn(bi('Ready for review', '準備好俾人審'), () => act({ op: 'patch-ready', ...base }, bi('Marked ready', '已標記準備好')), { kind: 'tonal' })
        : p.state === 'open' ? actionBtn(bi('Convert to draft', '改返做草稿'), () => act({ op: 'patch-ready', ...base, undo: true }, bi('Back to draft', '變返草稿')), { kind: 'text', icon: 'edit_note' }) : nothing}
        ${actionBtn(bi('Delete pull request', '刪除拉取請求'), async () => {
          if (!(await superConfirm(say('patch, its revisions and comments, on your node'), p.title, bi('Delete', '刪除')))) return;
          if (await act({ op: 'patch-delete', ...base }, bi('Deleted', '刪咗'))) location.hash = ridPath(repo.rid, 'patches');
        }, { kind: 'text', icon: 'delete' })}</div>`)}
  </aside>`;
}
