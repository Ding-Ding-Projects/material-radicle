import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCopies, delay, parseAliases, uploadOf } from '../src/copies.mjs';
import { request } from '../src/node-socket.mjs';

const ME = 'z6MknSLrJoTcukLrE435hVNQT4JUhbvWLX4kUzqkEStBU8Vi';
const BOB = 'z6Mkt67GdsW7715MEfRuP4pSZxJRJh6kj6Y48WRqVv4N1tRk';
const RID = 'rad:z42hL2jL4XNk6K8oHQaSWfMgCL7ji';
const V1 = '4c0e1d7aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const V2 = '8f31c2abbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

// The table `rad sync status` prints (crates/radicle-cli/examples/rad-sync.md, Radicle 1.11).
const STATUS = `╭───────────────────────────────────────────────────╮
│ Node ID           Alias   ?   SigRefs   Timestamp │
├───────────────────────────────────────────────────┤
│ (you)             alice   ✓   4c0e1d7   now       │
│ z6Mkt67…v4N1tRk   bob     ✗   8f31c2a   now       │
╰───────────────────────────────────────────────────╯`;

/** A seed the way the control socket writes it (crates/radicle/src/node.rs, `Seed`). */
const seed = (online, sync) => ({
  nid: BOB,
  addrs: [{ addr: 'bob.example:8776', source: 'peer', lastSuccess: null, lastAttempt: null, banned: false }],
  state: online ? { connected: { since: 1_700_000_000 } } : { disconnected: { since: 1_700_000_100, retryAt: 1_700_000_200 } },
  ...(sync ? { sync } : {}),
});
const synced = (oid) => ({ status: 'synced', at: { oid, timestamp: 1_700_000_000 } });
const behind = (local, remote) => ({ status: 'outOfSync', local: { oid: local, timestamp: 1 }, remote: { oid: remote, timestamp: 1 } });

async function world(doc = {}) {
  const w = { clock: 1_000_000, seeds: [], down: false, ran: [], file: join(await mkdtemp(join(tmpdir(), 'copies-')), 'state.json') };
  w.make = () => createCopies({
    file: w.file,
    now: () => w.clock,
    random: () => 0.5,
    subscribe: () => () => {},
    request: async (command) => {
      if (w.down) throw new Error('down');
      return command.command === 'nodeId' ? ME : w.seeds;
    },
    rad: async (args) => {
      if (args[0] === 'ls') return { ok: true, output: `│ demo-garden   ${RID}   public   4c0e1d7   A garden │` };
      if (args[0] === 'inspect') return { ok: true, output: JSON.stringify({ payload: { 'xyz.radicle.project': { name: 'demo-garden' } }, delegates: [`did:key:${ME}`], threshold: 1, ...doc }) };
      if (args[0] === 'sync' && args[1] === 'status') return { ok: true, output: STATUS };
      w.ran.push(args.join(' '));
      return { ok: true, output: '' };
    },
  });
  w.copies = w.make();
  w.node = async () => (await w.copies.snapshot()).repos[0].nodes[0];
  w.tick = async (ms = 0) => { w.clock += ms; await Promise.all(await w.copies.tick()); };
  return w;
}

test('a repository with no other node has no copies, and nothing is tried', async () => {
  const w = await world();
  const p = await w.copies.snapshot();
  assert.deepEqual([p.node, p.repos[0].name, p.repos[0].mine, p.repos[0].nodes], ['running', 'demo-garden', true, []]);
  await w.tick();
  assert.deepEqual(w.ran, []);
});

