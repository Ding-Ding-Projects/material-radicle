// Radicle CI as the app sees it: the broker on the host, its runs, its settings and the job status
// of commits. The host answers through the bridge (ci-* actions); the demo answers with samples.
import { askBridge, runBridge, canAct } from './bridge';
// Sample answers for the demo register themselves.
import './views/ci/demo';

/** Value type of each filter, as the broker reads it. */
export const FILTER_VALUE = {
  Allow: 'none', Deny: 'none', AnyDelegate: 'none', DefaultBranch: 'none', BranchCreated: 'none', BranchUpdated: 'none', BranchDeleted: 'none',
  TagCreated: 'none', TagUpdated: 'none', TagDeleted: 'none', PatchCreated: 'none', PatchUpdated: 'none',
  Repository: 'rid', Branch: 'ref', Tag: 'ref', Patch: 'oid', Node: 'nid', HasFile: 'file', And: 'list', Or: 'list', Not: 'list',
} as const satisfies Record<string, 'none' | 'list' | 'rid' | 'ref' | 'oid' | 'nid' | 'file'>;
export type FilterKind = keyof typeof FILTER_VALUE;
export interface Filter { kind: FilterKind; value?: string; of?: Filter[] }
export interface Adapter { name: string; command: string; env: Record<string, string>; sensitive_env: Record<string, string>; secrets?: string[]; config_env?: string; config?: Record<string, string> }
export interface Trigger { adapter: string; filters: Filter[] }
export interface CiSettings { description: string; max_run_time: string; concurrent_adapters: number; queue_len_interval: string; update_job_cobs: boolean; adapters: Adapter[]; triggers: Trigger[] }
export interface CiStatus { installed: boolean; versions: { cib: string | null; cibtool: string | null; native: string | null }; enabled: boolean; running: boolean; since: number | null; lastExit: { code: number | null; error?: string; at: number } | null; queue: number | null; dir: string; config: string; settings: CiSettings; triggers: { adapter: string; words: string }[] }
export interface CiRun { id: string; adapterRunId: string | null; url: string | null; rid: string; repo: string; at: string; kind: 'branch' | 'patch'; branch: string | null; commit: string | null; patch: string | null; revision: string | null; who: string | null; state: 'triggered' | 'running' | 'finished'; result: 'success' | 'failure' | null; job: string | null; timedOut: boolean }
export interface Job { commit: string | null; node: string; run: string; status: 'passed' | 'failed' | 'running'; log: string | null }
export type Verdict = 'passed' | 'failed' | 'running' | 'waiting';


export const verdict = (r: CiRun): Verdict => (r.state === 'triggered' ? 'waiting' : r.state === 'running' ? 'running' : r.result === 'success' ? 'passed' : 'failed');

const parse = <T>(text: string, fallback: T): T => { try { return JSON.parse(text) as T; } catch { return fallback; } };

export const ci = {
  status: null as CiStatus | null,
  runs: [] as CiRun[],
  error: '',
  loading: false,
  at: 0,
};

/** Asks the host for the broker state and its runs. */
export async function refreshCi(): Promise<void> {
  ci.loading = true;
  const [s, r] = await Promise.all([askBridge({ op: 'ci-status' }), askBridge({ op: 'ci-runs' })]);
  ci.loading = false;
  ci.at = Date.now();
  ci.status = s.ok ? parse<CiStatus | null>(s.output, null) : null;
  ci.runs = r.ok ? parse<CiRun[]>(r.output, []) : [];
  ci.error = s.ok ? (r.ok || !ci.status?.installed ? '' : r.error ?? '') : s.error ?? '';
}

export async function runDetails(id: string): Promise<{ run: CiRun; log: string; note?: string } | { error: string }> {
  const r = await askBridge({ op: 'ci-run', id });
  return r.ok ? parse(r.output, { error: 'The host answered with something unexpected.' }) : { error: r.error ?? '' };
}

export const ciAction = (op: Record<string, unknown>) => runBridge(op as never);

// --- Job status on commits and patches. One question per repository, kept for a minute. ---
const jobCache = new Map<string, { at: number; jobs: Job[]; busy?: boolean }>();
export function jobsFor(rid: string, redraw: () => void): Job[] | null {
  if (!canAct()) return null;
  const hit = jobCache.get(rid);
  if (!hit || (Date.now() - hit.at > 60_000 && !hit.busy)) {
    jobCache.set(rid, { at: hit?.at ?? 0, jobs: hit?.jobs ?? [], busy: true });
    askBridge({ op: 'ci-job', rid }).then((r) => {
      const j = r.ok ? parse<{ jobs: Job[] }>(r.output, { jobs: [] }).jobs : [];
      jobCache.set(rid, { at: Date.now(), jobs: j });
      if (j.length) redraw();
    }, () => jobCache.set(rid, { at: Date.now(), jobs: [] }));
  }
  return hit ? hit.jobs : null;
}

/** The status of one commit across every job and node: failed wins, then running, then passed. */
export function commitVerdict(jobs: Job[] | null, sha: string): Verdict | null {
  const mine = (jobs ?? []).filter((j) => j.commit === sha);
  if (!mine.length) return null;
  return mine.some((j) => j.status === 'failed') ? 'failed' : mine.some((j) => j.status === 'running') ? 'running' : 'passed';
}

