import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGithubSync } from '../src/github-sync.mjs';
import { apiOrigin, cloneAllowed, listAll, mapRepo, webOrigin } from '../src/github-api.mjs';
import { loadQueue, saveQueue, emptyQueue, interrupted, writeAtomic } from '../src/sync-journal.mjs';
import { needsSplit, splitRepository, FETCH_LIMIT } from '../src/sync-split.mjs';
import { API, TOKEN, fakeExec, fakeGithub, githubRepos, newWorld, readWorld } from './fixtures/github-sync-fakes.mjs';

const DID = 'did:key:z6MknSLrJoTcukLrE435hVNQT4JUhbvWLX4kUzqkEStBU8Vi';
const temp = () => mkdtemp(join(tmpdir(), 'gh-sync-'));
const out = (r) => { assert.equal(r.ok, true, r.error); return JSON.parse(r.output); };

async function setUp(repos = githubRepos(), more = {}) {
  const dir = await temp();
  const world = join(dir, 'world.json');
  newWorld(world, repos);
  const calls = [];
  const sync = createGithubSync({ dir, exec: fakeExec(world), fetch: fakeGithub(repos, calls), ...more });
  out(await sync.handle({ op: 'gh-sync-account-add', token: TOKEN, api: API }));
  return { dir, world, sync, calls };
}

test('the API address is GitHub, an Enterprise server, or http only on this computer', () => {
  assert.equal(apiOrigin(''), 'https://api.github.com');
  assert.equal(apiOrigin('https://git.example.org/api/v3'), 'https://git.example.org/api/v3');
  assert.equal(apiOrigin('http://git.example.org'), null);
  assert.equal(apiOrigin('https://user:pw@api.github.com'), null);
  assert.equal(apiOrigin('http://127.0.0.1:4000'), 'http://127.0.0.1:4000');
  assert.equal(webOrigin('https://api.github.com'), 'https://github.com');
  assert.equal(cloneAllowed('https://github.com/a/b.git', 'https://api.github.com'), true);
  assert.equal(cloneAllowed('https://evil.example/a/b.git', 'https://api.github.com'), false);
  assert.equal(cloneAllowed('https://x:y@github.com/a/b.git', 'https://api.github.com'), false);
});

test('every page of the list is read, and a next page elsewhere is refused', async () => {
  const repos = githubRepos(5);
  const calls = [];
  const all = await listAll(fakeGithub(repos, calls), API, TOKEN, '/user/repos?per_page=100');
  assert.equal(all.length, 5);
  assert.equal(calls.length, 3);
  const evil = async () => Response.json([], { headers: { link: '<https://evil.example/next>; rel="next"' } });
  await assert.rejects(listAll(evil, API, TOKEN, '/user/repos'), /another address/);
  const m = mapRepo(repos[2], { login: 'demo-user', api: API });
  assert.deepEqual([m.private, m.bytes, m.ownerType, m.topics], [true, 10 * 1024, 'org', ['demo']]);
});

test('a token is checked, sealed on disk and never sent back', async () => {
  const { dir, sync, calls } = await setUp();
  const state = out(await sync.handle({ op: 'gh-sync-state' }));
  assert.deepEqual(state.accounts.map((a) => a.login), ['demo-user']);
  assert.equal(state.repos.length, 3);
  assert.ok(!JSON.stringify(state).includes(TOKEN));
  assert.ok(!(await readFile(join(dir, 'github-sync.json'), 'utf8')).includes(TOKEN));
  assert.ok(calls.every((c) => !c.url.includes(TOKEN)));
  const bad = await sync.handle({ op: 'gh-sync-account-add', token: 'ghp_wrongwrongwrongwrongwrong', api: API });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /did not accept/);
  assert.ok(!bad.error.includes('ghp_wrong'));
});

test('public repositories are pushed and announced; a private one waits for a yes, then stays private', async () => {
  const { world, sync } = await setUp();
  out(await sync.handle({ op: 'gh-sync-settings', allow: [DID] }));
  const ids = out(await sync.handle({ op: 'gh-sync-state' })).repos.map((r) => r.id);
  out(await sync.handle({ op: 'gh-sync-start', ids }));
  await sync.idle();
  let s = out(await sync.handle({ op: 'gh-sync-state' }));
  assert.deepEqual(s.queue.items.map((i) => i.state), ['done', 'done', 'needs-approval']);
  out(await sync.handle({ op: 'gh-sync-approve', id: ids[2], yes: true }));
  await sync.idle();
  s = out(await sync.handle({ op: 'gh-sync-state' }));
  assert.deepEqual(s.queue.items.map((i) => i.state), ['done', 'done', 'done']);
  const w = readWorld(world);
  const rads = Object.values(w.rad);
  assert.deepEqual(rads.map((r) => r.private), [false, false, true]);
  assert.deepEqual(rads.map((r) => r.announced), [true, true, false]);
  assert.deepEqual(rads[2].allow, [DID]);
  assert.ok(rads.every((r) => r.refs['refs/heads/main'] && r.refs['refs/tags/v1']));
  // The token went to git only in a header set through the environment, never as an argument.
  assert.ok(w.headers.some((h) => h.includes('extraheader=AUTHORIZATION: basic')));
  assert.ok(w.argv.every((a) => !a.includes(TOKEN) && !a.includes(Buffer.from(`x-access-token:${TOKEN}`).toString('base64'))));
  assert.ok(w.argv.some((a) => a.startsWith('rad init') && a.includes('--private')));
  assert.equal(Object.keys(s.synced).length, 3);
});

