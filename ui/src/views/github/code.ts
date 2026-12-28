// The Code page in the GitHub layout: branch picker, latest commit, files, README and the About side.
import { viewHash } from '../../router';
import { nothing, TemplateResult } from 'lit';
import { api, authorName, cloneCommand, RepoSummary, TreeEntry } from '../../api';
import { cloneHere } from '../repo/clone';
import { load } from '../../load';
import { btn, icon } from '../../c';
import { canAct, runBridge } from '../../bridge';
import { md } from '../../markdown';
import { copy } from '../../ui';
import { isWatching } from '../../watch';
import { headOf, parseTags, switcher } from '../repo/source';
import { parseSuffix } from '../repo/code';
import { filePath, didOf, ridPath } from '../repo/common';
import { avatar, card, idChip, when } from '../parts';
import { html } from '../../words';
import { bi } from './l';
import { findButton, findPanel } from './find-file';

interface Copy { name: string; rid: string }

async function localCopy(rid: string): Promise<string> {
  if (!canAct()) return '';
  const r = await runBridge({ op: 'git-workspaces' });
  try { return (JSON.parse(r.output || '[]') as Copy[]).find((c) => c.rid === rid)?.name ?? ''; } catch { return ''; }
}

/** Tags come from the local clone, so without one there are none to show. */
const tagList = (rid: string, view: (tags: { name: string; sha: string }[]) => TemplateResult) => load(`hub-tags:${rid}:${canAct()}`, async () => {
  const dir = await localCopy(rid);
  if (!dir) return [];
  const r = await runBridge({ op: 'git-tags', dir });
  return r.ok ? parseTags(r.output) : [];
}, view, () => html``);

/** The last commit of each entry, from the local clone. Without a clone there is no column. */
async function lastCommits(rid: string, entries: TreeEntry[]): Promise<Map<string, { summary: string; time: number }>> {
  const out = new Map<string, { summary: string; time: number }>();
  const dir = await localCopy(rid);
  if (!dir) return out;
  for (const e of entries.slice(0, 60)) {
    const r = await runBridge({ op: 'git-log', dir, file: e.path, limit: 1 });
    const f = r.ok ? r.output.split('\n')[0].split('\x1f') : [];
    if (f.length >= 7) out.set(e.path, { summary: f[6], time: Number(f[4]) });
  }
  return out;
}

export function parseLastCommit(line: string): { summary: string; time: number } | undefined {
  const f = line.split('\x1f');
  return f.length >= 7 ? { summary: f[6], time: Number(f[4]) } : undefined;
}

function codeButton(repo: RepoSummary): TemplateResult {
  return html`<details class="hub-code-menu"><summary>${icon('code')} ${bi('Code', '程式碼')} ${icon('arrow_drop_down')}</summary>
    <div class="hub-menu">
      <strong>${bi('Clone', '複製到本機')}</strong>
      ${btn(bi('Make a working copy', '整一個工作副本'), () => void cloneHere(repo.rid, repo.name, () => {}), { important: true, kind: 'filled', icon: 'download' })}
      <code>${cloneCommand(repo.rid)}</code>
      ${btn(bi('Copy command', '複製指令'), () => copy(cloneCommand(repo.rid), 'Clone command'), { kind: 'text', icon: 'content_copy' })}
      <a href=${ridPath(repo.rid, 'git')}>${bi('Open local clone', '打開本機副本')}</a>
    </div></details>`;
}

function about(repo: RepoSummary): TemplateResult {
  return html`<aside class="hub-about">
    ${card(html`<h2>${bi('About', '簡介')}</h2>
      <p data-user-text>${repo.description || bi('No description', '冇簡介')}</p>
      <ul class="hub-facts">
        <li>${icon('public')}<span>${repo.visibility === 'private' ? bi('Private. Only maintainers and chosen people can get it.', '私人。只有維護者同指定嘅人攞到。') : bi('Public. Anyone can clone it.', '公開。任何人都可以複製。')}</span></li>
        <li>${icon('dns')}<a href=${ridPath(repo.rid, 'network')}>${repo.seeding} ${bi('servers mirror it', '部伺服器有鏡像')}</a></li>
        <li>${icon('visibility')}<span>${isWatching(repo.rid) ? bi('You are watching it', '你留意緊佢') : bi('You are not watching it', '你冇留意佢')}</span></li>
        <li>${icon('fork_right')}<a href=${ridPath(repo.rid, 'peers')}>${load(`remotes:${repo.rid}`, () => api.remotes(repo.rid), (l) => html`${l.length} ${bi('forks', '個分叉')}`, () => html``)}</a></li>
      </ul>
      ${idChip(repo.rid, 'Repository id')}
      <p class="help">${bi('There is no web address made of owner and name. Share this repository ID instead.', '冇「擁有人加名」嘅網址，分享倉庫 ID 就得。')}</p>`)}
    ${card(html`<h2>${bi('Maintainers', '維護者')} <span class="count-pill">${repo.delegates.length}</span></h2>
      <p class="hub-people">${repo.delegates.map((d) => html`<a class="person" href="#/user/${encodeURIComponent(didOf(d.id))}">${avatar(d)}<span data-user-text>${authorName(d)}</span></a>`)}</p>
      <p>${repo.threshold} ${bi(repo.threshold === 1 ? 'maintainer needed to merge' : 'maintainers needed to merge', '位維護者合併先算數')}</p>
      <p class="help">${bi('Maintainers own the repository together. The first one is shown in its title.', '維護者一齊擁有倉庫，排第一嗰位喺標題度。')}</p>`)}
    ${tagList(repo.rid, (tags) => (tags.length ? card(html`<h2 id="hub-tags" tabindex="-1">${bi('Tags', '標籤版本')} <span class="count-pill">${tags.length}</span></h2>
      <ul class="hub-facts">${tags.map((tg) => html`<li>${icon('sell')}<a href="${ridPath(repo.rid, 'tree')}?at=${tg.sha}" data-user-text>${tg.name}</a></li>`)}</ul>`) : html``))}
  </aside>`;
}

