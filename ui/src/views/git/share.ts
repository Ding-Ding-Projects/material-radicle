import { encryptedCopy } from './encrypted-copy';
// Sharing a working copy on the Radicle network, and Cheap LFS large files.
import { addFilesCard } from './add-files';
import { zh } from '../../cantonese';
import { pathField } from '../../pathfield';
import { nothing, TemplateResult } from 'lit';
import { btn, textField, toggle } from '../../c';
import { card, empty } from '../parts';
import { confirm } from '../../ui';
import { queue } from '../../records/queue';
import { refresh } from '../../load';
import { refreshCopies } from '../../copies';
import { copyPanel } from '../copies/view';
import { tp } from '../../i18n';
import { act, read, send } from './ops';
import { html, say } from '../../words';

interface ShareState {
  name: string; description: string; private: boolean; busy: boolean;
  rid?: string; message?: string; warning?: string;
}
const drafts = new Map<string, ShareState>();

function shareCard(dir: string, update: () => void, existing: string) {
  const state: ShareState = drafts.get(dir) ?? { name: dir, description: '', private: false, busy: false };
  drafts.set(dir, state);
  if (existing && state.rid && state.rid !== existing) {
    state.message = state.warning = '';
    state.rid = undefined;
  }
  const rid = existing || state.rid;
  const encrypt = () => btn(tp('Public with encrypted files', '公開分享加密檔案'), () => encryptedCopy(dir, dir), { kind: 'tonal', icon: 'lock' });
  const title = say('Share with rad init');
  async function initialize() {
    if (state.busy || queue.busyWith(dir)) return;
    state.busy = true;
    state.warning = state.message = '';
    update();
    try {
      await queue.hold(dir, title, async () => {
        const result = await send({ op: 'git-rad-init', dir, name: state.name || dir, description: state.description, private: state.private });
        if (!result.ok) {
          state.warning = result.error || result.output || tp('Setup failed. Try again.', '設定失敗，請再試。');
          return false;
        }
        const details = JSON.parse(result.output.slice(result.output.indexOf('\n') + 1));
        if (!/^rad:z[1-9A-HJ-NP-Za-km-z]+$/.test(details.rid)) throw new Error();
        state.rid = details.rid;
        state.message = details.made ? tp('Created locally', '已喺本機建立') : tp('Already connected to Radicle', '已經連接 Radicle');
        state.warning = details.warning || details.note || '';
        void refreshCopies();
        refresh('git:', true);
        return true;
      });
    } catch {
      state.warning = tp('Could not verify setup. Refresh to check before trying again.', '未能確認設定。請重新整理再試。');
    } finally {
      state.busy = false;
      update();
    }
  }
  if (state.busy) return card(html`<p role="status" aria-busy="true">${tp('Setting up Radicle…', '設定緊 Radicle…')}</p>`);
  const warning = state.warning ? html`<p role="alert">${state.warning}</p>` : nothing;
  if (rid) return html`${card(html`<h2 role="status" class="md-typescale-title-large">${state.message || tp('Connected to Radicle', '已連接 Radicle')}</h2>
    <code style="overflow-wrap:anywhere">${rid}</code>${warning}
    <p>${tp('Check the copy status below before switching off this computer.', '熄機之前，請先睇下面嘅副本狀態。')}</p>${encrypt()}`)}
    ${copyPanel(rid, update)}`;
  return card(html`<h2 class="md-typescale-title-large">${say('Share on the Radicle network')}</h2>
    <p class="help">${say('Turns this Git repository into a Radicle repository (rad init). Your node then seeds it.')}</p>
    ${textField('Name', state.name, v => { state.name = v.trim(); })}
    ${textField('Description', state.description, v => { state.description = v; })}
    ${toggle(say('Private (only people you allow can fetch it)'), state.private, v => { state.private = v; })}
    ${warning}
    ${encrypt()}
    ${btn(title, initialize, { icon: 'hub', important: true, disabled: !!queue.busyWith(dir), why: queue.busyWith(dir) })}`);
}
let remoteNid = '';
let remoteName = '';
let pinPath = '';

export function radicle(dir: string, update: () => void): TemplateResult {
  return html`<div class="grid"><div>${read('workspaces', { op: 'git-workspaces' }, o => JSON.parse(o || '[]') as { name: string; rid: string }[],
    list => shareCard(dir, update, list.find(w => w.name === dir)?.rid || ''))}</div>
    ${read(`radremotes:${dir}`, { op: 'git-rad-remote-list', dir }, (o) => o, (o) => card(html`<h2 class="md-typescale-title-large">${say('Peer remotes')}</h2><p class="help">${say('Add a person as a remote to fetch their branches.')}</p>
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
