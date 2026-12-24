// The GitHub layout of the home page: your repositories on the left; what needs a review and new
// work on the default branches on the right. Everything shown comes from the host. What it cannot
// tell is left out.
import { nothing, TemplateResult } from 'lit';
import { api, authorName, RepoSummary } from '../../api';
import { load } from '../../load';
import { btn, icon, textField } from '../../c';
import { notifications } from '../../notifications';
import { formatTime } from '../../ui';
import { card, pageHeader, when } from '../parts';
import { didOf, ridPath, selfDid } from '../repo/common';
import { html } from '../../words';
import { bi } from './l';

let find = '';
/** How many repositories are asked at once, and at most. */
const AT_ONCE = 3;
const AT_MOST = 12;

export async function fewAtATime<T, R>(items: T[], size: number, ask: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...await Promise.all(items.slice(i, i + size).map(ask)));
  return out;
}

export const repoLine = (r: RepoSummary, extra: TemplateResult | typeof nothing = nothing) => html`<li>
  <div class="grow"><a class="hub-repo-name" href=${ridPath(r.rid, 'source')} data-user-text>${r.name}</a> <span class="hub-pill">${r.visibility === 'private' ? bi('Private', '私人') : bi('Public', '公開')}</span>
    <span class="help" data-user-text>${r.description}</span>
    <span class="help">${bi(`${r.issues.open} open ${r.issues.open === 1 ? 'issue' : 'issues'}, ${r.patches.open} open pull ${r.patches.open === 1 ? 'request' : 'requests'}. ${r.seeding} ${r.seeding === 1 ? 'mirror' : 'mirrors'}.`, `${r.issues.open} 個開放議題，${r.patches.open} 個開放拉取請求，${r.seeding} 個鏡像。`)}</span></div>${extra}</li>`;

function mine(repos: RepoSummary[], update: () => void): TemplateResult {
  const shown = repos.filter((r) => r.name.toLowerCase().includes(find.toLowerCase()));
  return card(html`<h2>${bi('Your repositories', '你嘅倉庫')}</h2>
    ${textField(bi('Find a repository', '搵倉庫'), find, (v) => { find = v; update(); })}
    ${shown.length ? html`<ul class="hub-rows">${shown.slice(0, 10).map((r) => html`<li>${icon('folder')}<a class="grow" href=${ridPath(r.rid, 'source')} data-user-text>${r.name}</a></li>`)}</ul>` : html`<p class="muted">${bi('No repository matches.', '冇符合嘅倉庫。')}</p>`}
    <div class="row">${btn(bi('All repositories', '全部倉庫'), () => (location.hash = '#/repos'), { kind: 'text' })}</div>`);
}

function reviews(repos: RepoSummary[]): TemplateResult {
  const open = repos.filter((r) => r.patches.open).slice(0, AT_MOST);
  return load(`hub-reviews:${open.map((r) => r.rid).join()}`, async () => {
    const me = await selfDid();
    const lists = await fewAtATime(open, AT_ONCE, async (r) => (await api.patches(r.rid, 'open', 0, 10).catch(() => [])).map((p) => ({ r, p })));
    return lists.flat().filter(({ p }) => !me || didOf(p.author.id) !== me);
  }, (list) => card(html`<h2>${bi('Needs your review', '等你審查')}</h2>
    ${list.length ? html`<ul class="hub-rows">${list.slice(0, 8).map(({ r, p }) => html`<li>${icon('merge')}<div class="grow"><a href=${ridPath(r.rid, 'patch', p.id)} data-user-text>${p.title}</a>
      <span class="help"><span data-user-text>${r.name} · ${authorName(p.author)}</span></span></div></li>`)}</ul>` : html`<p class="muted">${bi('No open pull request from someone else.', '冇其他人開放緊嘅拉取請求。')}</p>`}`));
}

function commits(repos: RepoSummary[]): TemplateResult {
  const some = repos.slice(0, AT_MOST);
  return load(`hub-new-commits:${some.map((r) => r.rid + r.head).join()}`, async () => {
    const found = await fewAtATime(some, AT_ONCE, async (r) => ({ r, c: (await api.commits(r.rid, undefined, 0, 1).catch(() => []))[0] }));
    return found.filter((x) => x.c).sort((a, b) => b.c.committer.time - a.c.committer.time);
  }, (list) => card(html`<h2>${bi('New commits on default branches', '預設分支嘅新提交')}</h2>
    ${list.length ? html`<ul class="hub-rows">${list.slice(0, 6).map(({ r, c }) => html`<li>${icon('commit')}<div class="grow"><a href=${ridPath(r.rid, 'commit', c.id)} data-user-text>${c.summary}</a>
      <span class="help"><span data-user-text>${r.name} · ${c.author.name}</span> · ${when(c.committer.time)}</span></div></li>`)}</ul>` : html`<p class="muted">${bi('No commits to show.', '冇提交可以顯示。')}</p>`}`));
}

function activity(): TemplateResult {
  const list = notifications.all().filter((n) => n.source === 'watch').slice(0, 5);
  return card(html`<h2>${bi('Recent activity', '最近動態')}</h2>
    ${list.length ? html`<ul class="hub-rows">${list.map((n) => html`<li>${icon('bolt')}<div class="grow"><a href=${n.href}>${n.title}</a><span class="help">${formatTime(n.at)}</span></div></li>`)}</ul>`
      : html`<p class="muted">${bi('Nothing yet. Watch a repository to hear when it changes.', '暫時冇嘢。留意一個倉庫，佢有變就話你知。')}</p>`}`);
}

/** `server` is everything the other home page shows about the node, so nothing is lost. */
export function dashboard(server: TemplateResult, update: () => void, safe: TemplateResult | typeof nothing = nothing): TemplateResult {
  return html`${pageHeader(bi('Home', '主頁'), undefined, html`${btn(bi('New repository', '開新倉庫'), () => (location.hash = '#/git/new'), { icon: 'add', important: true })}`)}
    ${safe}
    ${load('home:pinned', () => api.repos('pinned').catch(() => api.repos('all')), (repos) => html`<div class="hub-columns reverse">
      <aside class="hub-side">${mine(repos, update)}
        ${card(html`<h2>${bi('Your server', '你部伺服器')}</h2><p>${bi('It keeps your repositories and shares them with other servers.', '佢保存你嘅倉庫，同其他伺服器分享。')}</p>
          <div class="row">${btn(bi('Open your server', '打開伺服器'), () => (location.hash = '#/nodes'), { kind: 'tonal', icon: 'dns' })}</div>`)}</aside>
      <div class="hub-main">${reviews(repos)}${activity()}${commits(repos)}</div></div>`)}
    <details class="hub-server-details"><summary>${bi('Server details and getting started', '伺服器詳情同入門')}</summary>${server}</details>`;
}
