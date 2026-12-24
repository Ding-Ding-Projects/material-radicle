// Real host start, with and without the pre-made account: uses the deploy app's own seed step
// against a real Docker engine and the real host image, then signs in over HTTP.
//   node deployer/scripts/real-account-test.mjs <image>
import { spawn } from 'node:child_process';
import { seedOwner } from '../src/core/owner.mjs';

const IMAGE = process.argv[2] ?? 'material-radicle:test';
const PW = `pw-${Math.random().toString(36).slice(2)}-${Date.now()}`;
const sh = (args, input) => new Promise((done, fail) => {
  const c = spawn('docker', args);
  let out = '', err = '';
  c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (err += d));
  c.stdin.end(input ?? '');
  c.on('close', (code) => (code === 0 ? done(out) : fail(new Error(`docker ${args[0]} failed (${code}): ${err.trim().slice(-300)}`))));
});
const host = { docker: (args, opts = {}) => sh(args, opts.input).then((stdout) => ({ code: 0, stdout })) };

async function start(name, port, premake) {
  const volume = `${name}-data`;
  await sh(['volume', 'create', volume]);
  if (premake) await seedOwner(host, { volume, image: IMAGE }, { accountName: 'swift', accountPassword: PW });
  await sh(['run', '-d', '--name', name, '-p', `127.0.0.1:${port}:8080`, '-v', `${volume}:/radicle`, IMAGE]);
  let last = 'no answer';
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/node`, { signal: AbortSignal.timeout(5000) });
      const node = res.ok ? await res.json() : {};
      if (node.state === 'running') return;
      last = `HTTP ${res.status}, node ${node.state ?? 'unknown'}`;
    } catch (e) { last = e.cause?.code ?? e.message; }
    await new Promise((r) => setTimeout(r, 3000));
  }
  // Say why. The generated password is masked in case it ever reached the log.
  const both = await new Promise((done) => {
    const c = spawn('sh', ['-c', `docker ps -a --filter name=${name}; docker logs --tail 80 ${name} 2>&1`]);
    let out = '';
    c.stdout.on('data', (d) => (out += d)); c.on('close', () => done(out));
  });
  console.log(both.replaceAll(PW, '[hidden]'));
  throw new Error(`${name} did not start (last answer: ${last})`);
}
const status = async (port) => (await fetch(`http://127.0.0.1:${port}/auth/status`)).json();
const login = (port, password) => fetch(`http://127.0.0.1:${port}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}` }, body: JSON.stringify({ username: 'swift', password }) });

let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) failed++; };

await start('acct-on', 18181, true);
check((await status(18181)).hasOwner === true, 'option on: the host starts with an owner');
check((await login(18181, PW)).status === 200, 'option on: signing in with the pre-made account works');
check((await login(18181, 'not the password')).status !== 200, 'option on: a wrong password is refused');
const reg = await fetch('http://127.0.0.1:18181/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:18181' }, body: JSON.stringify({ username: 'someone', password: 'another long password' }) });
check(reg.status === 409, 'option on: nobody else can claim the host');
const inspect = await sh(['inspect', 'acct-on']);
const logs = await sh(['logs', 'acct-on']).catch(() => '');
check(!inspect.includes(PW) && !logs.includes(PW), 'option on: the password is not in the container settings or log');

await start('acct-off', 18182, false);
check((await status(18182)).hasOwner === false, 'option off: the host starts with no owner, ready for the first account');

for (const n of ['acct-on', 'acct-off']) { await sh(['rm', '-f', n]).catch(() => {}); await sh(['volume', 'rm', `${n}-data`]).catch(() => {}); }
console.log(failed ? `${failed} checks failed` : 'All account checks passed.');
process.exit(failed ? 1 : 0);
