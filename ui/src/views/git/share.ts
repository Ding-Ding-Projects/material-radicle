// Sharing a working copy on the Radicle network, and Cheap LFS large files.
import { addFilesCard } from './add-files';
import { zh } from '../../cantonese';
import { pathField } from '../../pathfield';
import { nothing, TemplateResult } from 'lit';
import { btn, textField, toggle } from '../../c';
import { card, empty } from '../parts';
import { confirm } from '../../ui';
import { act, read } from './ops';
import { html, say } from '../../words';

let initName = '';
let initDesc = '';
let initPrivate = false;
let remoteNid = '';
let remoteName = '';
let pinPath = '';

export function radicle(dir: string, update: () => void): TemplateResult {
  return html`<div class="grid">${card(html`<h2 class="md-typescale-title-large">Share on the Radicle network</h2><p class="help">Turns this Git repository into a Radicle repository (rad init). Your node then seeds it.</p>
      ${textField('Name', initName || dir, (v) => { initName = v.trim(); })}${textField('Description', initDesc, (v) => (initDesc = v))}
      ${toggle(say('Private (only people you allow can fetch it)'), initPrivate, (v) => (initPrivate = v))}
      <div class="row">${btn(say('Share with rad init'), () => act({ op: 'git-rad-init', dir, name: initName || dir, description: initDesc, private: initPrivate }, say('Shared on the Radicle network')), { icon: 'hub', important: true })}</div>`)}
    ${read(`radremotes:${dir}`, { op: 'git-rad-remote-list', dir }, (o) => o, (o) => card(html`<h2 class="md-typescale-title-large">Peer remotes</h2><p class="help">Add a person as a remote to fetch their branches.</p>
      <pre class="cli-output">${o || say('No peer remotes.')}</pre>
      ${textField(say('Node id'), remoteNid, (v) => { remoteNid = v.trim(); update(); }, { placeholder: 'z6Mk…' })}${textField('Name', remoteName, (v) => { remoteName = v.trim(); update(); })}
      <div class="row">${btn(say('Add peer'), () => act({ op: 'git-rad-remote-add', dir, nid: remoteNid, name: remoteName || undefined }, say('Peer added')), { kind: 'tonal', disabled: !remoteNid, why: say('Paste a node id first.') })}
      ${btn(say('Remove peer'), async () => { if (await confirm(say`Remove peer remote ${remoteName}?`, 'Its remote branches are removed from this working copy.', 'Remove')) act({ op: 'git-rad-remote-rm', dir, name: remoteName }, say('Peer removed')); }, { kind: 'text', disabled: !remoteName, why: 'Type the remote name first.' })}</div>`))}</div>`;
}

interface Large { file: string; state: string; size: number; sha256: string }
export function lfs(dir: string, update: () => void): TemplateResult {
  return html`${card(html`<h2 class="md-typescale-title-large">Cheap LFS</h2>
      <p>Large files are kept in a store on the host, and the repository keeps a small pointer text file in their place. This is not Git LFS. A restore only replaces the pointer after the SHA-256 matches.</p>
      <div class="row">${pathField({ id: 'lfs-pin-path', label: 'File to pin', value: pinPath, kind: 'file', within: dir, placeholder: 'assets/video.mp4', onChange: (v) => { pinPath = v.trim(); update(); }, update })}${btn('Pin as a large file', () => act({ op: 'lfs-pin', dir, file: pinPath }, 'Pinned. Commit the pointer to share it.'), { icon: 'cloud_upload', disabled: !pinPath, why: 'Pick a file in this working copy first, or add one from this computer below.' })}</div>`)}
    ${card(addFilesCard(dir, update, { title: 'Add large files from this computer', onLarge: (path) => void act({ op: 'lfs-pin', dir, file: path }, `Pinned ${path}. Commit the pointer to share it.`) }))}
    ${read(`lfs:${dir}`, { op: 'lfs-list', dir }, (o) => JSON.parse(o || '[]') as Large[], (list) => card(list.length ? html`
      <div class="row">${btn('Restore all', async () => { for (const f of list.filter((x) => x.state === 'pointer')) if (!(await act({ op: 'lfs-materialize', dir, file: f.file }, `Restored ${f.file}`))) break; }, { kind: 'tonal', icon: 'cloud_download', disabled: !list.some((f) => f.state === 'pointer'), why: 'Every large file is already restored.' })}</div>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>Path</th><th>Size</th><th>State</th><th>SHA-256</th><th>Action</th></tr></thead><tbody>${list.map((f) => html`<tr><td><code>${f.file}</code></td><td>${(f.size / 1048576).toFixed(1)} MB</td><td><span class="badge ${f.state === 'restored' ? 'state-open' : 'state-draft'}">${f.state === 'restored' ? 'Restored' : zh('Pointer only')}</span></td><td><code>${f.sha256.slice(0, 12)}…</code></td>
        <td>${f.state === 'pointer' ? btn('Restore', () => act({ op: 'lfs-materialize', dir, file: f.file }, `Restored ${f.file}`), { kind: 'text' }) : nothing}</td></tr>`)}</tbody></table></div>` : empty('No large files in this working copy.', 'cloud_off')))}`;
}