test('copied only when the node says it is in sync; older and offline are told apart', async () => {
  const w = await world();
  w.seeds = [seed(true)];
  assert.equal((await w.node()).state, 'waiting');
  w.copies.event({ type: 'uploadPack', PackProgress: { rid: RID, remote: BOB, transmitted: 3_200_000 } });
  assert.deepEqual(await w.node().then((n) => [n.state, n.sent]), ['eating', 3_200_000]);
  // An upload that ended is not proof.
  w.copies.event({ type: 'uploadPack', Done: { rid: RID, remote: BOB, status: 'exit status: 0' } });
  assert.equal((await w.node()).state, 'waiting');
  w.seeds = [seed(true, synced(V1))];
  const done = await w.node();
  assert.deepEqual([done.state, done.name, done.version, done.retry], ['done', 'bob', '4c0e1d7', null]);
  w.clock += 1000;
  w.seeds = [seed(false, behind(V2, V1))];
  const off = await w.node();
  assert.deepEqual([off.state, off.online, off.version, off.confirmedAt], ['stalled', false, '4c0e1d7', null]);
  w.seeds = [seed(true, behind(V2, V1))];
  w.clock += 60_000;
  assert.equal((await w.node()).state, 'old');
});

test('the host waits 10s, 30s, 1, 2, 5 and then every 15 minutes, and survives a restart', async () => {
  const w = await world();
  w.seeds = [seed(true, behind(V1, V2))];
  w.clock += 60_000;
  await w.tick();
  const waits = [10, 30, 60, 120, 300, 900, 900];
  for (const [i, s] of waits.entries()) {
    await w.tick(s * 1000 - 1);
    assert.equal(w.ran.length, i, `ran early before try ${i + 1}`);
    await w.tick(1);
    assert.equal(w.ran.length, i + 1, `try ${i + 1}`);
    if (i === 2) w.copies = w.make();
  }
  assert.equal(w.ran[0], `sync ${RID} --announce --seed ${BOB} --timeout 20s`);
  assert.ok(JSON.parse(await readFile(w.file, 'utf8')).retries[`${RID} ${BOB}`].attempt === 7);
});

test('a returning node, a returning node process and a new push start again at once', async () => {
  const w = await world();
  w.seeds = [seed(false, behind(V1, V2))];
  await w.tick();
  await w.tick(10_000);
  await w.tick(30_000);
  assert.equal(w.ran.filter((c) => c.startsWith('sync')).length, 2);
  assert.ok(w.ran[0].startsWith(`node connect ${BOB}@bob.example:8776`));
  w.seeds = [seed(true, behind(V1, V2))];
  w.clock += 60_000;
  await w.tick();
  assert.equal(w.ran.filter((c) => c.startsWith('sync')).length, 3);
  w.down = true;
  assert.equal((await w.copies.snapshot()).node, 'unreachable');
  w.down = false;
  await w.tick(1);
  assert.equal(w.ran.filter((c) => c.startsWith('sync')).length, 4);
  w.seeds = [seed(true, behind(V2, V1))];
  await w.tick(1);
  assert.equal((await w.node()).retry.try, 1);
});

test('stopping, turning retrying off and a refusal keep the host from trying', async () => {
  const w = await world();
  w.seeds = [seed(false)];
  await w.copies.setStopped(RID, BOB, true);
  await w.tick();
  await w.tick(1_000_000);
  assert.deepEqual(w.ran, []);
  await w.copies.setStopped(RID, BOB, false);
  await w.copies.setAuto(false);
  await w.tick();
  await w.tick(1_000_000);
  assert.deepEqual(w.ran, []);
  const p = await world({ visibility: { type: 'private', allow: [] } });
  p.seeds = [seed(true)];
  assert.equal((await p.node()).state, 'refused');
  await p.tick();
  await p.tick(1_000_000);
  assert.deepEqual(p.ran, []);
});

test('helpers', () => {
  assert.equal(delay(0, () => 0), 9000);
  assert.equal(delay(9, () => 1), 990_000);
  assert.deepEqual(parseAliases(STATUS), [{ head: 'z6Mkt67', tail: 'v4N1tRk', alias: 'bob' }]);
  assert.equal(uploadOf({ type: 'peerConnected', nid: BOB }), null);
});

test('the control socket speaks one JSON line each way', { skip: process.platform === 'win32' && 'uses a Unix socket' }, async () => {
  const path = join(await mkdtemp(join(tmpdir(), 'sock-')), 's');
  const server = net.createServer((c) => c.once('data', (d) => c.end(`${JSON.stringify(JSON.parse(d).command === 'nodeId' ? ME : { error: 'no' })}\n`)));
  await new Promise((r) => server.listen(path, r));
  assert.equal(await request({ command: 'nodeId' }, path), ME);
  await assert.rejects(request({ command: 'debug' }, path), /no/);
  server.close();
});

