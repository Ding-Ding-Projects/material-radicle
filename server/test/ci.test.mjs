import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkSettings, defaults, toYaml, redact, keepSecrets, describe, checkFilter } from '../src/ci-config.mjs';
import { createCi, shapeRun, logText, jobsFrom } from '../src/ci.mjs';

const RID = 'rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5';
const SHA = 'a'.repeat(40);
const dir = () => mkdtemp(join(tmpdir(), 'ci-'));

test('the default settings pass the checks and run only for delegates', () => {
  const s = defaults('/x');
  assert.equal(checkSettings(s), null);
  assert.match(describe(s.triggers[0].filters[0]), /a delegate pushed it/);
});

test('the YAML uses the broker tags, nested, with quoted values', () => {
  const yaml = toYaml(defaults('/ci'), '/ci');
  assert.match(yaml, /db: "\/ci\/broker.db"/);
  assert.match(yaml, /\n {6}- !And\n {8}- !HasFile "\.radicle\/native\.yaml"\n {8}- !AnyDelegate\n {8}- !Or\n {10}- !DefaultBranch\n/);
  assert.match(yaml, /command: "radicle-native-ci"/);
  assert.match(yaml, /max_run_time: "1h"/);
});

test('bad settings are refused before anything is written', () => {
  const bad = [
    (s) => { s.adapters[0].command = 'rm -rf /'; },
    (s) => { s.adapters[0].name = '1x'; },
    (s) => { s.adapters.push({ ...s.adapters[0] }); },
    (s) => { s.triggers[0].adapter = 'nope'; },
    (s) => { s.max_run_time = '5 years'; },
    (s) => { s.concurrent_adapters = 0; },
    (s) => { s.adapters[0].env = { 'A B': '1' }; },
    (s) => { s.triggers[0].filters = [{ kind: 'Branch', value: '../x' }]; },
    (s) => { s.triggers[0].filters = [{ kind: 'HasFile', value: '/etc/passwd' }]; },
    (s) => { s.triggers[0].filters = [{ kind: 'Shell', value: 'x' }]; },
    (s) => { s.triggers[0].filters = [{ kind: 'And', of: [] }]; },
  ];
  for (const change of bad) { const s = defaults('/x'); change(s); assert.notEqual(checkSettings(s), null, change.toString()); }
  let deep = { kind: 'Allow' };
  for (let i = 0; i < 8; i++) deep = { kind: 'Not', of: [deep] };
  assert.match(checkFilter(deep), /6 deep/);
});

test('secret values never reach the page and come back when left empty', () => {
  const s = defaults('/x');
  s.adapters[0].sensitive_env = { TOKEN: 'hunter2' };
  const seen = redact(s);
  assert.equal(JSON.stringify(seen).includes('hunter2'), false);
  assert.deepEqual(seen.adapters[0].secrets, ['TOKEN']);
  assert.equal(keepSecrets(seen, s).adapters[0].sensitive_env.TOKEN, 'hunter2');
  seen.adapters[0].sensitive_env.TOKEN = 'new';
  assert.equal(keepSecrets(seen, s).adapters[0].sensitive_env.TOKEN, 'new');
});

test('a broker run is shaped for the page', () => {
  const r = shapeRun({ broker_run_id: { id: 'b1' }, adapter_run_id: 'a1', adapter_info_url: 'http://x/a1/log.html', repo_id: RID, repo_name: 'demo', timestamp: '2026-12-24 10:00:00Z', whence: { Patch: { patch: SHA, commit: SHA, revision: SHA, who: 'alice' } }, state: 'finished', result: 'failure', job_id: null });
  assert.equal(r.id, 'b1'); assert.equal(r.adapterRunId, 'a1'); assert.equal(r.kind, 'patch'); assert.equal(r.result, 'failure'); assert.equal(r.who, 'alice');
  assert.equal(shapeRun({ broker_run_id: 'b', whence: { Branch: { name: 'main', commit: SHA } }, state: 'running' }).branch, 'main');
});

test('the run log page becomes text', () => {
  assert.equal(logText('<html><style>x{}</style><h1>Log</h1><pre>+ echo hi\nhi &amp; bye</pre></html>'), 'Log\n+ echo hi\nhi & bye');
});

test('job records are read for one commit', () => {
  const text = JSON.stringify({ count: 1, jobs: [{ job_id: 'j', oid: SHA, runs: [{ node_id: 'z6MkA', runs: [{ run_id: 'u-1', status: { Finished: 'Succeeded' }, log: 'http://x' }] }] }] });
  assert.deepEqual(jobsFrom(text, SHA), [{ commit: SHA, node: 'z6MkA', run: 'u-1', status: 'passed', log: 'http://x' }]);
  assert.deepEqual(jobsFrom(text, 'b'.repeat(40)), []);
});

/** A fake process table: records every command as an argument list. */
function fakes(answers = {}) {
  const calls = [];
  const run = async (cmd, args) => { calls.push([cmd, ...args]); const key = `${cmd} ${args.filter((a) => !/[\\/]/.test(a)).join(' ')}`; return answers[key] ?? (args.includes('--version') ? { ok: true, output: `${cmd} 1.0\n` } : { ok: true, output: '' }); };
  const spawned = [];
  const spawn = (cmd, args) => { const c = new EventEmitter(); c.pid = 4242; c.kill = () => c.emit('exit', null, 'SIGTERM'); spawned.push([cmd, ...args]); return c; };
  return { calls, run, spawn, spawned };
}

