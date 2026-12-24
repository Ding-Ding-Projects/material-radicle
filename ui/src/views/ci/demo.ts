// Sample Radicle CI answers for the demo, so the page can be looked at without a host.
import { registerDemo } from '../../demo-bridge';
import { verdict, CiRun, CiSettings } from '../../ci';

// --- Demo answers ---
const DEMO_RID = 'rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5';
const sha = (c: string) => c.repeat(40).slice(0, 40);
const demoSettings: CiSettings = {
  description: 'Radicle CI on this Material Radicle host.', max_run_time: '1h', concurrent_adapters: 2, queue_len_interval: '1min', update_job_cobs: true,
  adapters: [{ name: 'native', command: 'radicle-native-ci', env: { RADICLE_NATIVE_CI: '/radicle/ci/native.yaml' }, sensitive_env: {}, secrets: [] }],
  triggers: [{ adapter: 'native', filters: [{ kind: 'And', of: [{ kind: 'HasFile', value: '.radicle/native.yaml' }, { kind: 'AnyDelegate' }, { kind: 'Or', of: [{ kind: 'DefaultBranch' }, { kind: 'PatchCreated' }, { kind: 'PatchUpdated' }] }] }] }],
};
const demoRuns: CiRun[] = [
  { id: 'demo-run-1', adapterRunId: 'demo-a1', url: null, rid: DEMO_RID, repo: 'demo-garden', at: '2026-12-24 14:12:00Z', kind: 'patch', branch: null, commit: sha('1f3e'), patch: sha('1f3e'), revision: sha('2b'), who: 'demo-bo', state: 'finished', result: 'success', job: null, timedOut: false },
  { id: 'demo-run-2', adapterRunId: 'demo-a2', url: null, rid: DEMO_RID, repo: 'demo-garden', at: '2026-12-24 13:40:00Z', kind: 'branch', branch: 'main', commit: sha('d3m0c0f'), patch: null, revision: null, who: 'demo-alice', state: 'finished', result: 'failure', job: null, timedOut: false },
  { id: 'demo-run-3', adapterRunId: 'demo-a3', url: null, rid: DEMO_RID, repo: 'heartwood', at: '2026-12-24 14:20:00Z', kind: 'branch', branch: 'v1.10.3', commit: sha('77aa'), patch: null, revision: null, who: null, state: 'running', result: null, job: null, timedOut: false },
];
registerDemo('ci-status', () => JSON.stringify({ installed: true, versions: { cib: 'cib 0.32.1', cibtool: 'cibtool 0.32.1', native: 'radicle-native-ci 0.14.0' }, enabled: true, running: true, since: Date.now() - 3_600_000, lastExit: null, queue: 1, dir: '/radicle/ci', config: '/radicle/ci/broker.yaml', settings: demoSettings, triggers: [] }));
registerDemo('ci-runs', () => JSON.stringify(demoRuns));
registerDemo('ci-run', (op) => JSON.stringify({ run: demoRuns.find((r) => r.id === (op as { id?: string }).id) ?? demoRuns[0], log: '+ cargo test --workspace\n   Compiling demo-garden v0.4.0\ntest site::title ... ok\ntest policy::names ... FAILED\nerror: 1 test failed' }));
registerDemo('ci-job', () => JSON.stringify({ source: 'demo', jobs: demoRuns.map((r) => ({ commit: r.commit, node: 'this host', run: r.id, status: verdict(r) === 'waiting' ? 'running' : verdict(r), log: null })) }));
registerDemo('ci-log', () => 'INFO cib: processing events\nINFO cib: run demo-run-3 started');
for (const op of ['ci-trigger', 'ci-save', 'ci-on', 'ci-stop-run']) registerDemo(op, () => '');
