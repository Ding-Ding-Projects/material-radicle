// Opening a working copy that is on another host, in File Explorer or the code editor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createOpenCopy, OLDER, REFUSED } from '../src/open-copy.mjs';
import { LEVEL as NEEDED } from '../src/hosts.mjs';
import { LEVEL as GIVEN } from '../../server/src/auth.mjs';

const host = { url: 'http://host.invalid' };
const withHost = (documents, answer, fetchImpl, old = true) => createOpenCopy({ hosts: { activeHost: () => host, run: async () => answer, outdated: async () => old }, workspace: join(documents, 'none'), documents, shell: { openPath: async () => '' }, fetchImpl });

test('the app asks for the level this version of the host has', () => assert.equal(NEEDED, GIVEN));

test('a host that does not know the action is named as older, in both buttons', async () => {
  for (const error of ['That Git action is not allowed.', 'That action is not allowed.']) {
    const open = withHost(tmpdir(), { ok: false, output: '', error });
    assert.equal((await open('demo')).error, OLDER);
    assert.equal((await open.locate('demo/a.txt')).error, OLDER);
    const current = await withHost(tmpdir(), { ok: false, output: '', error }, undefined, false)('demo');
    assert.deepEqual([current.error, current.older], [REFUSED, undefined]);
  }
  assert.equal((await withHost(tmpdir(), { ok: false, output: '', error: 'The disk is full.' })('demo')).error, 'The disk is full.');
});

test('a file on another host is found in the copy made here, and a bad path asks for nothing', async () => {
  const root = mkdtempSync(join(tmpdir(), 'mr-open-'));
  try {
    const from = join(root, 'from');
    mkdirSync(from);
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', ...args], { cwd: from, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    writeFileSync(join(from, 'a.txt'), 'hello');
    git('add', '.');
    git('commit', '-qm', 'first');
    git('bundle', 'create', join(root, 'x.bundle'), '--all', 'HEAD');
    const open = withHost(join(root, 'docs'), { ok: true, output: JSON.stringify({ url: '/x' }) }, async () => new Response(readFileSync(join(root, 'x.bundle'))));
    const found = await open.locate('demo/a.txt');
    assert.equal(found.ok, true, found.error);
    assert.equal(readFileSync(join(found.root, found.path), 'utf8').trim(), 'hello');
    for (const bad of ['', '../demo', '.git/config']) assert.equal((await open.locate(bad)).ok, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
