// Branches, tags and remotes.
import { zh } from '../../cantonese';
import { extensionBar } from '../extensions';
import { presetBar } from '../../presets';
import { nothing, TemplateResult } from 'lit';
import { btn, icon, select, textField } from '../../c';
import { card } from '../parts';
import { confirm, record, superConfirm, toast } from '../../ui';
import { refresh } from '../../load';
import { Branch, parseBranches, parseRemotes, Remote } from './parse';
import { act, ask, read, send } from './ops';
import { stateBanner, withState } from './conflicts';
import { html, say } from '../../words';

let newBranch = '';
let from = '';
let tagName = '';
let tagNote = '';
let remoteName = '';
let remoteUrl = '';

export function branches(dir: string, update: () => void): TemplateResult {
  return html`${withState(dir, (s) => html`${stateBanner(dir, s, update)}`)}
    <div class="grid">
      ${read(`branches:${dir}`, { op: 'git-branches', dir }, parseBranches, (list) => html`${branchCard(dir, list)}${newCard(dir, list, update)}`)}
      ${read(`tags:${dir}`, { op: 'git-tags', dir }, (o) => o.split('\n').filter(Boolean).map((l) => l.split('\x1f')), (tags) => tagCard(dir, tags, update))}
      ${read(`remotes:${dir}`, { op: 'git-remotes', dir }, parseRemotes, (list) => remoteCard(dir, list, update))}
    </div>`;
}

async function remove(dir: string, name: string) {
  if (!(await confirm(`Delete branch ${name}?`, 'Its commits stay if another branch has them.', 'Delete'))) return;
  const r = await send({ op: 'git-branch-delete', dir, name });
  if (r.ok) { toast(`Branch ${name} deleted`); record('git', 'git-branch-delete'); refresh('git:'); return; }
  if (!/not fully merged/i.test(r.error ?? '')) { toast(`Git said: ${r.error}`, { tone: 'error', timeout: 12000 }); return; }
  if (await superConfirm('commits that only this branch has, in branch', name, 'Delete')) await act({ op: 'git-branch-delete', dir, name, force: true }, `Branch ${name} deleted`);
}

function branchCard(dir: string, list: Branch[]) {
  const row = (b: Branch) => html`<li data-m="branch:${b.name}" class=${b.current ? 'current' : ''}>
    <div class="git-item-title">${icon('account_tree')}<strong>${b.name}</strong>${b.current ? html`<span class="git-ref git-ref-head">current</span>` : nothing}</div>
    <span class="muted">${b.upstream ? (b.gone ? say`tracks ${b.upstream}: gone on the remote` : say`tracks ${b.upstream}: ${b.ahead} ahead, ${b.behind} behind`) : b.remote ? say('remote branch') : say('no upstream')} · ${b.subject}</span>
    <div class="row">
      ${b.current ? nothing : html`
        ${btn('Switch', () => act({ op: 'git-switch', dir, name: b.name, track: b.remote }, `Switched to ${b.name}`), { kind: 'tonal' })}
        ${btn('Merge into current', () => act({ op: 'git-merge', dir, name: b.name }, 'Merged'), { kind: 'text' })}
        ${btn('Rebase current onto', async () => { if (await confirm(`Rebase onto ${b.name}?`, 'The commits of your current branch are written again on top of it. If they were pushed, others will see history change.', 'Rebase')) act({ op: 'git-rebase', dir, onto: b.name }, 'Rebased'); }, { kind: 'text' })}`}
      ${b.remote ? nothing : html`
        ${btn('Rename', async () => { const to = await ask(`Rename ${b.name}`, 'New name', b.name); if (to && to !== b.name) act({ op: 'git-branch-rename', dir, name: b.name, to }, 'Renamed'); }, { kind: 'text' })}
        ${btn('Set upstream', async () => { const up = await ask(`Upstream of ${b.name}`, 'Remote branch, such as rad/main', b.upstream || `rad/${b.name}`); if (up) act({ op: 'git-branch-upstream', dir, name: b.name, upstream: up }, 'Upstream set'); }, { kind: 'text' })}
        ${b.upstream ? btn('Stop tracking', () => act({ op: 'git-branch-upstream', dir, name: b.name, upstream: '' }, 'Upstream removed'), { kind: 'text' }) : nothing}
        ${b.current ? nothing : btn('Delete', () => remove(dir, b.name), { kind: 'text', icon: 'delete' })}`}
    </div></li>`;
  const local = list.filter((b) => !b.remote), remote = list.filter((b) => b.remote);
  return card(html`<h2 class="md-typescale-title-large">Branches</h2>
    ${local.length ? html`<ul class="git-items">${local.map(row)}</ul>` : html`<p>No branches yet. The first commit makes one.</p>`}
    ${remote.length ? html`<details class="tools"><summary>Remote branches (${remote.length})</summary><ul class="git-items">${remote.map(row)}</ul></details>` : nothing}`);
}

