// Full Git in the GUI for working copies on the host: status, staging, commits, branches,
// history graph, push and pull to Radicle, stash, tags, cherry-pick, revert, blame, compare,
// worktrees, submodules and Cheap LFS large files.
import { html, nothing, TemplateResult } from 'lit';
import { load, refresh } from '../load';
import { btn, chip, icon, textField, toggle, disabledWhy, info } from '../c';
import { pageHeader, card, empty } from './parts';
import { runBridge, WHY_NO_BRIDGE, canAct } from '../bridge';
import { toast, sound, record, superConfirm, copy } from '../ui';

interface FileChange { path: string; index: string; work: string; untracked: boolean }
interface Status { branch: string; upstream: string; ahead: number; behind: number; files: FileChange[] }

export function parseStatus(out: string): Status {
  const s: Status = { branch: '', upstream: '', ahead: 0, behind: 0, files: [] };
  for (const line of out.split('\n')) {
    if (line.startsWith('# branch.head ')) s.branch = line.slice(14);
    else if (line.startsWith('# branch.upstream ')) s.upstream = line.slice(18);
    else if (line.startsWith('# branch.ab ')) { const m = /\+(\d+) -(\d+)/.exec(line); if (m) { s.ahead = +m[1]; s.behind = +m[2]; } }
    else if (line.startsWith('1 ') || line.startsWith('2 ')) { const p = line.split(' '); const xy = p[1]; const path = line.startsWith('2 ') ? p.slice(9).join(' ').split('\t')[0] : p.slice(8).join(' '); s.files.push({ path, index: xy[0], work: xy[1], untracked: false }); }
    else if (line.startsWith('? ')) s.files.push({ path: line.slice(2), index: '.', work: '?', untracked: true });
  }
  return s;
}

export interface LogEntry { oid: string; parents: string[]; author: string; email: string; time: number; refs: string; subject: string }
export function parseLog(out: string): LogEntry[] {
  return out.split('\n').filter(Boolean).map((l) => { const [oid, p, author, email, t, refs, subject] = l.split('\x1f'); return { oid, parents: p ? p.split(' ') : [], author, email, time: +t, refs, subject }; });
}

/** Assigns each commit a lane so the history can be drawn as a graph. */
export function lanes(log: LogEntry[]): { lane: number; lanes: number }[] {
  const active: (string | null)[] = [];
  return log.map((c) => {
    let lane = active.indexOf(c.oid);
    if (lane < 0) { lane = active.indexOf(null); if (lane < 0) lane = active.length; }
    active[lane] = c.parents[0] ?? null;
    for (const p of c.parents.slice(1)) if (!active.includes(p)) { const free = active.indexOf(null); if (free >= 0) active[free] = p; else active.push(p); }
    for (let i = 0; i < active.length; i++) if (i !== lane && active[i] === c.oid) active[i] = null;
    return { lane, lanes: active.length };
  });
}

async function op(o: Record<string, unknown>, done: string): Promise<boolean> {
  const r = await runBridge(o as any);
  if (r.ok) { toast(done); sound('success'); record('git', String(o.op)); refresh('git:'); return true; }
  toast(`Git said: ${r.error ?? r.output}`, { tone: 'error', timeout: 12000 }); sound('error');
  return false;
}

const SECTIONS: [string, string, string][] = [['changes', 'Changes', 'edit_note'], ['history', 'History', 'timeline'], ['branches', 'Branches', 'account_tree'], ['more', 'Stash, tags and more', 'inventory_2'], ['lfs', 'Cheap LFS', 'cloud_upload'], ['radicle', 'Radicle', 'hub']];
const selected = new Set<string>();
let message = '';
let amend = false;
let newBranch = '';
let tagName = '';
let checkoutRid = '';
let newRepo = '';
let cloneRid = '';
let cloneSeed = '';
let blameFile = '';
let compareFrom = '';
let compareTo = '';

