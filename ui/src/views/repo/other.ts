// The peers, Git, network and activity sections.
import { html, TemplateResult } from 'lit';
import { api, authorName, Commit, Issue, Patch, RepoSummary } from '../../api';
import { load } from '../../load';
import { btn, disabledWhy, icon } from '../../c';
import { canAct, runBridge, WHY_NO_BRIDGE } from '../../bridge';
import { card, empty, person, when } from '../parts';
import { superConfirm } from '../../ui';
import { cliPanel } from '../cli';
import { act, actionBtn, ridPath } from './common';
import { listPatches } from './lists';

export function peers(repo: RepoSummary): TemplateResult {
  return load(`remotes:${repo.rid}`, () => api.remotes(repo.rid), (list) => list.length ? card(html`<ul class="peer-list">${list.map((r) => html`<li>${person({ id: r.id, alias: r.alias })}${r.delegate ? html`<span class="badge">delegate</span>` : ''}
    <span class="heads">${Object.entries(r.heads).map(([b, sha]) => html`<code title=${sha}>${b} ${sha.slice(0, 7)}</code> `)}</span></li>`)}</ul>`) : empty('No peers have pushed to this repository yet.', 'group_off'));
}

export function gitLink(repo: RepoSummary): TemplateResult {
  if (!canAct()) return card(html`<p>Git operations run on the host.</p>${disabledWhy(WHY_NO_BRIDGE)}`);
  return load(`git:link:${repo.rid}`, async () => JSON.parse((await runBridge({ op: 'git-workspaces' })).output || '[]') as { name: string; rid: string }[], (list) => {
    const w = list.find((x) => x.rid === repo.rid);
    return card(w ? html`<p>This repository is checked out as <strong>${w.name}</strong>.</p>${btn('Open in Git', () => (location.hash = `#/git/${encodeURIComponent(w.name)}/changes`), { icon: 'account_tree', important: true })}`
      : html`<p>No working copy yet.</p>${btn('Check out', () => act({ op: 'git-checkout-rid', rid: repo.rid }, 'Checked out'), { icon: 'download', important: true })}`);
  });
}

export function repoNetwork(repo: RepoSummary): TemplateResult {
  const rid = repo.rid;
  return html`${card(html`<h2 class="md-typescale-title-large">Sync with the network</h2><p class="help">Fetch the newest refs from seeds, or announce yours so others fetch them.</p>
    <div class="row">${actionBtn('Sync', () => act({ op: 'sync', rid }, 'Synced'), { icon: 'sync', important: true })}
    ${actionBtn('Fetch only', () => act({ op: 'sync', rid, mode: 'fetch' }, 'Fetched'), { kind: 'tonal' })}
    ${actionBtn('Announce only', () => act({ op: 'sync', rid, mode: 'announce' }, 'Announced'), { kind: 'tonal' })}
    ${actionBtn('Remove local copy', async () => { if (await superConfirm('the local copy of this repository', repo.name, 'Remove')) await act({ op: 'clean', rid }, 'Removed'); }, { kind: 'text', icon: 'delete' })}</div>`)}
  <div class="grid">
    ${cliPanel('Sync status', 'Which seeds have the same refs as you.', { op: 'sync-status', rid }, canAct(), `sync:${rid}`)}
    ${cliPanel('Delegates', 'Who can sign changes to this repository.', { op: 'inspect', rid, what: 'delegates' }, canAct(), `del:${rid}`)}
    ${cliPanel('Identity document', 'The signed document that defines the repository.', { op: 'inspect', rid, what: 'identity' }, canAct(), `idd:${rid}`)}
    ${cliPanel('Identity changes', 'Proposed and accepted changes to the identity document.', { op: 'id-list', rid }, canAct(), `idl:${rid}`)}
    ${cliPanel('Refs', 'Every signed ref of every peer.', { op: 'inspect', rid, what: 'refs' }, canAct(), `refs:${rid}`)}
    ${cliPanel('Collaborative objects: issues', 'Every issue object stored in the repository (rad cob list).', { op: 'cob-list', rid, type: 'xyz.radicle.issue' }, canAct(), `cobi:${rid}`)}
    ${cliPanel('Collaborative objects: patches', 'Every patch object.', { op: 'cob-list', rid, type: 'xyz.radicle.patch' }, canAct(), `cobp:${rid}`)}
    ${cliPanel('Seeding policy', 'How your node treats this repository.', { op: 'inspect', rid, what: 'policy' }, canAct(), `pol:${rid}`)}
  </div>`;
}

export function activity(repo: RepoSummary): TemplateResult {
  return load(`activity:${repo.rid}`, async () => {
    const [issues, patches, commits] = await Promise.all([
      Promise.all(['open', 'closed'].map((s) => api.issues(repo.rid, s).catch(() => [] as Issue[]))).then((x) => x.flat()),
      Promise.all(['open', 'draft', 'merged', 'archived'].map((s) => listPatches(repo.rid, s).catch(() => [] as Patch[]))).then((x) => x.flat()),
      api.commits(repo.rid, repo.head || undefined).catch(() => [] as Commit[]),
    ]);
    const ev: { at: number; icon: string; text: string; href: string }[] = [];
    for (const i of issues) for (const [n, c] of i.discussion.entries()) ev.push({ at: c.timestamp, icon: n ? 'chat' : 'adjust', text: `${authorName(c.author)} ${n ? 'commented on' : 'opened'} issue ${i.title}`, href: ridPath(repo.rid, 'issue', i.id) });
    for (const p of patches) for (const [n, r] of p.revisions.entries()) {
      ev.push({ at: r.timestamp, icon: 'merge', text: `${authorName(r.author)} ${n ? `pushed revision ${n + 1} of` : 'opened'} patch ${p.title}`, href: ridPath(repo.rid, 'patch', p.id) });
      for (const v of r.reviews) ev.push({ at: v.timestamp, icon: 'rate_review', text: `${authorName(v.author)} ${v.verdict === 'accept' ? 'accepted' : v.verdict === 'reject' ? 'rejected' : 'reviewed'} patch ${p.title}`, href: ridPath(repo.rid, 'patch', p.id) });
    }
    for (const c of commits) ev.push({ at: c.committer.time, icon: 'commit', text: `${c.author.name} committed ${c.summary}`, href: ridPath(repo.rid, 'commit', c.id) });
    return ev.sort((a, b) => b.at - a.at).slice(0, 200);
  }, (ev) => ev.length ? card(html`<ol class="activity">${ev.map((e) => html`<li>${icon(e.icon)}<a href=${e.href}>${e.text}</a>${when(e.at)}</li>`)}</ol>`) : empty('No activity yet.', 'bolt'));
}
