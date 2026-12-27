// "Open in File Explorer" from end to end: a real host server, real Git and a real working copy.
// The other tests pretend to be the host, which once hid that the real one refused the action.
import '../../server/test/no-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHosts } from '../src/hosts.mjs';
import { createOpenCopy } from '../src/open-copy.mjs';

test('a working copy on a real host arrives in Documents, opens, and follows later commits', async () => {
  const root = mkdtempSync(join(tmpdir(), 'mr-real-'));
  process.env.WORKSPACE_DIR = join(root, 'host');
  const { createServer } = await import('../../server/src/server.mjs'); // reads WORKSPACE_DIR when loaded
  const copy = join(root, 'host', 'demo');
  mkdirSync(copy, { recursive: true });
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', '-c', 'core.autocrlf=false', ...args], { cwd: copy, stdio: 'pipe' });
  const commit = (text) => { writeFileSync(join(copy, 'a.txt'), text); git('add', '.'); git('commit', '-qm', text); };
  git('init', '-q', '-b', 'main');
  commit('first');
  const server = createServer({ dataDir: join(root, 'data') });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    const hosts = await createHosts({ file: join(root, 'hosts.json') });
    await hosts.add({ name: 'Test', url: `http://127.0.0.1:${server.address().port}` });
    const [{ id }] = (await hosts.list()).hosts;
    assert.equal((await hosts.signIn(id, { username: 'owner', password: 'correct horse battery', register: true })).ok, true);
    await hosts.select(id);
    const opened = [];
    const open = createOpenCopy({ hosts, workspace: join(root, 'none'), documents: join(root, 'docs'), shell: { openPath: async (p) => { opened.push(p); return ''; } } });

    const first = await open('demo');
    assert.equal(first.ok, true, first.error);
    assert.deepEqual(opened, [join(root, 'docs', 'Material Radicle', 'demo')]);
    assert.equal(readFileSync(join(opened[0], 'a.txt'), 'utf8').trim(), 'first');

    assert.match((await open('missing')).error, /not a working copy/);

    commit('second');
    const again = await open.locate('demo/a.txt');
    assert.equal(again.ok, true, again.error);
    assert.equal(readFileSync(join(again.root, again.path), 'utf8').trim(), 'second');
  } finally {
    server.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  }
});