test('a repository over the fetch limit is fetched, then handed to the splitter with its journal entry', async () => {
  const handed = [];
  const { sync, world } = await setUp(githubRepos(), { limit: 1, split: async (repo, wd, ctx) => {
    handed.push(repo.fullName);
    assert.ok(wd, 'the copy is fetched before it is split');
    assert.equal(typeof ctx.save, 'function');
    if (repo.fullName.endsWith('-0')) return splitRepository(repo, null); // the real hook refuses without a copy
    ctx.state.parts = ['p1', 'p2'];
    return { handled: true, rid: 'rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5', parts: 2 };
  } });
  out(await sync.handle({ op: 'gh-sync-settings', askPrivate: false }));
  const ids = out(await sync.handle({ op: 'gh-sync-state' })).repos.map((r) => r.id);
  out(await sync.handle({ op: 'gh-sync-start', ids }));
  await sync.idle();
  const s = out(await sync.handle({ op: 'gh-sync-state' }));
  assert.deepEqual(s.queue.items.map((i) => i.state), ['needs-split', 'done', 'done']);
  assert.match(s.queue.items[0].error, /fetched before it can be split/);
  assert.equal(handed.length, 3);
  assert.equal(readWorld(world).counts.fetch, 3);
  assert.equal(needsSplit(FETCH_LIMIT + 1), true);
  assert.equal(needsSplit(FETCH_LIMIT), false);
});

test('private repositories can be switched off, and starting again ends a pause', async () => {
  const { sync } = await setUp();
  out(await sync.handle({ op: 'gh-sync-settings', syncPrivate: false }));
  const ids = out(await sync.handle({ op: 'gh-sync-state' })).repos.map((r) => r.id);
  out(await sync.handle({ op: 'gh-sync-pause' }));
  out(await sync.handle({ op: 'gh-sync-start', ids }));
  await sync.idle();
  let s = out(await sync.handle({ op: 'gh-sync-state' }));
  assert.deepEqual(s.queue.items.map((i) => i.state), ['done', 'done', 'skipped']);
  assert.equal(s.queue.paused, false);
  assert.equal((await sync.handle({ op: 'gh-sync-settings', allow: ['not-a-did'] })).ok, false);
  assert.equal((await sync.handle({ op: 'gh-sync-nope' })).ok, false);
});

test('the queue file is replaced whole, and a step that was started is found again', async () => {
  const dir = await temp();
  const file = join(dir, 'q.json');
  const q = emptyQueue();
  q.items.push({ id: 'x', fullName: 'a/b', state: 'running', steps: [{ name: 'fetch', state: 'done' }, { name: 'init', state: 'started' }] });
  await saveQueue(file, q);
  const back = await loadQueue(file);
  assert.equal(interrupted(back).step.name, 'init');
  await writeAtomic(file, 'not json');
  const damaged = await loadQueue(file);
  assert.equal(damaged.notice.kind, 'damaged');
  assert.equal(damaged.items.length, 0);
});

test('killed in the middle of a push, the sync picks up where it stopped and does not push again', async () => {
  const { dir, world, sync } = await setUp();
  out(await sync.handle({ op: 'gh-sync-settings', askPrivate: false }));
  const ids = out(await sync.handle({ op: 'gh-sync-state' })).repos.map((r) => r.id);
  const w = readWorld(world); w.slowPush = 60_000; w.slowAt = 2; (await import('node:fs')).writeFileSync(world, JSON.stringify(w));
  const child = spawn(process.execPath, [fileURLToPath(new URL('./fixtures/github-sync-child.mjs', import.meta.url)), dir, world, JSON.stringify(ids)], { stdio: 'inherit' });
  const exited = new Promise((r) => child.on('exit', (code, signal) => r(signal ?? code)));
  // Wait until the second repository's push has sent its refs but not finished.
  const until = Date.now() + 20_000;
  for (;;) {
    const q = await loadQueue(join(dir, 'github-sync-queue.json')).catch(() => null);
    const second = q?.items?.[1];
    if (second?.steps.find((st) => st.name === 'push')?.state === 'started' && readWorld(world).counts.push === 2) break;
    if (Date.now() > until) { child.kill('SIGKILL'); assert.fail('the child never reached the second push'); }
    await new Promise((r) => setTimeout(r, 20));
  }
  child.kill('SIGKILL');
  assert.notEqual(await exited, 0); // SIGKILL here; on Windows the process is ended the same way
  const before = readWorld(world);
  before.slowPush = 0;
  (await import('node:fs')).writeFileSync(world, JSON.stringify(before));

  const again = createGithubSync({ dir, exec: fakeExec(world), fetch: fakeGithub(githubRepos()) });
  await again.start();
  await again.idle();
  const s = out(await again.handle({ op: 'gh-sync-state' }));
  assert.equal(s.queue.notice.kind, 'resumed');
  assert.equal(s.queue.notice.repo, 'demo-org/repo-1');
  assert.equal(s.queue.notice.step, 'push');
  assert.equal(s.queue.notice.done, 1);
  assert.deepEqual(s.queue.items.map((i) => i.state), ['done', 'done', 'done']);
  assert.match(s.queue.items[1].steps.find((st) => st.name === 'push').note, /Checked after the stop: 1 of 2 .* sent the other 1/);
  const after = readWorld(world);
  // Every ref was sent exactly once: the branch that arrived before the kill was not sent again.
  assert.equal(after.pushed.length, 6);
  assert.equal(after.pushed.filter((r) => r === 'refs/heads/main').length, 3);
  assert.equal(after.counts.init, 3);
  out(await again.handle({ op: 'gh-sync-notice-seen' }));
  assert.equal(out(await again.handle({ op: 'gh-sync-state' })).queue.notice, null);
});
