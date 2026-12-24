// Reading the public releases and release builds of this project. No sign-in, no secrets.
export const API = 'https://api.github.com/repos/Ding-Ding-Projects/material-radicle';

export interface Published { version: string; tag: string; url: string; notes: string; date: string; size: number; assets: string[] }

export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

/** Published desktop releases with the files an update needs, newest first. Drafts, previews and
 *  builds made on somebody's own computer are left out. */
export function publishedReleases(list: any[]): Published[] {
  return (Array.isArray(list) ? list : []).flatMap((r) => {
    const m = /^desktop-v(\d+\.\d+\.\d+)-\d+-[0-9a-f]+$/.exec(r?.tag_name ?? '');
    const assets: any[] = r?.assets ?? [];
    const names = assets.map((a) => a.name as string);
    if (!m || r.draft || r.prerelease || !names.includes('RELEASES') || !names.some((n) => n.endsWith('-full.nupkg'))) return [];
    return [{ version: m[1], tag: r.tag_name, url: r.html_url, notes: String(r.body ?? ''), date: String(r.published_at ?? '').slice(0, 10), size: assets.reduce((n, a) => n + (a.size || 0), 0), assets: names }];
  }).sort((a, b) => compareVersions(b.version, a.version) || b.date.localeCompare(a.date))
    // One line per version: a version built more than once is offered once.
    .filter((r, i, all) => !i || all[i - 1].version !== r.version);
}

export type BuildState = 'none' | 'waiting' | 'building' | 'stalled' | 'failed' | 'replaced' | 'published' | 'unknown';
export interface Stage { name: string; state: 'waiting' | 'running' | 'done' | 'failed' | 'skipped'; seconds?: number }
export interface Build { state: BuildState; number?: string; url?: string; what?: string; started?: number; elapsed?: number; ended?: boolean; estimate?: number; stages: Stage[]; runner?: string }

const at = (s: unknown) => (s ? Date.parse(String(s)) : NaN);

/** The typical length in seconds of earlier successful builds. */
export function estimateFrom(runs: any[]): number | undefined {
  const spans = runs.filter((r) => r.conclusion === 'success').map((r) => (at(r.updated_at) - at(r.run_started_at)) / 1000).filter((n) => n > 0).sort((a, b) => a - b);
  return spans.length ? Math.round(spans[spans.length >> 1]) : undefined;
}

/** What the newest release build says about an update that is on its way. */
export function describeBuild(runs: any[], jobs: any[], current: string, now: number): Build {
  const run = runs?.[0];
  if (!run) return { state: 'none', stages: [] };
  const number = `0.1.${run.run_number}`;
  const base = { number, url: run.html_url, what: String(run.head_commit?.message ?? run.display_title ?? '').split('\n')[0], started: at(run.run_started_at), ended: run.status === 'completed', elapsed: Math.max(0, Math.round(((run.status === 'completed' ? at(run.updated_at) || now : now) - at(run.run_started_at)) / 1000)), estimate: estimateFrom(runs) };
  const stages: Stage[] = (jobs ?? []).flatMap((j) => (j.steps ?? []).map((s: any): Stage => ({
    name: s.name,
    state: s.conclusion === 'failure' ? 'failed' : s.conclusion === 'skipped' ? 'skipped' : s.status === 'completed' ? 'done' : s.status === 'in_progress' ? 'running' : 'waiting',
    seconds: s.started_at ? Math.max(0, Math.round(((s.completed_at ? at(s.completed_at) : now) - at(s.started_at)) / 1000)) : undefined,
  })));
  const out = (state: BuildState): Build => ({ ...base, state, stages, runner: jobs?.[0]?.runner_name ?? undefined });
  if (run.status === 'completed') {
    if (run.conclusion === 'success') return compareVersions(number, current) > 0 ? out('published') : { state: 'none', stages: [] };
    if (run.conclusion === 'cancelled') return out('replaced');
    return compareVersions(number, current) > 0 ? out('failed') : { state: 'none', stages: [] };
  }
  if (run.status !== 'in_progress') return out('waiting');
  return out(now - at(run.updated_at) > 45 * 60_000 && base.elapsed > 45 * 60 ? 'stalled' : 'building');
}

async function read(url: string): Promise<any> {
  const r = await fetch(url, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(r.status === 403 || r.status === 429 ? 'rate' : `http ${r.status}`);
  return r.json();
}
export const fetchReleases = async () => publishedReleases(await read(`${API}/releases?per_page=30`));
export async function fetchBuild(current: string, now = Date.now()): Promise<Build> {
  try {
    const runs = (await read(`${API}/actions/workflows/desktop-release.yml/runs?branch=main&per_page=10`)).workflow_runs ?? [];
    const jobs = runs[0] && runs[0].conclusion !== 'success' ? (await read(`${API}/actions/runs/${runs[0].id}/jobs`)).jobs ?? [] : [];
    return describeBuild(runs, jobs, current, now);
  } catch { return { state: 'unknown', stages: [] }; }
}
