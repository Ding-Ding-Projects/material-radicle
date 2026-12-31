// The repository pages: header, section tabs and routing to each section.
import { nothing, TemplateResult } from 'lit';
import { repoCopies } from '../../copies';
import { api, cloneCommand, RepoSummary } from '../../api';
import { load } from '../../load';
import { t } from '../../i18n';
import { btn, icon } from '../../c';
import { pageHeader, idChip, person, empty } from '../parts';
import { copy, toast, superConfirm } from '../../ui';
import { isWatching, toggleWatch } from '../../watch';
import { act, actionBtn, ridPath } from './common';
import { fileView, folderView } from './source';
import { pathOf } from './code';
import { commitDetail, commitsView } from './commits';
import { issuesView, patchesView } from './lists';
import { issueDetail, newIssue } from './issue';
import { patchDetail } from './patch';
import { activity, gitLink, peers, repoNetwork } from './other';
import './demo-samples';
import { html, say } from '../../words';
import { cloneHere, cloningNote, isCloning } from './clone';
import { hub } from '../github/l';
import { hubHeader } from '../github/header';
import { hubCodeView } from '../github/code';
import { settingsPage } from './settings-page';
import { copyPanel, copyStrip } from '../copies/view';

const SECTIONS: [string, string, string, string[]][] = [
  ['source', 'repo.source', 'code', ['source', 'tree', 'blob']], ['commits', 'repo.commits', 'commit', ['commits', 'commit']],
  ['issues', 'repo.issues', 'adjust', ['issues', 'issue', 'new-issue']], ['patches', 'repo.patches', 'merge', ['patches', 'patch']],
  ['peers', 'repo.remotes', 'group', ['peers']], ['activity', 'nav.activity', 'bolt', ['activity']], ['network', 'nav.network', 'sync', ['network']], ['git', 'nav.git', 'account_tree', ['git']],
  ['settings', '', 'settings', ['settings']],
];

export function repoView(params: string[], update: () => void): TemplateResult {
  const [rid, section = 'source', ...rest] = params;
  if (!rid) return empty('No repository chosen.');
  // "#/repo/<rid>/tree?at=<commit>" puts the query on the section name.
  const name = section.replace(/\?.*$/, '');
  // Private projects can be known to the local node but absent from the HTTP catalogue.
  const local = name === 'network' ? repoCopies(rid) : undefined;
  if (local?.private) return html`${pageHeader(local.name, rid)}${copyPanel(rid, update)}`;
  return load(`repo:${rid}`, () => api.repo(rid), (repo) => (hub() ? html`${hubHeader(repo, name, update)}${name === 'network' ? nothing : copyStrip(rid)}<div class="repo-body hub-body">${body(repo, name, rest, update)}</div>` : html`
    ${header(repo, update)}
    ${name === 'network' ? nothing : copyStrip(rid)}
    <nav class="sub-tabs" aria-label="Repository sections">${SECTIONS.map(([id, key, ic, owns]) => html`<a href=${ridPath(rid, id)} class=${owns.includes(name) ? 'active' : ''} aria-current=${owns.includes(name) ? 'page' : nothing}>${icon(ic)}${key ? t(key) : say('Identity document')}${id === 'issues' ? html`<span class="count-pill" data-n="issues:${repo.rid}">${repo.issues.open}</span>` : id === 'patches' ? html`<span class="count-pill" data-n="patches:${repo.rid}">${repo.patches.open}</span>` : nothing}</a>`)}</nav>
    <div class="repo-body">${body(repo, name, rest, update)}</div>`));
}

function header(repo: RepoSummary, update: () => void): TemplateResult {
  const rid = repo.rid;
  const watching = isWatching(rid);
  return html`${pageHeader(repo.name, repo.description || 'No description', html`
      ${actionBtn(t('repo.clone'), () => cloneHere(rid, repo.name, update), { kind: 'tonal', icon: isCloning(rid) ? 'hourglass_top' : 'download' })}
      ${btn(say('Copy the command'), () => copy(cloneCommand(rid), 'Clone command'), { icon: 'content_copy', kind: 'text', title: cloneCommand(rid) })}
      ${actionBtn(t('repo.seed'), () => act({ op: 'seed', rid }, say('Seeding started')), { kind: 'tonal', icon: 'eco' })}
      ${btn(watching ? 'Stop watching' : 'Watch', () => { toggleWatch(rid, repo.name); toast(isWatching(rid) ? say('Watching: you will hear when a peer pushes') : 'Stopped watching'); update(); }, { kind: 'text', icon: watching ? 'notifications_off' : 'notifications_active' })}
      ${actionBtn('Fork', () => act({ op: 'fork', rid }, say('Forked into your namespace')), { kind: 'text', icon: 'fork_right' })}
      ${repo.visibility === 'private' ? actionBtn('Make public', async () => { if (await superConfirm(say('this repository public on the Radicle network'), repo.name, 'Make')) await act({ op: 'publish', rid }, 'Now public'); }, { kind: 'text', icon: 'public' }) : nothing}
      ${actionBtn(t('repo.unseed'), async () => { if (await superConfirm(say('this repository on this node'), repo.name, say('Stop seeding'))) await act({ op: 'unseed', rid }, say('Seeding stopped')); }, { kind: 'text', icon: 'block' })}`)}
    <div class="repo-meta">${idChip(rid, 'Repository id')}<span>${say(repo.visibility ?? '')}</span><span>${repo.seeding} ${say('seeding')}</span>
      <span>Delegates: ${repo.delegates.map((d) => person(d))}</span><span>Threshold ${repo.threshold}</span><code class="clone-cmd">${cloneCommand(rid)}</code></div>
    ${cloningNote(rid)}`;
}

function body(repo: RepoSummary, section: string, rest: string[], update: () => void): TemplateResult {
  switch (section) {
    case 'settings': return settingsPage(repo, update);
    case 'tree': return folderView(repo, pathOf(rest.join('/')), update);
    case 'blob': return fileView(repo, rest.join('/'), update);
    case 'commits': return commitsView(repo, update);
    case 'commit': return commitDetail(repo, rest[0], update);
    case 'issues': return issuesView(repo, rest[0] ?? 'open', update);
    case 'issue': return issueDetail(repo, rest[0], update);
    case 'new-issue': return newIssue(repo, update);
    case 'patches': return patchesView(repo, rest[0] ?? 'open', update);
    case 'patch': return patchDetail(repo, rest[0], rest[1] ?? 'talk', update);
    case 'peers': return peers(repo);
    case 'git': return gitLink(repo);
    case 'network': return html`${copyPanel(repo.rid)}${repoNetwork(repo)}`;
    case 'activity': return activity(repo);
    default: return hub() ? hubCodeView(repo, update) : folderView(repo, '', update);
  }
}
