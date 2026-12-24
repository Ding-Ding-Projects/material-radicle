// One-click setup against a real host server and a pretend Docker, and the Windows installer steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHosts } from '../src/hosts.mjs';
import { createCredentials } from '../src/credentials.mjs';
import { createSetup } from '../src/setup.mjs';
import { isOurs, setupStep } from '../src/squirrel.mjs';
import { createServer } from '../../server/src/server.mjs';

const temp = () => mkdtempSync(join(tmpdir(), 'mr-setup-'));
// Reversible stand-in for the operating system's encryption.
const vault = (on = true) => ({ isEncryptionAvailable: () => on, encryptString: (s) => Buffer.from(s).reverse(), decryptString: (b) => Buffer.from(b).reverse().toString() });
const yes = (out = '') => ({ ok: true, out, err: '' });

async function world(t, { docker = 'running', found = true, install = async () => ({ ok: true }), confirm = true, vaultOn = true, old = false, updateWorks = true } = {}) {
  const server = createServer({ dataDir: temp() });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}`;
  const folder = temp();
  const state = { docker, asked: 0, installed: 0, created: 0, opened: 0, rad: true, old, commands: [] };
  // The test computer has no rad, so the host's answer about its tools is filled in.
  const fetchImpl = async (address, options) => {
    const r = await fetch(address, options);
    if (state.old && address.endsWith('/auth/status')) { const { level, ...rest } = await r.json(); return Response.json(rest); }
    return address.endsWith('/bridge/status') && r.status === 200 ? Response.json({ git: true, rad: state.rad }) : r;
  };
  const run = async (args) => {
    const [a, , ...rest] = args;
    state.commands.push(args.join(' '));
    if (a === 'container') return yes(args.at(-1).includes('Health') ? 'healthy' : JSON.stringify({ Image: 'old', Config: { Labels: { 'dev.dingding.materialradicle.deploy.instance': 'abc' }, Env: ['RAD_ALIAS=me', 'PORT=8080'] }, HostConfig: { Binds: ['data:/radicle'], RestartPolicy: { Name: 'unless-stopped' }, PortBindings: { '8080/tcp': [{ HostIp: '', HostPort: String(port) }] } } }));
    if (a === 'image') return yes('new');
    if (a === 'run' && args[1] === '-d' && !updateWorks) return { ok: false, out: '', err: 'no room' };
    if (a === 'run') state.old = false;
    if (a === 'ps' && args.includes(`publish=${port}`)) return yes('material-radicle');
    if (a === 'version') return state.docker === 'running' ? yes('29') : { ok: false, out: '', err: 'no', missing: state.docker === 'missing' };
    if (a === 'ps') return yes(found ? 'other|exited\nmaterial-radicle|running' : '');
    if (a === 'port') return yes(`0.0.0.0:${port}\n[::]:${port}`);
    return yes(rest.join(' '));
  };
  const open_ = async () => {
    const credentials = await createCredentials(join(folder, 'sign-in.json'), vault(vaultOn));
    const hosts = await createHosts({ file: join(folder, 'hosts.json'), credentials, fetchImpl });
    const setup = createSetup({
      hosts, credentials, run, platform: 'win32', sleep: async () => {}, find: () => {}, free: async () => true,
      open: async () => { state.opened++; state.docker = 'running'; },
      install: async () => { state.installed++; const r = await install(); if (r.ok) state.docker = 'stopped'; return r; },
      confirmInstall: async () => confirm,
      askSignIn: async () => { state.asked++; return { ok: false, error: 'Cancelled.' }; },
      dockerHost: { start: async () => { state.created++; return { ok: true, url }; } },
    });
    return { hosts, credentials, setup };
  };
  return { state, folder, url, start: open_ };
}

test('one click finds the running host, makes an account and is ready; a restart signs in by itself', async (t) => {
  const w = await world(t);
  const first = await w.start();
  assert.equal((await first.setup.run()).ok, true);
  assert.deepEqual([w.state.asked, w.state.installed, w.state.created], [0, 0, 0]);
  assert.equal(first.hosts.activeHost().url, w.url);
  const { id } = first.hosts.activeHost();
  const { password } = first.credentials.get(id);
  assert.ok(password.length >= 20);
  assert.ok(!readFileSync(join(w.folder, 'sign-in.json'), 'utf8').includes(password));
  assert.ok(!JSON.stringify(await first.hosts.list()).includes(password));

  const second = await w.start();
  assert.equal((await second.hosts.capabilities()).state, 'ready');
  // Signing out stays signed out.
  await second.hosts.signOut(id);
  assert.equal((await second.hosts.capabilities()).state, 'signed-out');
});

test('a host too old to make repositories is replaced with its data, ports and labels', async (t) => {
  const w = await world(t, { old: true });
  assert.equal((await (await w.start()).setup.run()).ok, true);
  const made = w.state.commands.find((c) => c.startsWith('run '));
  assert.match(made, /^run -d --name material-radicle --restart unless-stopped --label dev\.dingding\.materialradicle\.deploy\.instance=abc -p \d+:8080\/tcp -e RAD_ALIAS=me -v data:\/radicle ghcr\.io/);
  assert.ok(w.state.commands.includes('rm material-radicle-previous'));
});

test('an update that fails goes back to the host that worked', async (t) => {
  const w = await world(t, { old: true, updateWorks: false });
  assert.match((await (await w.start()).setup.run()).error, /version you had is running again/);
  const last = w.state.commands.slice(-6);
  assert.deepEqual([...last.slice(0, 2), last.at(-1)], ['rm -f material-radicle', 'rename material-radicle-previous material-radicle', 'start material-radicle']);
  assert.match(last.at(-2), /^run --rm --volumes-from material-radicle --entrypoint rm .*control\.sock$/);
  assert.ok(!w.state.commands.some((c) => c.startsWith('volume')));
});

test('a host that already has an owner asks for the password once', async (t) => {
  const w = await world(t);
  const { hosts, setup } = await w.start();
  const id = await hosts.remember('x', w.url);
  await hosts.signIn(id, { username: 'someone', password: 'their own password', register: true });
  await hosts.signOut(id);
  const r = await setup.run();
  assert.equal(w.state.asked, 1);
  assert.match(r.error, /not signed in yet/);
});

test('without Docker it is installed after a yes, started, and a host is made', async (t) => {
  const w = await world(t, { docker: 'missing', found: false });
  const lines = [];
  assert.equal((await (await w.start()).setup.run((l) => lines.push(l))).ok, true);
  assert.deepEqual([w.state.installed, w.state.opened, w.state.created], [1, 1, 1]);
  assert.ok(lines.some((l) => l.startsWith('Installing Docker Desktop')));
});

test('a no, a refused prompt and a needed restart are never reported as done', async (t) => {
  const stopped = await world(t, { docker: 'missing', confirm: false });
  assert.match((await (await stopped.start()).setup.run()).error, /nothing was changed/);
  assert.equal(stopped.state.installed, 0);
  const refused = await world(t, { docker: 'missing', install: async () => ({ ok: false, error: 'not accepted' }) });
  assert.deepEqual(await (await refused.start()).setup.run(), { ok: false, error: 'not accepted' });
  const restart = await world(t, { docker: 'missing', install: async () => ({ ok: true, restart: true }) });
  assert.match((await (await restart.start()).setup.run()).error, /restart/);
  const noRad = await world(t);
  noRad.state.rad = false;
  assert.equal((await (await noRad.start()).setup.run()).ok, false);
});

test('without encryption no password is saved and the person chooses one', async (t) => {
  const w = await world(t, { vaultOn: false });
  await (await w.start()).setup.run();
  assert.equal(w.state.asked, 1);
  assert.equal(existsSync(join(w.folder, 'sign-in.json')), false);
});

test('the start after setup opens the app; only the setup steps quit', () => {
  assert.equal(setupStep(['app.exe', '--squirrel-firstrun']), null);
  assert.equal(setupStep(['app.exe']), null);
  assert.equal(setupStep(['app.exe', '--squirrel-install', '0.1.0']), '--squirrel-install');
  assert.equal(setupStep(['app.exe', '--squirrel-uninstall', '0.1.0']), '--squirrel-uninstall');
});

test('only our own old shortcuts are removed', { skip: process.platform !== 'win32' }, () => {
  assert.equal(isOurs('C:\\L\\MaterialRadicle\\Material Radicle.exe', 'C:\\L'), true);
  assert.equal(isOurs('C:\\L\\OtherApp\\Electron.exe', 'C:\\L'), false);
  assert.equal(isOurs('C:\\L\\MaterialRadicleOther\\x.exe', 'C:\\L'), false);
});
