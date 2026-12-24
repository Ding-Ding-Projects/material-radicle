import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { createEditors, candidates, DEFAULT_ARGS } from '../src/editors.mjs';
import { pathInfo } from '../src/paths.mjs';
import { isInside } from '../../server/src/git-safe.mjs';

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'mr-editor-'));
  const workspace = join(root, 'checkouts');
  mkdirSync(join(workspace, 'demo'), { recursive: true });
  writeFileSync(join(workspace, 'demo', 'a.txt'), 'hello');
  const program = join(root, 'my-editor');
  writeFileSync(program, '');
  const calls = [];
  const spawn = (command, args, options) => {
    calls.push({ command, args, options });
    const child = new EventEmitter();
    child.unref = () => {};
    queueMicrotask(() => child.emit('spawn'));
    return child;
  };
  const editors = createEditors({ file: join(root, 'editors.json'), exportDir: join(root, 'exports'), workspace, isInside, env: {}, spawn });
  return { root, workspace, program, calls, editors };
}

test('looks in the install folders and on PATH without naming a shell script', () => {
  const win = candidates({ LOCALAPPDATA: 'L', PATH: join('X', 'bin') }, 'win32')[0].places;
  assert.ok(win.includes(join('L', 'Programs', 'Microsoft VS Code', 'Code.exe')));
  assert.ok(win.every((p) => p.endsWith('.exe')));
});

test('opens a workspace file with an argument list and refuses anything outside', async () => {
  const { root, workspace, program, calls, editors } = setup();
  try {
    assert.equal((await editors.open({ path: 'demo' })).ok, false); // no editor yet
    assert.equal(editors.add(program).ok, true);
    assert.equal((await editors.open({ path: 'demo/a.txt', line: 3 })).ok, true);
    assert.deepEqual(calls[0].args, [join(workspace, 'demo'), '--goto', `${join(workspace, 'demo', 'a.txt')}:3`]);
    assert.equal(calls[0].options.shell, false);
    await editors.open({ path: 'demo' });
    assert.deepEqual(calls[1].args, [join(workspace, 'demo')]);
    assert.equal((await editors.open({ path: '../my-editor' })).ok, false);
    assert.equal(calls.length, 2);
    assert.equal(editors.list().chosen, `custom:${program}`);
    assert.equal(editors.choose('vscode').ok, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('writes an export only under a safe name and opens it', async () => {
  const { root, program, editors } = setup();
  try {
    editors.add(program, DEFAULT_ARGS);
    assert.equal((await editors.openExport({ name: '../x.md', text: 'no' })).ok, false);
    assert.equal((await editors.openExport({ name: 'list.md', text: '# list' })).ok, true);
    assert.equal(readFileSync(join(root, 'exports', 'list.md'), 'utf8'), '# list');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('tells what a path is and where it sits in the workspace', () => {
  const { root, workspace } = setup();
  try {
    assert.deepEqual(pathInfo('relative', { workspace, isInside }), { exists: false });
    assert.equal(pathInfo(join(workspace, 'demo', 'a.txt'), { workspace, isInside }).workspacePath, 'demo/a.txt');
    assert.equal(pathInfo(join(workspace, 'demo'), { workspace, isInside }).directory, true);
    assert.equal(pathInfo(root, { workspace, isInside }).workspacePath, null);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
