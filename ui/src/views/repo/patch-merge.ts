// Guided merge of a patch revision in the repository's working copy.
import { zh } from '../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { Patch, RepoSummary, Revision } from '../../api';
import { load, refresh } from '../../load';
import { btn, disabledWhy, progress } from '../../c';
import { canAct, runBridge, WHY_NO_BRIDGE, BridgeResult } from '../../bridge';
import { confirm, record, sound, toast } from '../../ui';
import { card, when } from '../parts';
import { act } from './common';
import { html, say } from '../../words';

const results = new Map<string, BridgeResult>();
const busy = new Set<string>();

/** Uncommitted entries in `git status --porcelain=v2` output, as file names. */
export function uncommitted(porcelain: string): string[] {
  return porcelain.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => {
    const f = l.split(' ');
    if (f[0] === '1') return f.slice(8).join(' ');
    if (f[0] === '2') return f.slice(9).join(' ').split('\t')[0];
    if (f[0] === 'u') return f.slice(10).join(' ');
    return f.slice(1).join(' ');
  });
}

function blocked(p: Patch): string {
  if (p.state === 'merged') return say('This patch is already merged.');
  if (p.state === 'draft') return say('This patch is a draft. Mark it ready before merging.');
  if (p.state === 'archived') return say('This patch is archived. Unarchive it before merging.');
  return '';
}

export interface CopyState { copy: { name: string; rid: string; branch?: string } | null; files: string[]; error: string }

/** The working copy of a repository and what is not committed in it. */
export async function mergeCopy(rid: string): Promise<CopyState> {
  const ws = await runBridge({ op: "git-workspaces" });
  let copies: { name: string; rid: string; branch?: string }[] = [];
  try { copies = JSON.parse(ws.output || "[]"); } catch { /* not a list */ }
  const copy = copies.find((c) => c.rid === rid);
  if (!copy) return { copy: null, files: [], error: "" };
  const st = await runBridge({ op: "git-status", dir: copy.name });
  return { copy, files: st.ok ? uncommitted(st.output) : [], error: st.ok ? "" : st.error ?? "status failed" };
}

export const mergeKey = (p: Patch, r: Revision) => `${p.id}:${r.id}`;
export const isMerging = (p: Patch, r: Revision) => busy.has(mergeKey(p, r));

export function mergeOutput(p: Patch, r: Revision): TemplateResult | typeof nothing {
  const result = results.get(mergeKey(p, r));
  return result ? html`<div role="status"><p><strong>${result.ok ? zh("Merged and pushed.") : zh("The merge did not happen.")}</strong> ${result.ok ? "" : result.error}</p>
    ${result.output ? html`<pre class="cli-output" tabindex="0">${result.output}</pre>` : nothing}</div>` : nothing;
}

/** Asks first, then runs the merge on the host. */
export async function runMerge(repo: RepoSummary, p: Patch, r: Revision, number: number, update: () => void): Promise<void> {
  const key = mergeKey(p, r);
  if (!(await confirm(say("Merge this patch?"), say`"${p.title}" revision ${number} will be merged into ${repo.defaultBranch} and pushed to Radicle. A push is visible to everyone who fetches.`, "Merge and push"))) return;
  busy.add(key); results.delete(key); update();
  const out = await runBridge({ op: "patch-merge", rid: repo.rid, id: p.id, revision: r.id, oid: r.oid, branch: repo.defaultBranch });
  busy.delete(key); results.set(key, out);
  if (out.ok) { sound("tada"); toast(say("Patch merged and pushed")); record("action", "patch-merge"); refresh(); }
  else { sound("error"); update(); }
}

export function mergePanel(repo: RepoSummary, p: Patch, r: Revision, number: number, update: () => void): TemplateResult {
  const key = `${p.id}:${r.id}`;
  const output = mergeOutput(p, r);
  if (p.merges.length) {
    return card(html`<h3 class="md-typescale-title-medium">Merged</h3><ul>${p.merges.map((m) => html`<li><code>${m.commit.slice(0, 7)}</code> ${when(m.timestamp)}</li>`)}</ul>${output}`);
  }
  const why = !canAct() ? WHY_NO_BRIDGE : blocked(p);
  const steps = html`<ol class="steps"><li>Check that the working copy has no uncommitted changes.</li><li>Fetch from Radicle and check out <code>${repo.defaultBranch}</code>.</li>
    <li>Merge revision ${number} (<code>${r.oid.slice(0, 7)}</code>).</li><li>Push <code>${repo.defaultBranch}</code> to Radicle. The patch shows as merged once enough delegates have it.</li></ol>
    <p class="help">If the merge conflicts or the push fails, the working copy is put back as it was.</p>`;
  if (why) return card(html`<h3 class="md-typescale-title-medium">Merge</h3>${steps}${disabledWhy(why)}${output}`);
  return card(html`<h3 class="md-typescale-title-medium">Merge revision ${number}</h3>${steps}
    ${load(`merge:${repo.rid}:${p.id}`, () => mergeCopy(repo.rid), ({ copy, files, error }) => {
      if (!copy) return html`<p>There is no working copy of this repository yet.</p>${btn('Check out the repository', () => act({ op: 'git-checkout-rid', rid: repo.rid }, 'Checked out'), { icon: 'download' })}`;
      const stop = error || (files.length ? `The working copy has ${files.length} uncommitted ${files.length === 1 ? 'change' : 'changes'}: ${files.slice(0, 5).join(', ')}${files.length > 5 ? ' and more' : ''}. Commit or stash them on the Git page first.` : '');
      return html`<p>Working copy: <strong>${copy.name}</strong></p>
        <div class="row">${busy.has(key) ? progress() : btn('Merge and push', () => runMerge(repo, p, r, number, update), { icon: 'merge', important: true, disabled: !!stop, why: stop })}
        ${btn('Check again', () => refresh(`merge:${repo.rid}:${p.id}`), { kind: 'text', icon: 'refresh' })}</div>`;
    })}${output}`);
}
