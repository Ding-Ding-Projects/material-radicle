// Git in the app for working copies on the host. Each page lives in ./git/; this file picks one.
import { canOpenFolders, liveFolderCard, openInExplorer } from '../explorer';
import { zh } from '../cantonese';
import { openInEditor, whyNoEditor } from '../editor';
import { nothing, TemplateResult } from 'lit';
import { btn, disabledWhy, icon, textField } from '../c';
import { pageHeader, card, empty } from './parts';
import { confirm } from '../ui';
import { t } from '../i18n';
import { canGit, WHY_NO_GIT } from './git/can';
import { canAct, WHY_NO_BRIDGE } from '../bridge';
import { act, read } from './git/ops';
import { changes } from './git/changes';
import { history } from './git/log';
import { branches } from './git/branches';
import { stashes } from './git/folders';
import { files } from './git/files';
import { recover } from './git/recover';
import { radicle, lfs } from './git/share';
import { newRepoView } from './git/new';
import './git/demo';
import { checkRid, checkFolder } from '../records/validate';
import { queueButton } from '../records/queue-view';
import { pushDialog } from '../records/push';
import { html, say } from '../words';
import { bi, hub } from './github/l';

export { parseStatus, parseLog, lanes, parseBlame } from './git/parse';

type Page = (dir: string, arg: string | undefined, update: () => void) => TemplateResult;
const SECTIONS: [string, string, string, Page][] = [
  ['changes', 'Changes', 'edit_note', (d, _a, u) => changes(d, u)],
  ['history', 'History', 'timeline', history],
  ['branches', 'Branches', 'account_tree', (d, _a, u) => branches(d, u)],
  ['stash', 'Stash and folders', 'inventory_2', (d, _a, u) => stashes(d, u)],
  ['files', 'Blame and compare', 'history_edu', (d, _a, u) => files(d, u)],
  ['recover', 'Recover and clean', 'restore', (d, _a, u) => recover(d, u)],
  ['radicle', 'Radicle', 'hub', (d, _a, u) => radicle(d, u)],
  ['lfs', 'Cheap LFS', 'cloud_upload', (d, _a, u) => lfs(d, u)],
];

/** The wording for what is wrong with a typed value, if anything. */
const problem = (key: string) => (key ? t(key) : undefined);

let checkoutRid = '';
let cloneRid = '';
let cloneSeed = '';

export function gitHome(update: () => void): TemplateResult {
  return html`${pageHeader('Git', say('Working copies on the host. Change files, commit, branch and push to the Radicle network, all from here.'))}
  ${canGit() ? nothing : card(html`${disabledWhy(WHY_NO_GIT)}`)}
  ${canGit() ? read('workspaces', { op: 'git-workspaces' }, (o) => JSON.parse(o || '[]') as { name: string; rid: string; branch: string }[], (list) => list.length
    ? html`<div class="repo-grid">${list.map((w) => card(html`<a class="repo-card-link" href="#/git/${encodeURIComponent(w.name)}/changes"><h2 class="md-typescale-title-large">${icon('folder')} ${w.name}</h2></a><p class="muted">Branch ${w.branch || 'unknown'} · ${w.rid || say('not a Radicle repository yet')}</p>${canOpenFolders() ? html`<div class="row">${btn(bi('Open in File Explorer', '喺檔案總管打開'), () => void openInExplorer(w.name), { kind: 'text', icon: 'folder_open' })}</div>` : nothing}`, 'repo-card'))}</div>`
    : empty('No working copies yet. Check one out above.', 'folder_off')) : nothing}
  <div class="git-start">${card(html`<h2 class="md-typescale-title-large">Check out a repository</h2><form class="row" @submit=${(e: Event) => e.preventDefault()}>
    ${textField('Repository id', checkoutRid, (v) => { checkoutRid = v.trim(); update(); }, { placeholder: 'rad:z…', supporting: problem(checkRid(checkoutRid)) })}
    ${btn('Check out', () => act({ op: 'git-checkout-rid', rid: checkoutRid }, 'Checked out'), { icon: 'download', important: true, disabled: !canGit() || !checkoutRid.startsWith('rad:z'), why: canGit() ? 'Paste a repository id that starts with rad:z.' : WHY_NO_GIT })}</form>`)}
  ${card(html`<h2 class="md-typescale-title-large">Clone a repository</h2><p class="help">Find seeds through your node and clone into the workspace (rad clone).</p><form class="row" @submit=${(e: Event) => e.preventDefault()}>
    ${textField('Repository id', cloneRid, (v) => { cloneRid = v.trim(); update(); }, { placeholder: 'rad:z…', supporting: problem(checkRid(cloneRid)) })}${textField(say('Seed node (optional)'), cloneSeed, (v) => (cloneSeed = v.trim()), { placeholder: 'z6Mk…' })}
    ${btn('Clone', () => act({ op: 'clone', rid: cloneRid, seeds: cloneSeed ? [cloneSeed] : [] }, 'Cloned'), { icon: 'download', disabled: !canAct() || !cloneRid.startsWith('rad:z'), why: canAct() ? 'Paste a repository id that starts with rad:z.' : WHY_NO_BRIDGE })}</form>`)}
  ${card(html`<h2 class="md-typescale-title-large">Start a new repository</h2><p class="help">Makes the folder, a README and a first commit, then shares it with Radicle.</p>
    <div class="row">${btn(t('repos.new'), () => (location.hash = '#/git/new'), { important: true, icon: 'create_new_folder' })}</div>`)}</div>
  ${liveFolderCard(update)}`;
}