// Ways the host could have led someone to switch off too early.
const unreadable = async (patch) => {
  const w = await world();
  w.seeds = [seed(true, synced(V1))];
  const rad = async (args) => patch[args[0]] ?? (args[0] === 'ls' ? { ok: true, output: `│ demo-garden   ${RID}   public │` } : args[0] === 'inspect' ? { ok: true, output: JSON.stringify({ delegates: [`did:key:${ME}`] }) } : { ok: true, output: STATUS });
  return createCopies({ file: w.file, now: () => w.clock, subscribe: () => () => {}, request: async (c) => (c.command === 'nodeId' ? patch.nid ?? ME : w.seeds), rad }).snapshot();
};

test('a list, identity or node id that cannot be read is never "nothing of yours"', async () => {
  assert.equal((await unreadable({ ls: { ok: false, output: '' } })).node, 'unreachable');
  assert.equal((await unreadable({ ls: { ok: true, output: 'a new kind of table' } })).node, 'unreachable');
  assert.equal((await unreadable({ nid: { nid: ME } })).node, 'unreachable');
  const changed = await unreadable({ inspect: { ok: true, output: '{"maintainers":[]}' } });
  assert.deepEqual([changed.repos.length, changed.repos[0].known], [1, false]);
  assert.deepEqual((await unreadable({ ls: { ok: true, output: '' } })).repos, []);
  assert.deepEqual((await unreadable({ ls: { ok: true, output: 'Nothing to show.' } })).repos, []);
});

test('a repository made seconds ago is in the next reading', async () => {
  const w = await world();
  let output = '';
  const copies = createCopies({ file: w.file, now: () => w.clock, subscribe: () => () => {}, request: async (c) => (c.command === 'nodeId' ? ME : []), rad: async (args) => (args[0] === 'ls' ? { ok: true, output } : { ok: true, output: JSON.stringify({ delegates: [`did:key:${ME}`] }) }) });
  assert.equal((await copies.snapshot()).repos.length, 0);
  output = `│ new-one ${RID} public │`;
  assert.equal((await copies.snapshot()).repos.length, 1);
});

test('unpushed working copies and a job that ends during a reading are both reported', async () => {
  const w = await world();
  let asked = 0;
  const copies = createCopies({
    file: w.file, now: () => w.clock, subscribe: () => () => {},
    jobs: () => (asked++ === 0 ? [{ id: 7, op: 'git-push' }] : []),
    work: async () => [{ name: 'garden', rid: RID }],
    request: async (c) => (c.command === 'nodeId' ? ME : []),
    rad: async (args) => (args[0] === 'ls' ? { ok: true, output: RID } : { ok: true, output: JSON.stringify({ delegates: [`did:key:${ME}`] }) }),
  });
  const p = await copies.snapshot();
  assert.deepEqual([p.jobs.map((j) => j.id), p.repos[0].unpushed], [[7], ['garden']]);
});

test('a private repository is never sent by the host on its own', async () => {
  const w = await world({ visibility: { type: 'private', allow: [`did:key:${BOB}`] } });
  w.seeds = [seed(true, behind(V1, V2))];
  w.clock += 60_000;
  await w.tick();
  await w.tick(1_000_000);
  assert.deepEqual(w.ran, []);
  assert.equal((await w.node()).retry, null);
});

test('a byte count belongs to one upload and never goes back', async () => {
  const w = await world();
  w.seeds = [seed(true)];
  const send = (transmitted) => w.copies.event({ type: 'uploadPack', PackProgress: { rid: RID, remote: BOB, transmitted } });
  send(5000);
  send(100);
  assert.equal((await w.node()).sent, 5000);
  w.copies.event({ type: 'uploadPack', Done: { rid: RID, remote: BOB } });
  w.copies.event({ type: 'uploadPack', Write: { rid: RID, remote: BOB, progress: {} } });
  assert.deepEqual(await w.node().then((n) => [n.state, n.sent]), ['eating', null]);
});