export function hubCodeView(repo: RepoSummary, update: () => void): TemplateResult {
  const { at } = parseSuffix(viewHash());
  const head = at ?? headOf(repo);
  const list = load(`tree:${repo.rid}:${head}:`, () => api.tree(repo.rid, head, ''), (tree) => html`
    ${card(html`
      ${tree.lastCommit ? html`<div class="hub-latest"><strong data-user-text>${tree.lastCommit.author.name}</strong>
        <a class="grow" href=${ridPath(repo.rid, 'commit', tree.lastCommit.id)} data-user-text>${tree.lastCommit.summary}</a>
        <code>${tree.lastCommit.id.slice(0, 7)}</code>${when(tree.lastCommit.committer.time)}
        <a href=${ridPath(repo.rid, 'commits')}>${icon('history')} ${load(`hub-commits:${repo.rid}:${head}`, () => api.commits(repo.rid, head === repo.defaultBranch ? undefined : head, 0, 100), (c) => html`${c.length >= 100 ? '100+' : c.length} ${bi('commits', '次提交')}`, () => html`${bi('commits', '次提交')}`)}</a></div>` : nothing}
      ${load(`hub-last:${repo.rid}:${head}:${canAct()}`, () => lastCommits(repo.rid, tree.entries), (last) => files(repo, tree.entries, last, at), () => files(repo, tree.entries, new Map(), at))}`, 'hub-files')}`);
  return html`<div class="hub-columns"><div class="hub-main">
      <div class="hub-bar">${switcher(repo, update, true)}
        ${load(`remotes:${repo.rid}`, () => api.remotes(repo.rid), (r) => html`<a href=${ridPath(repo.rid, 'peers')}>${new Set(r.flatMap((x) => Object.keys(x.heads))).size} ${bi('branches', '條分支')}</a>`, () => html``)}
        ${tagList(repo.rid, (tags) => (tags.length ? html`<button type="button" class="hub-link" @click=${() => { const h = document.getElementById('hub-tags'); h?.scrollIntoView({ block: 'center' }); h?.focus(); }}>${tags.length} ${bi(tags.length === 1 ? 'tag' : 'tags', '個標籤版本')}</button>` : html``))}
        <span class="grow"></span>${findButton(repo.rid, update)}${codeButton(repo)}</div>
      ${findPanel(repo, head, update)}
      ${list}
      ${load(`readme:${repo.rid}:${head}`, () => api.readme(repo.rid, head), (r) => (r && !r.binary
        ? card(html`<div class="hub-readme-head">${icon('menu_book')} <strong data-user-text>${r.path}</strong><a href=${filePath(repo.rid, 'blob', r.path)} aria-label=${bi('Open the file', '打開檔案')}>${icon('open_in_new')}</a></div><article class="markdown">${md(r.content)}</article>`, 'readme')
        : html``))}
    </div>${about(repo)}</div>`;
}

function files(repo: RepoSummary, entries: TreeEntry[], last: Map<string, { summary: string; time: number }>, at?: string): TemplateResult {
  if (!entries.length) return html`<p>${bi('This folder is empty.', '呢個資料夾係空嘅。')}</p>`;
  return html`<ul class="hub-rows">${entries.map((e) => {
    const l = last.get(e.path);
    return html`<li><a href=${`${filePath(repo.rid, e.kind === 'tree' ? 'tree' : 'blob', e.path)}${at ? `?at=${at}` : ''}`}>${icon(e.kind === 'tree' ? 'folder' : 'description')}<span data-user-text>${e.name}</span></a>
      ${l ? html`<span class="hub-cell" data-user-text>${l.summary}</span>${when(l.time)}` : nothing}</li>`;
  })}</ul>`;
}
