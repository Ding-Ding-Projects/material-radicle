// Radicle CI on this host: radicle-ci-broker (cib, cibtool) beside the node, with the native adapter
// (radicle-native-ci). The host starts and stops the broker, keeps its settings, lists its runs,
// shows a run's log, asks for a run again and reads job records (xyz.radworks.job) for a commit.
// Every program runs with an argument list, never through a shell.
import { spawn as nodeSpawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { chmod, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { run as runTool } from './git.mjs';
import { checkSettings, defaults, keepSecrets, redact, toYaml, describe } from './ci-config.mjs';

const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const OID = /^[0-9a-f]{40}$/;
const RUN_ID = /^[A-Za-z0-9-]{1,80}$/;
const REF = /^(?!-)(?!.*\.\.)(?!\/)[A-Za-z0-9._/-]{1,200}$/;
const no = (error) => ({ ok: false, output: '', error });
const yes = (value) => ({ ok: true, output: typeof value === 'string' ? value : JSON.stringify(value) });

/** Turns one broker run (cibtool run list --json) into what the page shows. */
export function shapeRun(r) {
  const id = (x) => (x && typeof x === 'object' ? x.id ?? Object.values(x)[0] : x) ?? null;
  const [kind, w] = Object.entries(r.whence ?? {})[0] ?? ['Branch', {}];
  return {
    id: id(r.broker_run_id), adapterRunId: id(r.adapter_run_id), url: r.adapter_info_url ?? null,
    rid: r.repo_id, repo: r.repo_name ?? r.repo_alias ?? '', at: r.timestamp ?? '',
    kind: kind === 'Patch' ? 'patch' : 'branch', branch: w.name ?? null, commit: w.commit ?? null, patch: w.patch ?? null,
    revision: id(w.revision), who: w.who ?? null,
    state: r.state ?? 'triggered', result: typeof r.result === 'string' ? r.result.toLowerCase() : r.result ? Object.keys(r.result)[0].toLowerCase() : null,
    job: id(r.job_id), timedOut: r.timed_out === true,
  };
}

/** The run log of the native adapter is an HTML page; the app shows it as text. */
export function logText(html) {
  return html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h[1-6]|li|tr|pre|table)>/gi, '\n')
    .replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n').trim();
}

/** Reads job records (xyz.radworks.job) out of `rad-job list` JSON: each run's status, for one commit or all. */
export function jobsFrom(text, sha) {
  let j; try { j = JSON.parse(text); } catch { return []; }
  const found = [];
  const status = (st) => { const s = JSON.stringify(st ?? ''); return /Succeeded/i.test(s) ? 'passed' : /Failed/i.test(s) ? 'failed' : 'running'; };
  for (const job of Array.isArray(j?.jobs) ? j.jobs : Array.isArray(j) ? j : [j]) {
    const oid = job?.oid ?? job?.commit ?? null;
    if (!oid || (sha && oid !== sha)) continue;
    const nodes = Array.isArray(job.runs) ? job.runs : Object.entries(job.runs ?? {}).map(([node_id, runs]) => ({ node_id, runs: Object.entries(runs ?? {}).map(([run_id, r]) => ({ run_id, ...r })) }));
    for (const n of nodes) for (const r of n.runs ?? []) found.push({ commit: oid, node: n.node_id ?? n.node ?? '', run: r.run_id ?? r.uuid ?? '', status: status(r.status), log: typeof r.log === 'string' ? r.log : null });
  }
  return found;
}

const NID = /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;