export function gitView(params: string[], update: () => void): TemplateResult {
  const [dir, section = 'changes', arg] = params;
  if (!dir) return gitHome(update);
  // A working copy called "new" still opens, because its address names a section.
  if (dir === 'new' && params.length === 1) return newRepoView(update);
  const base = `#/git/${encodeURIComponent(dir)}`;
  const current = SECTIONS.find(([id]) => id === section) ?? SECTIONS[0];
  const off = { disabled: !canGit(), why: WHY_NO_GIT };
  return html`<div class="git-page">${pageHeader(dir, 'Working copy on the host', canGit() ? html`
      ${canOpenFolders() ? btn(bi('Open in File Explorer', '喺檔案總管打開'), () => void openInExplorer(dir), { kind: 'outlined', icon: 'folder_open' }) : nothing}
      ${btn(t('editor.open'), () => void openInEditor(dir), { kind: 'outlined', icon: 'open_in_new', disabled: !!whyNoEditor(), title: whyNoEditor() || undefined })}
      ${queueButton({ dir, title: 'Fetch', op: () => ({ op: 'git-fetch', dir }), run: () => act({ op: 'git-fetch', dir }, 'Fetched', 'Fetch'), kind: 'tonal', icon: 'sync' })}
      ${queueButton({ dir, title: 'Pull', op: () => ({ op: 'git-pull', dir }), run: () => act({ op: 'git-pull', dir }, 'Pulled', 'Pull'), kind: 'tonal', icon: 'download', hint: 'Only moves forward; stops if both sides have new commits' })}
      ${queueButton({ dir, title: 'Pull and rebase', op: () => ({ op: 'git-pull', dir, mode: 'rebase' }), run: () => act({ op: 'git-pull', dir, mode: 'rebase' }, 'Pulled and rebased', 'Pull and rebase'), kind: 'text' })}
      ${queueButton({ dir, title: say('Push to Radicle'), op: () => ({ op: 'git-push', dir, remote: 'rad' }), run: () => pushDialog(dir), icon: 'upload', important: true })}
      ${btn(say('Open a patch'), () => act({ op: 'git-push-patch', dir }, say('Patch opened')), { kind: 'outlined', icon: 'merge' })}
      ${btn(say('Update patch'), async () => { if (await confirm(say('Push a new revision?'), say('On a patch branch, your commits replace what is on the remote branch. It stops if someone else pushed there.'), 'Push')) act({ op: 'git-push-current', dir, force: true }, say('New patch revision pushed')); }, { kind: 'outlined', icon: 'published_with_changes' })}` : undefined)}
    <nav class="sub-tabs" aria-label="Git sections">${SECTIONS.map(([id, label, ic]) => html`<a href="${base}/${id}" class=${current[0] === id ? 'active' : ''} aria-current=${current[0] === id ? 'page' : 'false'}>${icon(ic)}${id === 'radicle' && hub() ? bi('Publish', '發佈') : zh(label)}</a> `)}</nav>
    ${canGit() ? current[3](dir, arg, update) : card(disabledWhy(WHY_NO_GIT))}</div>`;
}
