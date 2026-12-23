import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDockerHost, runArgs, CONTAINER, VOLUME } from '../src/docker-host.mjs';

/** A pretend Docker that remembers one container and one volume. */
function fakeDocker({ health = 'healthy', pull = true, daemon = true } = {}) {
  const calls = [];
  let state = null; // { running, port, host }
  const ok = (out = '') => ({ ok: true, out, err: '' });
  const no = (err = 'no') => ({ ok: false, out: '', err });
  const run = async (args) => {
    calls.push(args.join(' '));
    const [a, b] = args;
    if (a === 'version') return daemon ? ok('27.0') : no('daemon is not running');
    if (a === 'container' && b === 'inspect') {
      return state ? ok(JSON.stringify({ State: { Running: state.running, Health: { Status: health } }, HostConfig: { PortBindings: { '8080/tcp': [{ HostPort: state.port, HostIp: state.host }] } } })) : no('No such container');
    }
    if (a === 'pull') return pull ? ok() : no('network down');
    if (a === 'image') return no('No such image');
    if (a === 'run') {
      const parts = args[args.indexOf('-p') + 1].split(':');
      state = { running: true, port: parts.at(-2), host: parts.length === 3 ? parts[0] : '' };
      return ok('id');
    }
    if (a === 'start') { state.running = true; return ok(); }
    if (a === 'stop') { state.running = false; return ok(); }
    if (a === 'rm') { state = null; return ok(); }
    return ok('log line');
  };
  return { run, calls };
}

test('the host listens on this computer only unless sharing is chosen', () => {
  assert.ok(runArgs({ port: 8080, lan: false }).includes('127.0.0.1:8080:8080'));
  assert.ok(!runArgs({ port: 8080, lan: false }).includes('8776:8776'));
  assert.ok(runArgs({ port: 9000, lan: true }).includes('9000:8080'));
  assert.ok(runArgs({ port: 8080 }).includes(`${VOLUME}:/radicle`));
});

test('start pulls, runs and waits for health; stop and start keep the data', async () => {
  const fake = fakeDocker();
  const host = createDockerHost({ run: fake.run, sleep: async () => {} });
  const lines = [];
  const started = await host.start({ port: 8080, lan: false }, (l) => lines.push(l));
  assert.deepEqual(started, { ok: true, url: 'http://127.0.0.1:8080' });
  assert.ok(lines.some((l) => l.startsWith('Downloading')));
  assert.equal((await host.stop()).ok, true);
  assert.equal((await host.status()).container, 'stopped');
  assert.equal((await host.start({})).ok, true);
  assert.equal((await host.remove()).ok, true);
  assert.ok(!fake.calls.some((c) => c.startsWith('volume rm')));
});

test('the data volume is deleted only when confirmed and no container uses it', async () => {
  const fake = fakeDocker();
  const host = createDockerHost({ run: fake.run, sleep: async () => {} });
  assert.equal((await host.deleteData()).ok, false);
  await host.start({ port: 8080 });
  assert.equal((await host.deleteData(true)).ok, false);
  await host.remove();
  assert.equal((await host.deleteData(true)).ok, true);
  assert.equal(fake.calls.filter((c) => c.startsWith('volume rm')).length, 1);
});

test('failures are reported, never shown as running', async () => {
  const down = createDockerHost({ run: fakeDocker({ daemon: false }).run });
  assert.equal((await down.status()).docker, false);
  assert.match((await down.start({ port: 8080 })).error, /not answering/);

  assert.match((await createDockerHost({ run: fakeDocker({ pull: false }).run }).start({ port: 8080 })).error, /could not be downloaded/);
  assert.match((await createDockerHost({ run: fakeDocker().run }).start({ port: 80 })).error, /port/);

  let t = 0;
  const sick = createDockerHost({ run: fakeDocker({ health: 'unhealthy' }).run, sleep: async () => { t += 30_000; }, now: () => t });
  const r = await sick.start({ port: 8080 });
  assert.equal(r.ok, false);
  assert.match(r.error, /did not become healthy/);
  assert.equal(CONTAINER, 'material-radicle-desktop');
});

test('a host made meanwhile by another window of the app is not removed', async () => {
  const fake = fakeDocker();
  const run = async (args) => {
    if (args[0] !== 'run') return fake.run(args);
    await fake.run(args); // the other window created it first
    return { ok: false, out: '', err: 'Conflict. The container name "/material-radicle-desktop" is already in use by container "abc".' };
  };
  const host = createDockerHost({ run, sleep: async () => {} });
  assert.equal((await host.start({ port: 8080 })).ok, false);
  assert.ok(!fake.calls.some((c) => c.startsWith('rm ')));
  assert.equal((await host.status()).container, 'running');
});