function newCard(dir: string, list: Branch[], update: () => void) {
  const current = list.find((b) => b.current)?.name;
  const options: [string, string][] = [['', current ? `The current branch (${current})` : 'The current commit'], ...list.filter((b) => !b.current).map((b) => [b.name, b.name] as [string, string])];
  if (!options.some(([v]) => v === from)) from = '';
  const make = async (noSwitch: boolean) => { if (await act({ op: 'git-branch-create', dir, name: newBranch, from: from || undefined, noSwitch }, 'Branch created')) { newBranch = ''; update(); } };
  return card(html`<h2 class="md-typescale-title-large">New branch</h2>
    ${textField('Name', newBranch, (v) => { newBranch = v.trim(); update(); }, { placeholder: 'feature/my-change' })}
    ${select('Start from', from, options, (v) => { from = v; update(); })}
    <div class="row">${btn('Create and switch', () => make(false), { kind: 'tonal', icon: 'add', disabled: !newBranch, why: 'Type a branch name first.' })}
      ${btn('Create only', () => make(true), { kind: 'text', disabled: !newBranch })}</div>`);
}

function tagCard(dir: string, tags: string[][], update: () => void) {
  return card(html`<h2 class="md-typescale-title-large">Tags</h2>
    ${tags.length ? html`<ul class="git-items">${tags.map(([n, oid, subject, target]) => html`<li>
      <div class="git-item-title">${icon('sell')}<strong>${n}</strong><a href="#/git/${encodeURIComponent(dir)}/history/${target || oid}"><code>${(target || oid).slice(0, 7)}</code></a></div>
      <span class="muted">${subject}</span>
      <div class="row">${btn(say('Push to Radicle'), () => act({ op: 'git-push', dir, remote: 'rad', tag: n }, `Tag ${n} pushed`), { kind: 'text' })}
        ${btn('Delete', async () => { if (await confirm(`Delete tag ${n}?`, 'The tag is removed from this working copy. A pushed copy stays on the remote.', 'Delete')) act({ op: 'git-tag-delete', dir, name: n }, 'Tag deleted'); }, { kind: 'text' })}</div></li>`)}</ul>` : html`<p>No tags.</p>`}
    ${textField('New tag', tagName, (v) => { tagName = v.trim(); update(); }, { placeholder: 'v1.0.0' })}
    ${extensionBar('repo.commits', () => ({ dir }), null, update)}
    ${presetBar('tag', () => ({ note: tagNote }), (v) => { tagNote = v.note; update(); })}
    ${textField('Note (makes an annotated tag)', tagNote, (v) => (tagNote = v), { multiline: true, rows: 4 })}
    <div class="row">${btn('Tag the current commit', async () => { if (await act({ op: 'git-tag-create', dir, name: tagName, message: tagNote || undefined }, 'Tagged')) { tagName = ''; tagNote = ''; update(); } }, { kind: 'tonal', icon: 'sell', disabled: !tagName, why: 'Type a tag name first.' })}</div>`);
}

function remoteCard(dir: string, list: Remote[], update: () => void): TemplateResult {
  return card(html`<h2 class="md-typescale-title-large">Remotes</h2>
    ${list.length ? html`<ul class="git-items">${list.map((r) => html`<li>
      <div class="git-item-title">${icon('hub')}<strong>${r.name}</strong></div>
      <span class="muted">${r.fetch}${r.push && r.push !== r.fetch ? zh(` (pushes to ${r.push})`) : ''}</span>
      <div class="row">
        ${btn('Push current branch and track it', () => act({ op: 'git-push', dir, remote: r.name, branch: 'HEAD', setUpstream: true }, `Pushed to ${r.name}`), { kind: 'text', icon: 'upload' })}
        ${btn('Change address', async () => { const url = await ask(`Address of ${r.name}`, 'Address', r.fetch); if (url) act({ op: 'git-remote-url', dir, name: r.name, url }, 'Address changed'); }, { kind: 'text' })}
        ${btn('Rename', async () => { const to = await ask(`Rename ${r.name}`, 'New name', r.name); if (to && to !== r.name) act({ op: 'git-remote-rename', dir, name: r.name, to }, 'Renamed'); }, { kind: 'text' })}
        ${btn('Remove', async () => { if (await confirm(`Remove remote ${r.name}?`, 'Its address and its remote branches are removed from this working copy.', 'Remove')) act({ op: 'git-remote-remove', dir, name: r.name }, 'Remote removed'); }, { kind: 'text' })}
      </div></li>`)}</ul>` : html`<p>No remotes. Share the repository on the Radicle page to add one.</p>`}
    ${textField('Name', remoteName, (v) => { remoteName = v.trim(); update(); }, { placeholder: 'origin' })}
    ${textField('Address', remoteUrl, (v) => { remoteUrl = v.trim(); update(); }, { placeholder: 'https://…, ssh://… or rad://…', supporting: 'Web, ssh, git and Radicle addresses. Folders on the host are not accepted.' })}
    <div class="row">${btn('Add remote', async () => { if (await act({ op: 'git-remote-add', dir, name: remoteName, url: remoteUrl }, 'Remote added')) { remoteName = ''; remoteUrl = ''; update(); } }, { kind: 'tonal', icon: 'add', disabled: !remoteName || !remoteUrl, why: 'Give a name and an address.' })}</div>`);
}
