// Getting back lost work from the reflog, and removing files git does not track.
import { nothing, TemplateResult } from 'lit';
import { btn, toggle } from '../../c';
import { card, when } from '../parts';
import { confirm } from '../../ui';
import { parseReflog } from './parse';
import { act, read } from './ops';
import { branchHere, historyHref, resetTo } from './log';
import { html } from '../../words';

// One record per working copy, so two on screen side by side keep their own ticks.
const copies = new Map<string, { ignored: boolean; chosen: Set<string> }>();

export function recover(dir: string, update: () => void): TemplateResult {
  let c = copies.get(dir);
  if (!c) copies.set(dir, (c = { ignored: false, chosen: new Set() }));
  const mine = c;
  const chosen = mine.chosen;
  const ignored = mine.ignored;
  return html`${read(`reflog:${dir}`, { op: 'git-reflog', dir }, parseReflog, (list) => card(html`<h2 class="md-typescale-title-large">Where you have been</h2>
      <p class="help">Every move of this working copy, newest first. A commit lost by a reset or a rebase is usually here. Make a branch on it to keep it.</p>
      ${list.length ? html`<ul class="git-items">${list.map((e) => html`<li><div class="git-item-title"><a href=${historyHref(dir, e.oid)}><code>${e.oid.slice(0, 7)}</code></a><strong>${e.what}</strong></div>
        <span class="muted">${e.ref} · ${when(e.time)}</span>
        <div class="row">${btn('Branch here', () => branchHere(dir, e.oid), { kind: 'tonal' })}${btn('Restore: reset to here', () => resetTo(dir, e.oid), { kind: 'text' })}</div></li>`)}</ul>` : html`<p>No moves recorded yet.</p>`}`))}
    ${read(`clean:${dir}:${ignored}`, { op: 'git-clean-preview', dir, ignored }, (o) => o.split('\0').filter(Boolean), (list) => {
      for (const f of [...chosen]) if (!list.includes(f)) chosen.delete(f);
      return card(html`<h2 class="md-typescale-title-large">Remove untracked files</h2>
        <p class="help">This is the preview. Nothing is deleted until you choose files and confirm.</p>
        ${toggle('Also list ignored files (build output, local settings)', ignored, (v) => { mine.ignored = v; chosen.clear(); update(); })}
        ${list.length ? html`<ul class="git-list">${list.map((f) => html`<li><label class="git-check git-wide"><input type="checkbox" .checked=${chosen.has(f)} @change=${() => { chosen.has(f) ? chosen.delete(f) : chosen.add(f); update(); }}><code>${f}</code></label></li>`)}</ul>
          <div class="row">${btn('Choose all', () => { list.forEach((f) => chosen.add(f)); update(); }, { kind: 'text' })}
          ${chosen.size ? btn('Choose none', () => { chosen.clear(); update(); }, { kind: 'text' }) : nothing}
          ${btn(`Delete ${chosen.size} chosen`, async () => { const names = [...chosen]; if (await confirm(`Delete ${names.length} item(s)?`, `These are not in Git, so they cannot be brought back: ${names.slice(0, 8).join(', ')}${names.length > 8 ? ' and more' : ''}.`, 'Delete')) act({ op: 'git-clean', dir, files: names, ignored }, 'Deleted'); }, { icon: 'delete', disabled: !chosen.size, why: 'Tick the files to delete first.' })}</div>`
          : html`<p>No untracked files.</p>`}`);
    })}`;
}
