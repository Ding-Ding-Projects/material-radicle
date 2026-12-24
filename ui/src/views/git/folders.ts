// Stashes, worktrees and submodules.
import { nothing, TemplateResult } from 'lit';
import { btn, icon, info, textField, toggle } from '../../c';
import { card } from '../parts';
import { confirm } from '../../ui';
import { parseWorktrees, Worktree } from './parse';
import { act, read } from './ops';
import { patchView, viewToggle } from './diffview';
import { html } from '../../words';

let note = '';
let preview = '';
let treeName = '';
let treeBranch = '';
let treeNew = false;

export function stashes(dir: string, update: () => void): TemplateResult {
  return html`${read(`stash:${dir}`, { op: 'git-stash-list', dir }, (o) => o.split('\n').filter(Boolean).map((l) => l.split('\x1f')), (list) => stashCard(dir, list, update))}
    <div class="grid">
      ${read(`worktrees:${dir}`, { op: 'git-worktrees', dir }, parseWorktrees, (list) => treeCard(dir, list, update))}
      ${read(`submodules:${dir}`, { op: 'git-submodules', dir }, (o) => o.split('\n').filter(Boolean), (list) => moduleCard(dir, list))}
    </div>`;
}

function stashCard(dir: string, list: string[][], update: () => void) {
  if (preview && !list.some(([ref]) => `${dir}\n${ref}` === preview)) preview = '';
  return card(html`<h2 class="md-typescale-title-large">Stashes ${info('A stash puts your uncommitted changes aside, so you can bring them back later.')}</h2>
    ${list.length ? html`<ul class="git-items">${list.map(([ref, time, msg]) => {
      const shown = preview === `${dir}\n${ref}`;
      return html`<li><div class="git-item-title">${icon('inventory_2')}<strong>${ref}</strong></div>
        <span class="muted">${msg} · ${new Date(+time * 1000).toLocaleString()}</span>
        <div class="row">
          ${btn(shown ? 'Hide changes' : 'Preview changes', () => { preview = shown ? '' : `${dir}\n${ref}`; update(); }, { kind: 'tonal', icon: 'visibility' })}
          ${btn('Apply and keep', () => act({ op: 'git-stash-apply', dir, ref }, 'Stash applied'), { kind: 'text' })}
          ${btn('Apply and drop', () => act({ op: 'git-stash-pop', dir, ref }, 'Stash applied and dropped'), { kind: 'text' })}
          ${btn('Drop', async () => { if (await confirm(`Drop ${ref}?`, `The changes saved as "${msg}" are lost.`, 'Drop')) act({ op: 'git-stash-drop', dir, ref }, 'Stash dropped'); }, { kind: 'text', icon: 'delete' })}
        </div>
        ${shown ? html`${viewToggle(update)}${read(`stashshow:${dir}:${ref}:${time}`, { op: 'git-stash-show', dir, ref }, (o) => o, patchView)}` : nothing}</li>`;
    })}</ul>` : html`<p>Nothing stashed.</p>`}
    ${textField('Note for the new stash', note, (v) => (note = v))}
    <div class="row">${btn('Stash my changes', async () => { if (await act({ op: 'git-stash-push', dir, message: note.trim() || 'Stashed from Material Radicle' }, 'Changes stashed')) { note = ''; update(); } }, { kind: 'tonal', icon: 'inventory_2' })}</div>`);
}

function treeCard(dir: string, list: Worktree[], update: () => void) {
  const valid = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/.test(treeName) && !!treeBranch;
  return card(html`<h2 class="md-typescale-title-large">Worktrees ${info('Extra working folders that share this repository, each on its own branch.')}</h2>
    <ul class="git-items">${list.map((w) => html`<li><div class="git-item-title">${icon('folder')}<strong>${w.name}</strong></div>
      <span class="muted">${w.branch || 'no branch'} · ${w.head.slice(0, 7)}</span>
      ${w.name === dir ? html`<span class="muted">This folder.</span>` : html`<div class="row">
        <a href="#/git/${encodeURIComponent(w.name)}/changes">Open</a>
        ${btn('Remove folder', async () => { if (await confirm(`Remove worktree ${w.name}?`, 'The folder is deleted. Git refuses if it has uncommitted changes, so nothing unsaved is lost. The branch stays.', 'Remove')) act({ op: 'git-worktree-remove', dir, name: w.name }, 'Worktree removed'); }, { kind: 'text' })}</div>`}</li>`)}</ul>
    ${textField('New folder name', treeName, (v) => { treeName = v.trim(); update(); })}
    ${textField('Branch', treeBranch, (v) => { treeBranch = v.trim(); update(); })}
    ${toggle('Create the branch', treeNew, (v) => { treeNew = v; update(); })}
    <div class="row">${btn('Add worktree', async () => { if (await act({ op: 'git-worktree-add', dir, name: treeName, branch: treeBranch, create: treeNew }, 'Worktree added')) { treeName = ''; treeBranch = ''; update(); } }, { kind: 'tonal', icon: 'create_new_folder', disabled: !valid, why: 'Give a folder name (letters, digits, dots, dashes, underscores) and a branch.' })}</div>`);
}

import { zh } from '../../cantonese';
function moduleCard(dir: string, list: string[]) {
  const meaning: Record<string, string> = { '-': 'not downloaded', '+': 'at a different commit than recorded', U: 'has conflicts', ' ': 'up to date' };
  return card(html`<h2 class="md-typescale-title-large">Submodules ${info('Other repositories pinned inside this one.')}</h2>
    ${list.length ? html`<ul class="git-items">${list.map((l) => { const [oid, path] = l.slice(1).split(' '); return html`<li><div class="git-item-title">${icon('account_tree')}<strong>${path}</strong></div><span class="muted">${zh(meaning[l[0]] ?? l[0])} · ${oid.slice(0, 7)}</span></li>`; })}</ul>
      <div class="row">${btn('Download and update all', () => act({ op: 'git-submodule-update', dir }, 'Submodules updated'), { kind: 'tonal', icon: 'download' })}
        ${btn('Refresh addresses', () => act({ op: 'git-submodule-sync', dir }, 'Addresses refreshed'), { kind: 'text' })}</div>` : html`<p>No submodules.</p>`}`);
}
