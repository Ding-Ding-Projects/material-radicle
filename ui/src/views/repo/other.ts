// The peers, Git, network and activity sections.
import { nothing, TemplateResult } from 'lit';
import { api, authorName, Commit, Issue, Patch, RepoSummary } from '../../api';
import { load } from '../../load';
import { btn, disabledWhy, icon, select, textField } from '../../c';
import { canAct, runBridge, WHY_NO_BRIDGE } from '../../bridge';
import { card, empty, person, when } from '../parts';
import { superConfirm } from '../../ui';
import { cliPanel } from '../cli';
import { act, actionBtn, ridPath } from './common';
import { listPatches } from './lists';
import { identityPanel } from '../node/identity-doc';
import { html, say } from '../../words';
import { hub } from '../github/l';

let seedScope = 'followed';
const watching = { ref: 'refs/heads/main', target: '' };

export function peers(repo: RepoSummary): TemplateResult {
  return load(`remotes:${repo.rid}`, () => api.remotes(repo.rid), (list) => list.length ? card(html`<ul class="peer-list">${list.map((r) => html`<li data-m="peer:${r.id}">${person({ id: r.id, alias: r.alias })}${r.delegate ? html`<span class="badge">${say('delegate')}</span>` : ''}
    <span class="heads">${Object.entries(r.heads).map(([b, sha]) => html`<code title=${sha}>${b} ${sha.slice(0, 7)}</code> `)}</span></li>`)}</ul>`) : empty(say('No peers have pushed to this repository yet.'), 'group_off'));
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
    ${actionBtn(say('Fetch only'), () => act({ op: 'sync', rid, mode: 'fetch' }, 'Fetched'), { kind: 'tonal' })}
    ${actionBtn(say('Announce only'), () => act({ op: 'sync', rid, mode: 'announce' }, say('Announced')), { kind: 'tonal' })}
    ${actionBtn('Remove local copy', async () => { if (await superConfirm('the local copy of this repository', repo.name, 'Remove')) await act({ op: 'clean', rid }, 'Removed'); }, { kind: 'text', icon: 'delete' })}</div>`)}
  ${card(html`<h2 class="md-typescale-title-large">Seeding</h2><p class="help">Seed this repository with a scope: followed fetches only delegates and people you follow; all fetches everyone.</p>
    <div class="row">${select('Scope', seedScope, [['followed', 'Followed'], ['all', 'All']], (v) => (seedScope = v))}
    ${actionBtn(say('Seed'), () => act({ op: 'seed', rid, scope: seedScope }, say('Seeding policy saved')), { kind: 'tonal', icon: 'eco' })}
    ${actionBtn(say('Stop seeding'), () => act({ op: 'unseed', rid }, say('Stopped seeding')), { kind: 'text' })}</div>`)}
  ${card(html`<h2 class="md-typescale-title-large">Watch a ref</h2><p class="help">Wait up to 55 seconds for a branch or tag to change, or to reach a commit.</p>
    <form class="row" @submit=${(e: Event) => e.preventDefault()}>${textField('Ref', watching.ref, (v) => (watching.ref = v.trim()), { placeholder: 'refs/heads/main' })}${textField('Target commit (optional)', watching.target, (v) => (watching.target = v.trim()))}
    ${actionBtn('Watch', () => act({ op: 'watch', rid, ref: watching.ref, target: watching.target || undefined, seconds: 55 }, 'The ref changed'), { kind: 'tonal', icon: 'visibility' })}</form>`)}
  ${hub() ? nothing : identityPanel(rid)}
  <div class="grid">
    ${cliPanel('Sync status', say('Which seeds have the same refs as you.'), { op: 'sync-status', rid }, canAct(), `sync:${rid}`)}
    ${cliPanel('Refs', say('Every signed ref of every peer.'), { op: 'inspect', rid, what: 'refs' }, canAct(), `refs:${rid}`)}
    ${cliPanel('Collaborative objects: issues', 'Every issue object stored in the repository (rad cob list).', { op: 'cob-list', rid, type: 'xyz.radicle.issue' }, canAct(), `cobi:${rid}`)}
    ${cliPanel(say('Collaborative objects: patches'), say('Every patch object.'), { op: 'cob-list', rid, type: 'xyz.radicle.patch' }, canAct(), `cobp:${rid}`)}
    ${cliPanel(say('Seeding policy'), say('How your node treats this repository.'), { op: 'inspect', rid, what: 'policy' }, canAct(), `pol:${rid}`)}
  </div>`;
}

export function activity(repo: RepoSummary): TemplateResult {
  return load(`activity:${repo.rid}`, async () => {
    const [issues, patches, commits] = await Promise.all([
      Promise.all(['open', 'closed'].map((s) => api.issues(repo.rid, s).catch(() => [] as Issue[]))).then((x) => x.flat()),
      Promise.all(['open', 'draft', 'merged', 'archived'].map((s) => listPatches(repo.rid, s).catch(() => [] as Patch[]))).then((x) => x.flat()),
      api.commits(repo.rid, repo.head || undefined).catch(() => [] as Commit[]),
    ]);
    // The words are chosen when the list is drawn, so switching them rewrites what is already loaded.
    const ev: { at: number; icon: string; text: () => string; href: string }[] = [];
    for (const i of issues) for (const [n, c] of i.discussion.entries()) ev.push({ at: c.timestamp, icon: n ? 'chat' : 'adjust', text: () => `${authorName(c.author)} ${n ? 'commented on' : 'opened'} issue ${i.title}`, href: ridPath(repo.rid, 'issue', i.id) });
    for (const p of patches) for (const [n, r] of p.revisions.entries()) {
      ev.push({ at: r.timestamp, icon: 'merge', text: () => say`${authorName(r.author)} ${n ? say`pushed revision ${n + 1} of` : 'opened'} patch ${p.title}`, href: ridPath(repo.rid, 'patch', p.id) });
      for (const v of r.reviews) ev.push({ at: v.timestamp, icon: 'rate_review', text: () => v.verdict === 'accept' ? say`${authorName(v.author)} accepted patch ${p.title}` : v.verdict === 'reject' ? say`${authorName(v.author)} rejected patch ${p.title}` : say`${authorName(v.author)} reviewed patch ${p.title}`, href: ridPath(repo.rid, 'patch', p.id) });
    }
    for (const c of commits) ev.push({ at: c.committer.time, icon: 'commit', text: () => `${c.author.name} committed ${c.summary}`, href: ridPath(repo.rid, 'commit', c.id) });
    return ev.sort((a, b) => b.at - a.at).slice(0, 200);
  }, (ev) => ev.length ? card(html`<ol class="activity">${ev.map((e) => html`<li>${icon(e.icon)}<a href=${e.href}>${e.text()}</a>${when(e.at)}</li>`)}</ol>`) : empty('No activity yet.', 'bolt'));
}