test('switching on writes the files, checks them with cib and starts process-events', async () => {
  const d = await dir();
  const f = fakes();
  const ci = createCi({ dir: d, run: f.run, spawn: f.spawn });
  const r = await ci.action({ op: 'ci-on', on: true });
  assert.equal(r.ok, true, r.error);
  assert.ok(f.calls.some((c) => c[0] === 'cib' && c.at(-1) === 'config'));
  assert.deepEqual(f.spawned[0], ['cib', '--config', join(d, 'broker.yaml'), 'process-events']);
  assert.match(await readFile(join(d, 'native.yaml'), 'utf8'), /state: ".*native"/);
  const s = JSON.parse((await ci.action({ op: 'ci-status' })).output);
  assert.equal(s.enabled, true); assert.equal(s.running, true); assert.equal(s.installed, true);
});

test('settings the broker refuses leave the old file in place', async () => {
  const d = await dir();
  const f = fakes({ 'cib --config config': { ok: false, output: '', error: 'unknown variant `Bogus`' } });
  const ci = createCi({ dir: d, run: f.run, spawn: f.spawn });
  await writeFile(join(d, 'broker.yaml'), 'old\n');
  const r = await ci.action({ op: 'ci-save', settings: defaults(d) });
  assert.equal(r.ok, false);
  assert.match(r.error, /did not accept/);
  assert.equal(await readFile(join(d, 'broker.yaml'), 'utf8'), 'old\n');
});

test('run again asks cibtool trigger with an argument list, and refuses odd input', async () => {
  const d = await dir();
  const f = fakes({ [`rad inspect ${RID} --payload`]: { ok: true, output: JSON.stringify({ 'xyz.radicle.project': { name: 'demo-garden' } }) }, [`rad inspect ${RID} --delegates`]: { ok: true, output: 'did:key:z6MkpjNKTPJgq31XvfJdX36oEbDRJTciUhP9W6BA72MdJtyN (alice)\n' } });
  const ci = createCi({ dir: d, run: f.run, spawn: f.spawn });
  assert.equal((await ci.action({ op: 'ci-trigger', rid: RID, branch: 'main', commit: SHA })).ok, true);
  assert.deepEqual(f.calls.at(-1), ['cibtool', '--db', join(d, 'broker.db'), 'trigger', '--repo', 'demo-garden', '--node', 'z6MkpjNKTPJgq31XvfJdX36oEbDRJTciUhP9W6BA72MdJtyN', '--ref', 'main', '--commit', SHA]);
  assert.equal((await ci.action({ op: 'ci-trigger', rid: RID, patch: SHA })).ok, true);
  assert.deepEqual(f.calls.at(-1).slice(-2), ['--patch', SHA]);
  for (const bad of [{ rid: 'x', commit: SHA }, { rid: RID, commit: 'HEAD; rm' }, { rid: RID, commit: SHA, branch: '--all' }]) assert.equal((await ci.action({ op: 'ci-trigger', ...bad })).ok, false);
  assert.equal((await ci.action({ op: 'ci-nope' })).error, 'That action is not allowed.');
});

test('a run log is read from the native adapter folder only', async () => {
  const d = await dir();
  const list = JSON.stringify([{ broker_run_id: 'b1', adapter_run_id: 'a1', repo_id: RID, whence: { Branch: { name: 'main', commit: SHA } }, state: 'finished', result: 'success' }]);
  const f = fakes({ 'cibtool --db run list --json': { ok: true, output: list } });
  const ci = createCi({ dir: d, run: f.run, spawn: f.spawn });
  await mkdir(join(d, 'native', 'a1'), { recursive: true });
  await writeFile(join(d, 'native', 'a1', 'log.html'), '<pre>+ true</pre>');
  const r = JSON.parse((await ci.action({ op: 'ci-run', id: 'b1' })).output);
  assert.equal(r.log, '+ true');
  assert.equal(r.run.result, 'success');
  assert.equal((await ci.action({ op: 'ci-run', id: '../x' })).ok, false);
  assert.equal(await ci.logFile('..'), null);
  assert.equal(String(await ci.logFile('a1')), '<pre>+ true</pre>');
});

test('job status for a commit combines local runs and job records from rad-job', async () => {
  const d = await dir();
  const list = JSON.stringify([{ broker_run_id: 'b1', repo_id: RID, whence: { Branch: { name: 'main', commit: SHA } }, state: 'finished', result: 'failure' }]);
  const f = fakes({
    'cibtool --db run list --json': { ok: true, output: list },
    [`rad-job --repository ${RID} list`]: { ok: true, output: JSON.stringify({ jobs: [{ oid: SHA, runs: [{ node_id: 'z6MkB', runs: [{ run_id: 'u', status: 'Started' }, { run_id: 'b1', status: { Finished: 'Failed' } }] }] }] }) },
  });
  const ci = createCi({ dir: d, run: f.run, spawn: f.spawn, fetchFn: async () => ({ ok: false }) });
  const r = JSON.parse((await ci.action({ op: 'ci-job', rid: RID, sha: SHA })).output);
  assert.equal(r.source, 'job records');
  assert.deepEqual(r.jobs.map((j) => j.status), ['failed', 'running']);
  const all = JSON.parse((await ci.action({ op: 'ci-job', rid: RID })).output);
  assert.equal(all.jobs.length, 2);
});