export function gitHome(update: () => void): TemplateResult {
  return html`${pageHeader('Git', 'Working copies on the host. Change files, commit, branch and push to the Radicle network, all from here.')}
  ${canAct() ? nothing : card(html`${disabledWhy(WHY_NO_BRIDGE)}`)}
  ${card(html`<h2 class="md-typescale-title-large">Check out a repository</h2><form class="row" @submit=${(e: Event) => e.preventDefault()}>
    ${textField('Repository id', checkoutRid, (v) => (checkoutRid = v.trim()), { placeholder: 'rad:z…' })}
    ${btn('Check out', () => op({ op: 'git-checkout-rid', rid: checkoutRid }, 'Checked out'), { icon: 'download', important: true, disabled: !canAct(), why: WHY_NO_BRIDGE })}</form>`)}
  ${card(html`<h2 class="md-typescale-title-large">Clone a repository</h2><p class="help">Find seeds through your node and clone into the workspace (rad clone).</p><form class="row" @submit=${(e: Event) => e.preventDefault()}>
    ${textField('Repository id', cloneRid, (v) => (cloneRid = v.trim()), { placeholder: 'rad:z…' })}${textField('Seed node (optional)', cloneSeed, (v) => (cloneSeed = v.trim()), { placeholder: 'z6Mk…' })}
    ${btn('Clone', () => op({ op: 'clone', rid: cloneRid, seeds: cloneSeed ? [cloneSeed] : [] }, 'Cloned'), { icon: 'download', disabled: !canAct(), why: WHY_NO_BRIDGE })}</form>`)}
  ${card(html`<h2 class="md-typescale-title-large">Start a new repository</h2><form class="row" @submit=${(e: Event) => e.preventDefault()}>
    ${textField('Folder name', newRepo, (v) => (newRepo = v.trim()), { placeholder: 'my-project' })}
    ${btn('Create', () => op({ op: 'git-init', name: newRepo }, 'Repository created'), { icon: 'create_new_folder', disabled: !canAct() || !/^[A-Za-z0-9._-]{1,100}$/.test(newRepo), why: canAct() ? 'Use letters, digits, dots, dashes or underscores.' : WHY_NO_BRIDGE })}</form>`)}
  ${canAct() ? load('git:workspaces', async () => JSON.parse((await runBridge({ op: 'git-workspaces' } as any)).output || '[]') as { name: string; rid: string; branch: string }[], (list) => list.length
    ? html`<div class="repo-grid">${list.map((w) => card(html`<a class="repo-card-link" href="#/git/${encodeURIComponent(w.name)}/changes"><h2 class="md-typescale-title-large">${icon('folder')} ${w.name}</h2></a><p class="muted">Branch ${w.branch || 'unknown'} · ${w.rid || 'not a Radicle repository yet'}</p>`, 'repo-card'))}</div>`
    : empty('No working copies yet. Check one out above.', 'folder_off')) : nothing}`;
}