export function createCi({ dir = process.env.CI_DIR ?? join(process.env.RAD_HOME ?? join(homedir(), '.radicle'), 'ci'), run = runTool, spawn = nodeSpawn,
  bins = { cib: process.env.CIB_BIN ?? 'cib', cibtool: process.env.CIBTOOL_BIN ?? 'cibtool', native: process.env.NATIVE_CI_BIN ?? 'radicle-native-ci', rad: process.env.RAD_BIN ?? 'rad', radJob: process.env.RAD_JOB_BIN ?? 'rad-job' },
  httpd = process.env.RADICLE_HTTPD ?? 'http://127.0.0.1:8081', fetchFn = fetch, logBase = process.env.CI_LOG_URL ?? `http://127.0.0.1:${process.env.PORT ?? 8080}/ci-logs` } = {}) {
  const file = (name) => join(dir, name);
  const db = file('broker.db');
  let child = null;
  let since = 0;
  let lastExit = null;
  let restarts = 0;
  let stopping = false;

  async function load() {
    try { return JSON.parse(await readFile(file('settings.json'), 'utf8')); } catch { return { enabled: false, settings: defaults(dir) }; }
  }
  async function writeSafe(name, text) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const tmp = file(`${name}.${process.pid}.tmp`);
    await writeFile(tmp, text, { mode: 0o600 });
    await chmod(tmp, 0o600).catch(() => {});
    await rename(tmp, file(name));
  }
  /** Writes broker.yaml and native.yaml from the settings. The broker reads them back before they replace the old ones. */
  async function writeConfig(settings) {
    await mkdir(file('reports'), { recursive: true });
    await mkdir(file('native'), { recursive: true });
    await writeSafe('native.yaml', `state: ${JSON.stringify(file('native'))}\nlog: ${JSON.stringify(file('native.log'))}\nbase_url: ${JSON.stringify(logBase)}\n`);
    const yaml = toYaml(settings, dir);
    const tmp = file('broker.check.yaml');
    await writeFile(tmp, yaml, { mode: 0o600 });
    const checked = await run(bins.cib, ['--config', tmp, 'config'], undefined, undefined, 20_000);
    await rm(tmp, { force: true });
    // Without cib on this host the file is still written, so it is ready once the broker is installed.
    if (!checked.ok && !/not installed/.test(checked.error ?? '')) return no(`The broker did not accept these settings: ${checked.error}`);
    const before = await readFile(file('broker.yaml'), 'utf8').catch(() => null);
    if (before !== null) await writeSafe('broker.yaml.bak', before);
    await writeSafe('broker.yaml', yaml);
    return { ok: true, output: '' };
  }

  async function versions() {
    const v = async (cmd, args = ['--version']) => { const r = await run(cmd, args, undefined, undefined, 10_000); return r.ok ? r.output.trim().split('\n')[0] : null; };
    const [cib, cibtool, native] = await Promise.all([v(bins.cib), v(bins.cibtool), v(bins.native)]);
    return { cib, cibtool, native };
  }

  function launch() {
    if (child) return;
    stopping = false;
    const log = createWriteStream(file('broker.log'), { flags: 'a', mode: 0o600 });
    let c;
    try { c = spawn(bins.cib, ['--config', file('broker.yaml'), 'process-events'], { env: { ...process.env, NO_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { lastExit = { code: null, error: String(e), at: Date.now() }; return; }
    child = c;
    since = Date.now();
    c.stdout?.pipe(log, { end: false });
    c.stderr?.pipe(log, { end: false });
    c.on('error', (e) => { lastExit = { code: null, error: e.code === 'ENOENT' ? 'radicle-ci-broker (cib) is not installed on this host.' : e.message, at: Date.now() }; });
    c.on('exit', (code, signal) => {
      child = null;
      log.end();
      lastExit = { code, signal, error: lastExit?.at > since ? lastExit.error : undefined, at: Date.now() };
      // A broker that stops by itself is started again a few times, then left off with the reason shown.
      if (!stopping && restarts < 5) { restarts += 1; setTimeout(() => load().then((s) => { if (s.enabled && !child) launch(); }), 10_000 * restarts).unref?.(); }
    });
  }

  async function stopBroker() {
    stopping = true;
    if (!child) return;
    const c = child;
    // The broker finishes the current event when asked through its own queue; a hard stop follows if it does not.
    await run(bins.cibtool, ['--db', db, 'event', 'shutdown'], undefined, undefined, 15_000);
    const gone = await new Promise((done) => { const t = setTimeout(() => done(false), 15_000); c.once('exit', () => { clearTimeout(t); done(true); }); });
    if (!gone && child === c) { c.kill('SIGTERM'); setTimeout(() => { if (child === c) c.kill('SIGKILL'); }, 5000).unref?.(); }
  }

  async function status() {
    const saved = await load();
    const [v, queue] = await Promise.all([versions(), run(bins.cibtool, ['--db', db, 'event', 'count'], undefined, undefined, 10_000)]);
    return {
      installed: !!(v.cib && v.cibtool), versions: v, enabled: saved.enabled === true, running: !!child, pid: child?.pid ?? null, since: child ? since : null,
      lastExit, queue: queue.ok ? Number(queue.output.trim()) || 0 : null, dir, config: file('broker.yaml'),
      settings: redact(saved.settings), triggers: saved.settings.triggers.map((t) => ({ adapter: t.adapter, words: t.filters.map(describe).join('; or ') })),
    };
  }

  async function runs() {
    const r = await run(bins.cibtool, ['--db', db, 'run', 'list', '--json'], undefined, undefined, 30_000);
    if (!r.ok) return r;
    let list; try { list = JSON.parse(r.output || '[]'); } catch { return no('The broker answered with something that is not a list of runs.'); }
    return yes(list.map(shapeRun).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 500));
  }

  async function runLog(op) {
    if (!RUN_ID.test(op.id ?? '')) return no('That is not a run id.');
    const all = JSON.parse((await runs()).output || '[]');
    const one = Array.isArray(all) ? all.find((x) => x.id === op.id || x.adapterRunId === op.id) : null;
    if (!one) return no('There is no run with that id.');
    const native = resolve(file('native'));
    const path = resolve(native, String(one.adapterRunId ?? ''), 'log.html');
    if (!one.adapterRunId || !RUN_ID.test(one.adapterRunId) || !path.startsWith(native + sep)) return yes({ run: one, log: '', note: 'This run has no log from the native adapter.' });
    const html = await readFile(path, 'utf8').catch(() => null);
    if (html === null) return yes({ run: one, log: '', note: 'The adapter has not written a log for this run yet.' });
    return yes({ run: one, log: logText(html).slice(-200_000) });
  }

  async function trigger(op) {
    if (!RID.test(op.rid ?? '')) return no('That is not a repository id.');
    // cibtool finds the repository by its name, so the name is looked up from the id.
    const name = await repoName(op.rid);
    if (!name) return no('This node does not have that repository, or its name could not be read.');
    const args = ['--db', db, 'trigger', '--repo', name];
    // cibtool names this node as the one that pushed, and the usual trigger runs only for a
    // delegate's push. Run again is asked by a person here, so it is sent as from the repository's
    // first delegate, or from the node given.
    const node = NID.test(op.node ?? '') ? op.node : await firstDelegate(op.rid);
    if (node) args.push('--node', node);
    if (op.patch !== undefined) {
      if (!OID.test(op.patch)) return no('That is not a patch id.');
      args.push('--patch', op.patch);
    } else {
      if (!OID.test(op.commit ?? '')) return no('Give the full commit id to run again.');
      if (op.branch !== undefined && !REF.test(op.branch)) return no('That is not a branch name.');
      args.push('--ref', op.branch ?? 'main', '--commit', op.commit);
    }
    const r = await run(bins.cibtool, args, dir, undefined, 30_000);
    return r.ok ? { ok: true, output: child ? 'The run is in the queue.' : 'The run is in the queue. Switch the broker on to start it.' } : r;
  }

  async function firstDelegate(rid) {
    const r = await run(bins.rad, ['inspect', rid, '--delegates'], undefined, undefined, 20_000);
    const m = /did:key:(z6Mk[1-9A-HJ-NP-Za-km-z]{20,60})/.exec(r.output ?? '');
    return r.ok && m ? m[1] : null;
  }

  async function repoName(rid) {
    const r = await run(bins.rad, ['inspect', rid, '--payload'], undefined, undefined, 20_000);
    let name = null;
    try { const p = JSON.parse(r.output); name = p['xyz.radicle.project']?.name ?? p.name ?? null; } catch { /* not JSON */ }
    return typeof name === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(name) ? name : null;
  }

  async function job(op) {
    // With no commit, every job of the repository comes back, each with its commit, so a list of
    // commits needs one question only.
    if (!RID.test(op.rid ?? '') || (op.sha !== undefined && !OID.test(op.sha))) return no('That action is not allowed.');
    const local = JSON.parse((await runs()).output || '[]');
    const here = Array.isArray(local) ? local.filter((x) => x.rid === op.rid && (!op.sha || x.commit === op.sha)).map((x) => ({ commit: x.commit, node: 'this host', run: x.id, status: x.state !== 'finished' ? 'running' : x.result === 'success' ? 'passed' : 'failed', log: x.url })) : [];
    // radicle-httpd may offer the job records; if it does not, rad reads them from storage.
    if (op.sha) try {
      const r = await fetchFn(`${httpd}/api/v1/repos/${encodeURIComponent(op.rid)}/jobs/${op.sha}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
      if (r.ok) { const body = await r.json(); return yes({ source: 'httpd', jobs: [...here, ...jobsFrom(JSON.stringify(body), op.sha)] }); }
    } catch { /* fall through to rad */ }
    // Every node's runs, read from the job records in this node's copy of the repository.
    const list = await run(bins.radJob, ['--repository', op.rid, 'list'], undefined, undefined, 30_000);
    const theirs = list.ok ? jobsFrom(list.output, op.sha).filter((x) => !here.some((h) => h.run === x.run)) : [];
    return yes({ source: list.ok ? 'job records' : 'this host only', jobs: [...here, ...theirs] });
  }

  async function save(op) {
    const saved = await load();
    const next = keepSecrets(op.settings ?? {}, saved.settings);
    const e = checkSettings(next);
    if (e) return no(e);
    const w = await writeConfig(next);
    if (!w.ok) return w;
    await writeSafe('settings.json', JSON.stringify({ ...saved, settings: next }, null, 2));
    // A running broker reads its settings only when it starts.
    if (child) { await stopBroker(); restarts = 0; launch(); }
    return yes({ saved: true, restarted: !!child });
  }

  async function setOn(on) {
    const saved = await load();
    await writeSafe('settings.json', JSON.stringify({ ...saved, enabled: on }, null, 2));
    if (!on) { await stopBroker(); return yes({ running: false }); }
    const v = await versions();
    if (!v.cib) return no('radicle-ci-broker (cib) is not installed on this host. The Docker host and the appliance have it.');
    const w = await writeConfig(saved.settings);
    if (!w.ok) return w;
    restarts = 0;
    launch();
    await new Promise((r) => setTimeout(r, 1500));
    return child ? yes({ running: true }) : no(lastExit?.error ?? 'The broker stopped right after it started. Its log is in broker.log.');
  }

  async function brokerLog(op) {
    const n = Math.min(Math.max(Number(op.lines) || 200, 10), 2000);
    const text = await readFile(file('broker.log'), 'utf8').catch(() => '');
    return yes(text.split('\n').slice(-n - 1).join('\n'));
  }

  async function stopRun(op) {
    if (!RUN_ID.test(op.id ?? '')) return no('That is not a run id.');
    return run(bins.cibtool, ['--db', db, 'event', 'terminate', op.id], undefined, undefined, 15_000);
  }

  return {
    /** Starts the broker when it was on before the host stopped. */
    async resume() { const s = await load(); if (s.enabled) { const v = await versions(); if (v.cib && (await writeConfig(s.settings)).ok) launch(); } },
    stop: stopBroker,
    running: () => !!child,
    async action(op) {
      switch (op.op) {
        case 'ci-status': return yes(await status());
        case 'ci-runs': return runs();
        case 'ci-run': return runLog(op);
        case 'ci-trigger': return trigger(op);
        case 'ci-job': return job(op);
        case 'ci-save': return save(op);
        case 'ci-on': return setOn(op.on === true);
        case 'ci-log': return brokerLog(op);
        case 'ci-stop-run': return stopRun(op);
        case 'ci-defaults': return yes(redact(defaults(dir)));
        default: return no('That action is not allowed.');
      }
    },
    /** A run log file for /ci-logs/<run>/log.html, or null. */
    async logFile(runId) {
      if (!RUN_ID.test(runId ?? '')) return null;
      const native = resolve(file('native'));
      const path = resolve(native, runId, 'log.html');
      if (!path.startsWith(native + sep)) return null;
      return (await stat(path).then((s) => s.isFile(), () => false)) ? readFile(path) : null;
    },
  };
}

let ci = null;
/** The one broker manager of this host. */
export const hostCi = () => (ci ??= createCi());
