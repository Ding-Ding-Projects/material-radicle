// The repository header and tabs in the GitHub layout.
import { nothing, TemplateResult } from 'lit';
import { api, authorName, RepoSummary } from '../../api';
import { load } from '../../load';
import { btn, icon } from '../../c';
import { canAct, runBridge } from '../../bridge';
import { settings } from '../../settings';
import { superConfirm, toast } from '../../ui';
import { isWatching, toggleWatch } from '../../watch';
import { parseSeedPolicies } from '../../parse/network';
import { act, actionBtn, didOf, ridPath } from '../repo/common';
import { avatar } from '../parts';
import { wordNotes } from '../words-notes';
import { parse } from '../../router';
import { html, say } from '../../words';
import { bi } from './l';

/** Route segment, label, icon, and every section the tab stands for. */
export const HUB_TABS: [string, [string, string], string, string[]][] = [
  ['source', ['Code', '程式碼'], 'code', ['source', 'tree', 'blob', 'commits', 'commit']],
  ['issues', ['Issues', '議題'], 'adjust', ['issues', 'issue', 'new-issue']],
  ['patches', ['Pull requests', '拉取請求'], 'merge', ['patches', 'patch']],
  ['peers', ['Forks', '分叉'], 'fork_right', ['peers']],
  ['activity', ['Activity', '動態'], 'bolt', ['activity']],
  ['network', ['Mirrors', '鏡像'], 'dns', ['network']],
  ['git', ['Local clone', '本機副本'], 'account_tree', ['git']],
  ['settings', ['Settings', '設定'], 'settings', ['settings']],
];

/** Whether this server mirrors the repository. Undefined when the host cannot say. */
export async function mirrored(rid: string): Promise<boolean | undefined> {
  if (!canAct()) return undefined;
  const r = await runBridge({ op: 'seed-list' });
  if (!r.ok) return undefined;
  const list = parseSeedPolicies(r.output);
  // The host shortens ids in this list, so a shortened one is matched by its two ends.
  return list.some((p) => p.policy === 'allow' && (p.id === rid || (p.id.includes('…') && rid.startsWith(p.id.split('…')[0]) && rid.endsWith(p.id.split('…')[1]))));
}

const count = (n: number | undefined) => (n === undefined ? nothing : html`<span class="count-pill">${n}</span>`);

function favourite(repo: RepoSummary, update: () => void): TemplateResult {
  const fav = settings.get().favourites.includes(repo.rid);
  return btn(bi('Favourite', '心水'), () => {
    const list = settings.get().favourites;
    settings.set({ favourites: fav ? list.filter((x) => x !== repo.rid) : [...list, repo.rid] });
    update();
  }, { kind: fav ? 'tonal' : 'outlined', icon: fav ? 'star' : 'star_outline' });
}

function watch(repo: RepoSummary, update: () => void): TemplateResult {
  const on = isWatching(repo.rid);
  return btn(on ? bi('Watching', '留意緊') : bi('Watch', '留意'), () => {
    toggleWatch(repo.rid, repo.name);
    toast(isWatching(repo.rid) ? bi('Watching: you will hear when someone pushes', '開始留意：有人推送就話你知') : bi('Stopped watching', '唔再留意'));
    update();
  }, { kind: on ? 'tonal' : 'outlined', icon: 'visibility' });
}

export function mirrorButton(repo: RepoSummary): TemplateResult {
  return load(`mirrored:${repo.rid}:${canAct()}`, () => mirrored(repo.rid), (on) => html`${actionBtn(
    on ? bi('Mirrored', '已鏡像') : bi('Mirror', '鏡像'),
    async () => {
      if (!on) { await act({ op: 'seed', rid: repo.rid }, bi('Now mirrored on your server', '你部伺服器開始鏡像')); return; }
      if (await superConfirm(say('this repository on this node'), repo.name, bi('Stop mirroring', '停止鏡像'))) await act({ op: 'unseed', rid: repo.rid }, bi('Stopped mirroring', '停咗鏡像'));
    },
    { kind: on ? 'tonal' : 'outlined', icon: 'content_copy' })}<span class="count-pill" title=${bi('Servers that hold a copy', '有副本嘅伺服器')}>${repo.seeding}</span>`, () => html``);
}

/** Only for a private repository: the same host action as with Radicle words. */
export function makePublic(repo: RepoSummary): TemplateResult {
  return actionBtn(bi('Make public', '公開'), async () => {
    if (await superConfirm(say('this repository public on the Radicle network'), repo.name, bi('Make public', '公開'))) await act({ op: 'publish', rid: repo.rid }, bi('Now public', '已經公開'));
  }, { kind: 'outlined', icon: 'public' });
}

function fork(repo: RepoSummary): TemplateResult {
  return html`${actionBtn(bi('Fork', '分叉'), () => act({ op: 'fork', rid: repo.rid }, bi('You have your own fork now', '你而家有自己嘅分叉')), { kind: 'outlined', icon: 'fork_right' })}${load(`remotes:${repo.rid}`, () => api.remotes(repo.rid), (list) => count(list.length) as TemplateResult, () => html``)}`;
}

export function hubHeader(repo: RepoSummary, section: string, update: () => void): TemplateResult {
  const owner = repo.delegates[0];
  const code = HUB_TABS[0][3].includes(section);
  // On a narrow screen the tabs scroll sideways: bring the current one into view.
  setTimeout(() => {
    for (const nav of document.querySelectorAll<HTMLElement>('.hub-tabs, .hub-pr .sub-tabs')) {
      const tab = nav.querySelector<HTMLElement>('a.active');
      if (tab && tab.offsetLeft - nav.offsetLeft + tab.offsetWidth > nav.clientWidth) nav.scrollLeft = tab.offsetLeft - nav.offsetLeft - 16;
    }
  }, 0);
  return html`<header class="hub-head">
      <div class="hub-title">${owner ? avatar(owner) : nothing}
        <h1>${owner ? html`<a href="#/user/${encodeURIComponent(didOf(owner.id))}" data-user-text>${authorName(owner)}</a> / ` : nothing}<span data-user-text>${repo.name}</span></h1>
        <span class="hub-pill">${repo.visibility === 'private' ? bi('Private', '私人') : bi('Public', '公開')}</span></div>
      <div class="hub-actions ${code ? 'on-code' : ''}">
        <span class="hub-action keep-phone">${watch(repo, update)}</span>
        <span class="hub-action">${fork(repo)}</span>
        <span class="hub-action keep-phone">${mirrorButton(repo)}</span>
        <span class="hub-action">${favourite(repo, update)}</span>
        ${repo.visibility === 'private' ? html`<span class="hub-action">${makePublic(repo)}</span>` : nothing}
        <details class="hub-more"><summary aria-label=${bi('More actions', '更多動作')}>${icon('more_horiz')}</summary><div class="hub-menu">${watch(repo, update)}${fork(repo)}${mirrorButton(repo)}${favourite(repo, update)}${repo.visibility === 'private' ? makePublic(repo) : nothing}</div></details>
      </div></header>
    <nav class="sub-tabs hub-tabs" aria-label=${bi('Repository sections', '倉庫分頁')}>${HUB_TABS.map(([id, label, ic, owns]) => html`<a href=${ridPath(repo.rid, id)} class=${owns.includes(section) ? 'active' : ''} aria-current=${owns.includes(section) ? 'page' : nothing}>${icon(ic)}${bi(...label)}${id === 'issues' ? count(repo.issues.open) : id === 'patches' ? count(repo.patches.open) : nothing}</a>`)}</nav>
    ${wordNotes(parse())}`;
}