export function gitView(params: string[], update: () => void): TemplateResult {
  const [dir, section = 'changes'] = params;
  if (!dir) return gitHome(update);
  const base = `#/git/${encodeURIComponent(dir)}`;
  return html`${pageHeader(dir, 'Working copy on the host', html`
      ${btn('Fetch', () => op({ op: 'git-fetch', dir }, 'Fetched'), { kind: 'tonal', icon: 'sync', disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${btn('Pull', () => op({ op: 'git-pull', dir }, 'Pulled'), { kind: 'tonal', icon: 'download', disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${btn('Push to Radicle', () => op({ op: 'git-push', dir, remote: 'rad' }, 'Pushed to the Radicle network'), { icon: 'upload', important: true, disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${btn('Open a patch', () => op({ op: 'git-push-patch', dir }, 'Patch opened'), { kind: 'outlined', icon: 'merge', disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${btn('Update patch', () => op({ op: 'git-push-current', dir, force: true }, 'New patch revision pushed'), { kind: 'outlined', icon: 'published_with_changes', disabled: !canAct(), why: canAct() ? 'On a patch branch, pushes your new commits as a new revision.' : WHY_NO_BRIDGE })}`)}
    <nav class="sub-tabs" aria-label="Git sections">${SECTIONS.map(([id, label, ic]) => html`<a href="${base}/${id}" class=${section === id ? 'active' : ''}>${icon(ic)}${label}</a>`)}</nav>
    ${!canAct() ? card(disabledWhy(WHY_NO_BRIDGE)) : section === 'history' ? history_(dir) : section === 'branches' ? branches(dir, update) : section === 'more' ? more(dir, update) : section === 'lfs' ? lfs(dir) : section === 'radicle' ? radicle(dir) : changes(dir, update)}`;
}

function changes(dir: string, update: () => void) {
  return load(`git:status:${dir}`, async () => parseStatus((await runBridge({ op: 'git-status', dir } as any)).output), (s) => {
    const staged = s.files.filter((f) => f.index !== '.' && !f.untracked);
    return html`<p class="muted">On <strong>${s.branch}</strong>${s.upstream ? html` · tracks ${s.upstream} · ${s.ahead} ahead, ${s.behind} behind` : nothing}</p>
    <div class="grid">
      ${card(html`<div class="list-head row"><h2 class="md-typescale-title-large">Changes (${s.files.length})</h2>
        ${btn('Stage selected', () => op({ op: 'git-stage', dir, files: [...selected] }, 'Staged').then(() => selected.clear()), { kind: 'text', disabled: !selected.size, why: 'Tick at least one file first.' })}
        ${btn('Unstage selected', () => op({ op: 'git-unstage', dir, files: [...selected] }, 'Unstaged').then(() => selected.clear()), { kind: 'text', disabled: !selected.size, why: 'Tick at least one file first.' })}
        ${btn('Discard selected', async () => { if (await superConfirm('changes to the selected files', 'discard', 'Discard')) op({ op: 'git-discard', dir, files: [...selected] }, 'Discarded'); }, { kind: 'text', disabled: !selected.size, why: 'Tick at least one file first.' })}</div>
        ${s.files.length ? html`<ul class="file-list">${s.files.map((f) => html`<li><label><input type="checkbox" .checked=${selected.has(f.path)} @change=${(e: Event) => { (e.target as HTMLInputElement).checked ? selected.add(f.path) : selected.delete(f.path); update(); }}>
          <span class="xy" title="index ${f.index}, working tree ${f.work}">${f.untracked ? '?' : `${f.index}${f.work}`}</span><code>${f.path}</code></label></li>`)}</ul>` : html`<p>Nothing changed.</p>`}`)}
      ${card(html`<h2 class="md-typescale-title-large">Commit</h2><p class="muted">${staged.length} staged file(s) will be committed.</p>
        ${textField('Commit message', message, (v) => (message = v), { multiline: true, rows: 5, supporting: 'First line: a short summary. Then a blank line and the details.' })}
        ${toggle('Amend the last commit', amend, (v) => { amend = v; update(); })}
        <div class="row">${btn(amend ? 'Amend' : `Commit ${staged.length} file(s)`, async () => { if (await op({ op: 'git-commit', dir, message, amend }, 'Committed')) { message = ''; amend = false; } }, { icon: 'check', important: true, disabled: !message.trim() || (!staged.length && !amend), why: !message.trim() ? 'Write a commit message first.' : 'Stage at least one file first.' })}</div>`)}
    </div>`;
  });
}

function history_(dir: string) {
  return load(`git:log:${dir}`, async () => parseLog((await runBridge({ op: 'git-log', dir, limit: 300 } as any)).output), (log) => {
    const l = lanes(log);
    const colours = ['var(--md-sys-color-primary)', 'var(--md-sys-color-tertiary)', 'var(--md-sys-color-error)', 'var(--md-sys-color-secondary)'];
    return card(html`<ol class="graph">${log.map((c, i) => html`<li>
      <svg width=${(l[i].lanes + 1) * 14} height="28" aria-hidden="true">${Array.from({ length: l[i].lanes }, (_, k) => html``)}
        <line x1=${l[i].lane * 14 + 8} y1="0" x2=${l[i].lane * 14 + 8} y2="28" stroke=${colours[l[i].lane % 4]} stroke-width="2"></line>
        <circle cx=${l[i].lane * 14 + 8} cy="14" r="5" fill=${colours[l[i].lane % 4]}></circle></svg>
      ${c.refs ? html`<span class="badge">${c.refs}</span>` : nothing}<span class="subject">${c.subject}</span>
      <span class="muted">${c.author} · ${new Date(c.time * 1000).toLocaleString()}</span>
      <button class="sha" title="Copy ${c.oid}" @click=${() => copy(c.oid, 'Commit id')}>${c.oid.slice(0, 7)}</button>
      ${btn('Cherry-pick', () => op({ op: 'git-cherry-pick', dir, oid: c.oid }, 'Cherry-picked'), { kind: 'text' })}
      ${btn('Revert', () => op({ op: 'git-revert', dir, oid: c.oid }, 'Reverted'), { kind: 'text' })}
    </li>`)}</ol>`, 'graph-card');
  });
}

function branches(dir: string, update: () => void) {
  return load(`git:branches:${dir}`, async () => (await runBridge({ op: 'git-branches', dir } as any)).output.split('\n').filter(Boolean).map((l) => { const [name, oid, upstream, track, head] = l.split('\x1f'); return { name, oid, upstream, track, current: head === '*' }; }), (list) => html`<div class="grid">
    ${card(html`<h2 class="md-typescale-title-large">Branches</h2><ul class="branch-list">${list.map((b) => html`<li class=${b.current ? 'current' : ''}>${icon('account_tree')}<strong>${b.name}</strong><span class="muted">${b.current ? 'current' : ''} ${b.upstream ? `tracks ${b.upstream}` : ''} ${b.track}</span>
      ${b.current ? nothing : html`${btn('Switch', () => op({ op: 'git-switch', dir, name: b.name.replace(/^remotes\//, '') }, `Switched to ${b.name}`), { kind: 'text' })}
      ${btn('Merge into current', () => op({ op: 'git-merge', dir, name: b.name }, 'Merged'), { kind: 'text' })}
      ${btn('Rebase onto', () => op({ op: 'git-rebase', dir, onto: b.name }, 'Rebased'), { kind: 'text' })}
      ${b.name.startsWith('remotes/') || b.name.includes('/') && b.name.startsWith('rad') ? nothing : btn('Delete', async () => { if (await superConfirm('branch', b.name, 'Delete')) op({ op: 'git-branch-delete', dir, name: b.name, force: true }, 'Branch deleted'); }, { kind: 'text' })}`}</li>`)}</ul>`)}
    ${card(html`<h2 class="md-typescale-title-large">New branch</h2>${textField('Name', newBranch, (v) => (newBranch = v.trim()), { placeholder: 'feature/my-change' })}
      <div class="row">${btn('Create and switch', () => op({ op: 'git-branch-create', dir, name: newBranch }, 'Branch created'), { icon: 'add', disabled: !newBranch, why: 'Type a branch name first.' })}</div>
      <h3 class="md-typescale-title-medium">Stuck in the middle of something?</h3><div class="row">${['merge', 'rebase', 'cherry-pick', 'revert'].map((w) => btn(`Abort ${w}`, () => op({ op: 'git-abort', dir, what: w }, `${w} aborted`), { kind: 'outlined' }))}</div>`)}
  </div>`);
}

function more(dir: string, update: () => void) {
  return html`<div class="grid">
    ${load(`git:stash:${dir}`, async () => (await runBridge({ op: 'git-stash-list', dir } as any)).output.split('\n').filter(Boolean).map((l) => l.split('\x1f')), (list) => card(html`<h2 class="md-typescale-title-large">Stash</h2>
      ${list.length ? html`<ul class="link-list">${list.map(([ref, , msg]) => html`<li><strong>${ref}</strong> ${msg} <span class="row">${btn('Apply and drop', () => op({ op: 'git-stash-pop', dir, ref }, 'Stash applied'), { kind: 'text' })}${btn('Drop', async () => { if (await superConfirm('stash entry', ref, 'Drop')) op({ op: 'git-stash-drop', dir, ref }, 'Stash dropped'); }, { kind: 'text' })}</span></li>`)}</ul>` : html`<p>Nothing stashed.</p>`}
      ${btn('Stash my changes', () => op({ op: 'git-stash-push', dir, message: 'Stashed from Material Radicle' }, 'Changes stashed'), { kind: 'tonal', icon: 'inventory_2' })}`))}
    ${load(`git:tags:${dir}`, async () => (await runBridge({ op: 'git-tags', dir } as any)).output.split('\n').filter(Boolean).map((l) => l.split('\x1f')), (list) => card(html`<h2 class="md-typescale-title-large">Tags</h2>
      ${list.length ? html`<ul class="link-list">${list.map(([n, oid, s]) => html`<li><strong>${n}</strong> <code>${oid.slice(0, 7)}</code> ${s} ${btn('Delete', async () => { if (await superConfirm('tag', n, 'Delete')) op({ op: 'git-tag-delete', dir, name: n }, 'Tag deleted'); }, { kind: 'text' })}</li>`)}</ul>` : html`<p>No tags.</p>`}
      <div class="row">${textField('New tag', tagName, (v) => (tagName = v.trim()), { placeholder: 'v1.0.0' })}${btn('Tag the current commit', () => op({ op: 'git-tag-create', dir, name: tagName }, 'Tagged'), { kind: 'tonal', icon: 'sell', disabled: !tagName, why: 'Type a tag name first.' })}</div>`))}
    ${card(html`<h2 class="md-typescale-title-large">Blame</h2>${textField('File path', blameFile, (v) => (blameFile = v.trim()), { placeholder: 'src/main.rs' })}
      ${btn('Show who wrote each line', () => { refresh(`git:blame:${dir}`); update(); }, { kind: 'tonal', icon: 'history_edu', disabled: !blameFile, why: 'Type a file path first.' })}
      ${blameFile ? load(`git:blame:${dir}:${blameFile}`, async () => parseBlame((await runBridge({ op: 'git-blame', dir, file: blameFile } as any)).output), (rows) => html`<pre class="code blame">${rows.map((r) => html`<span class="who" title=${r.oid}>${r.author.padEnd(14).slice(0, 14)} ${r.oid.slice(0, 7)}</span> ${r.line}\n`)}</pre>`) : nothing}`)}
    ${card(html`<h2 class="md-typescale-title-large">Compare two commits</h2><div class="row">${textField('From', compareFrom, (v) => (compareFrom = v.trim()))}${textField('To', compareTo, (v) => (compareTo = v.trim()))}</div>
      ${compareFrom && compareTo ? load(`git:diff:${dir}:${compareFrom}:${compareTo}`, async () => (await runBridge({ op: 'git-diff', dir, from: compareFrom, to: compareTo } as any)).output, (d) => html`<pre class="code">${d}</pre>`) : html`<p class="muted">Copy two commit ids from History.</p>`}`)}
    ${load(`git:worktrees:${dir}`, async () => (await runBridge({ op: 'git-worktrees', dir } as any)).output, (o) => card(html`<h2 class="md-typescale-title-large">Worktrees ${info('Extra working folders that share this repository, each on its own branch.')}</h2><pre class="cli-output">${o || 'Only the main worktree.'}</pre>`))}
    ${load(`git:submodules:${dir}`, async () => (await runBridge({ op: 'git-submodules', dir } as any)).output, (o) => card(html`<h2 class="md-typescale-title-large">Submodules</h2><pre class="cli-output">${o || 'No submodules.'}</pre>${btn('Update all submodules', () => op({ op: 'git-submodule-update', dir }, 'Submodules updated'), { kind: 'tonal' })}`))}
  </div>`;
}

export function parseBlame(out: string): { oid: string; author: string; line: string }[] {
  const rows: { oid: string; author: string; line: string }[] = [];
  let oid = '', author = '';
  for (const l of out.split('\n')) {
    if (/^[0-9a-f]{40} /.test(l)) oid = l.slice(0, 40);
    else if (l.startsWith('author ')) author = l.slice(7);
    else if (l.startsWith('\t')) rows.push({ oid, author, line: l.slice(1) });
  }
  return rows;
}

let pinPath = '';
let initName = '';
let initDesc = '';
let initPrivate = false;
let remoteNid = '';
let remoteName = '';
function radicle(dir: string) {
  return html`<div class="grid">${card(html`<h2 class="md-typescale-title-large">Share on the Radicle network</h2><p class="help">Turns this Git repository into a Radicle repository (rad init). Your node then seeds it.</p>
    ${textField('Name', initName || dir, (v) => (initName = v.trim()))}${textField('Description', initDesc, (v) => (initDesc = v))}
    ${toggle('Private (only people you allow can fetch it)', initPrivate, (v) => (initPrivate = v))}
    <div class="row">${btn('Share with rad init', () => op({ op: 'git-rad-init', dir, name: initName || dir, description: initDesc, private: initPrivate }, 'Shared on the Radicle network'), { icon: 'hub', important: true })}</div>`)}
  ${load(`git:radremotes:${dir}`, async () => (await runBridge({ op: 'git-rad-remote-list', dir } as any)), (r) => card(html`<h2 class="md-typescale-title-large">Peer remotes</h2><p class="help">Add a person as a remote to fetch their branches.</p>
    <pre class="cli-output">${r.ok ? r.output || 'No peer remotes.' : r.error}</pre>
    <div class="row">${textField('Node id', remoteNid, (v) => (remoteNid = v.trim()), { placeholder: 'z6Mk…' })}${textField('Name', remoteName, (v) => (remoteName = v.trim()))}
    ${btn('Add remote', () => op({ op: 'git-rad-remote-add', dir, nid: remoteNid, name: remoteName || undefined }, 'Remote added'), { kind: 'tonal', disabled: !remoteNid, why: 'Paste a node id first.' })}
    ${btn('Remove', () => op({ op: 'git-rad-remote-rm', dir, name: remoteName }, 'Remote removed'), { kind: 'text', disabled: !remoteName, why: 'Type the remote name first.' })}</div>`))}</div>`;
}

function lfs(dir: string) {
  return html`${card(html`<h2 class="md-typescale-title-large">Cheap LFS</h2>
    <p>Large files are kept in a store on the host, and the repository keeps a small pointer text file in their place. This is not Git LFS. A restore only replaces the pointer after the SHA-256 matches.</p>
    <div class="row">${textField('File to pin', pinPath, (v) => (pinPath = v.trim()), { placeholder: 'assets/video.mp4' })}${btn('Pin as a large file', () => op({ op: 'lfs-pin', dir, file: pinPath }, 'Pinned. Commit the pointer to share it.'), { icon: 'cloud_upload', important: true, disabled: !pinPath, why: 'Type the path of a file in this working copy first.' })}</div>`)}
    ${load(`git:lfs:${dir}`, async () => JSON.parse((await runBridge({ op: 'lfs-list', dir } as any)).output || '[]') as { file: string; state: string; size: number; sha256: string }[], (list) => card(list.length ? html`
      <div class="row">${btn('Materialize all', async () => { for (const f of list.filter((x) => x.state === 'pointer')) await op({ op: 'lfs-materialize', dir, file: f.file }, `Restored ${f.file}`); }, { kind: 'tonal', icon: 'cloud_download' })}</div>
      <table class="data-table"><thead><tr><th>Path</th><th>Size</th><th>State</th><th>SHA-256</th><th></th></tr></thead><tbody>${list.map((f) => html`<tr><td><code>${f.file}</code></td><td>${(f.size / 1048576).toFixed(1)} MB</td><td><span class="badge ${f.state === 'restored' ? 'state-open' : 'state-draft'}">${f.state === 'restored' ? 'Restored' : 'Pointer only'}</span></td><td><code>${f.sha256.slice(0, 12)}…</code></td>
        <td>${f.state === 'pointer' ? btn('Restore', () => op({ op: 'lfs-materialize', dir, file: f.file }, `Restored ${f.file}`), { kind: 'text' }) : nothing}</td></tr>`)}</tbody></table>` : empty('No large files in this working copy.', 'cloud_off')))}`;
}
