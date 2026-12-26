// Real deployments with the deploy app's own engine: the published host image on Docker on this
// computer, and over ssh to a throwaway machine (a container with sshd and the Docker client).
// Deploy, check health, sign-in page answers, update, stop, start and remove, for each target.
//   node deployer/scripts/real-deploy-test.mjs [docker-local] [docker-ssh host port user keyfile]
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createEngine } from '../src/core/engine.mjs';
import { targets } from '../src/targets/index.mjs';
import { createRegistry } from '../src/core/registry.mjs';
import { createSettings } from '../src/core/settings.mjs';
import { createSecrets } from '../src/core/secrets.mjs';
import { createSource } from '../src/core/source.mjs';

const dataDir = mkdtempSync(join(tmpdir(), 'deploy-real-'));
const safeStorage = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => Buffer.from(b).toString() };
let engine;
const emit = (e) => {
  if (e.type === 'confirm') { console.log(`  yes to: ${JSON.stringify(e.question).slice(0, 160)}`); engine.answer(e.confirmId, true); }
  else if (e.type === 'step') console.log(`  step ${e.id ?? e.step} ${e.state ?? ''} ${e.detail ?? ''}`);
  else if (e.type === 'failure') console.log(`  failure ${JSON.stringify(e.failure).slice(0, 400)}`);
};
const base = {
  dataDir,
  settings: createSettings(join(dataDir, 'settings.json'), { downloads: dataDir }),
  source: createSource(resolve('.')),
  registry: createRegistry(join(dataDir, 'instances.json')),
  secrets: createSecrets(join(dataDir, 'secrets.json'), safeStorage),
  openApp: async () => {},
};
engine = createEngine({ targets, base, emit });
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) failed++; };

async function run(target, values, label) {
  const fields = await engine.fields(target, values);
  const all = { ...Object.fromEntries(fields.filter((f) => f.default !== undefined).map((f) => [f.name, f.default])), ...values };
  const plan = await engine.plan(target, all);
  check(plan.ok, `${label}: plan`);
  if (!plan.ok) { console.log(JSON.stringify(plan.failure)); return; }
  const job = engine.deploy(plan.planId);
  const end = await job.finished;
  check(end?.ok, `${label}: deploy`);
  if (!end?.ok) return;
  const inst = engine.instances().at(-1);
  console.log(`  ${inst.name} at ${inst.url}`);
  check((await engine.health(inst.id)).ok, `${label}: health check`);
  if (inst.url) {
    const st = await fetch(`${inst.url}/auth/status`).then((r) => r.json()).catch(() => null);
    check(st?.auth === true && typeof st.busy === 'boolean', `${label}: the host answers, with its busy flag`);
  }
  for (const a of ['update', 'stop', 'start', 'restart']) {
    const r = await engine.action(inst.id, a).finished;
    check(r?.ok, `${label}: ${a}${typeof r?.result?.detail === 'string' ? ` (${r.result.detail})` : r?.result?.detail?.en ? ` (${r.result.detail.en})` : ''}`);
  }
  check((await engine.health(inst.id)).ok, `${label}: healthy again`);
  const gone = await engine.action(inst.id, 'remove', { deleteData: true }).finished;
  check(gone?.ok && !engine.instances().some((i) => i.id === inst.id), `${label}: removed`);
}

const [what = 'docker-local', ...rest] = process.argv.slice(2);
if (what === 'docker-local') await run('docker-local', { imageSource: 'published', tag: 'latest' }, 'Docker on this computer');
if (what === 'docker-ssh') {
  const [sshHost, sshPort, sshUser, identityFile] = rest;
  await run('docker-ssh', { sshHost, sshPort: Number(sshPort), sshUser, identityFile, imageSource: 'published', tag: 'latest' }, 'Docker over ssh');
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
