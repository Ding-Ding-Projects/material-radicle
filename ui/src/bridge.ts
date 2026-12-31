// Actions that change things (open an issue, comment, seed a repository, review a patch) need a
// Radicle identity on the machine. The desktop app and the Docker host run the `rad` command line
// tool for these. In a plain browser with no host, the controls say why they are unavailable.
import { phone } from './phone';
import { reported } from './motion/events';
import { hostMessage } from './words';
import { reportAnswer } from './personal/drumroll';
import { jobs } from './jobs';
import { offerNext } from './momentum';
import { apiBase, isDemo, setRemoteBase } from './api';
import { csrfToken, hostStatus } from './auth';

export type BridgeOp =
  | { op: 'status' }
  | { op: 'self' }
  | { op: 'inbox' }
  | { op: 'issue-open'; rid: string; title: string; description: string; labels?: string[] }
  | { op: 'issue-comment'; rid: string; id: string; body: string; replyTo?: string }
  | { op: 'issue-state'; rid: string; id: string; state: 'open' | 'closed'; reason?: 'solved' }
  | { op: 'issue-react'; rid: string; id: string; comment: string; emoji: string }
  // --- Repository pages: patches ---
  | { op: 'patch-comment'; rid: string; id: string; body: string; revision?: string; replyTo?: string; edit?: string }
  | { op: 'patch-comment-react'; rid: string; id: string; revision: string; comment: string; emoji: string; undo?: boolean }
  | { op: 'patch-comment-redact'; rid: string; id: string; revision: string; comment: string }
  | { op: 'patch-review'; rid: string; id: string; revision?: string; verdict: 'accept' | 'reject'; summary: string }
  | { op: 'patch-merge'; rid: string; id: string; revision: string; oid: string; branch: string }
  // --- end of repository pages ---
  | { op: 'seed'; rid: string; scope?: 'all' | 'followed' }
  | { op: 'unseed'; rid: string }
  | { op: 'follow'; nid: string; alias?: string }
  | { op: 'unfollow'; nid: string }
  | { op: 'clone'; rid: string; dir?: string }
  | { op: 'node-start' }
  | { op: 'node-stop' }
  | { op: 'node-restart' }
  | { op: 'node-connect'; address: string }
  // People pages: inbox, policies, configuration and repository identity.
  | { op: 'inbox-show' | 'inbox-clear' | 'seed-list' | 'follow-list' | 'seed-policy' | 'config-set' | 'id-show' | 'id-accept' | 'id-reject' | 'id-redact' | 'id-edit' | 'id-update'; [k: string]: unknown }
  | { op: `ext-${string}`; [k: string]: unknown }
  | { op: `api-${string}` | `ollama-${string}` | `gh-sync-${string}`; [k: string]: unknown }
  // Radicle CI: the broker beside the node, its runs and settings, and job status of commits.
  | { op: `ci-${string}` | `mc-${string}`; [k: string]: unknown }
  | { op: `storage-${string}` | `upload-${string}`; [k: string]: unknown }
  | { op: `git-${string}` | `lfs-${string}`; dir?: string; [k: string]: unknown }
  | { op: 'issue-label' | 'issue-assign' | 'issue-edit' | 'issue-delete' | 'patch-archive' | 'patch-ready' | 'patch-label' | 'patch-checkout' | 'sync' | 'sync-status' | 'node-routing' | 'node-sessions' | 'node-logs' | 'node-inventory' | 'node-config' | 'inspect' | 'config' | 'path' | 'ls' | 'id-list' | 'block' | 'clean' | 'fork' | 'publish' | 'node-events' | 'cob-list' | 'patch-edit' | 'patch-redact' | 'patch-assign' | 'patch-delete' | 'issue-comment-edit' | 'clone' | 'auth' | 'watch' | 'seeding-default' | 'seeding-scope' | 'copies' | 'copies-retry' | 'copies-stop' | 'copies-auto' | 'copies-leave-out'; [k: string]: unknown };

export interface BridgeResult { ok: boolean; output: string; error?: string; errorZh?: string; changed?: boolean }

/** What the current host can do. Each tool is reported on its own: Git works without rad. */
export interface Capabilities {
  git: boolean;
  rad: boolean;
  docker: boolean;
  version?: string;
  /** Desktop only: the address of the remote host in use, if one is selected. */
  hostUrl?: string;
  /** Why nothing can run, when the reason is more specific than "no tool". */
  state?: 'ready' | 'signed-out' | 'no-host';
  /** Desktop only: the host is too old to make a new repository. */
  outdated?: boolean;
  /** The host is so old that it cannot make new repositories. */
  noRepos?: boolean;
  level?: number;
}

interface DesktopBridge { run(op: BridgeOp): Promise<BridgeResult>; capabilities(): Promise<Capabilities> }

function desktop(): DesktopBridge | undefined {
  return (globalThis as any).materialRadicle?.bridge as DesktopBridge | undefined;
}

const NONE: Capabilities = { git: false, rad: false, docker: false, state: 'no-host' };
let current: Capabilities = NONE;
let pending: Promise<Capabilities> | null = null;
let generation = 0;
const watchers = new Set<() => void>();

/** Whether rad actions can run right now. Views read this each time they draw. */
export function canAct(): boolean { return current.rad; }
/** Whether Git actions can run right now. Git does not need rad. */
export function canGit(): boolean { return current.git; }
export function capabilities(): Capabilities { return current; }
/** Whether the host has answered since the page opened. */
export const checked = (): boolean => current !== NONE;
/** Runs when what the host can do changes, so the page can redraw. */
export function onAvailability(fn: () => void): void { watchers.add(fn); }

const WHY_RAD_DEFAULT = 'This needs a Radicle identity on the machine. Use the desktop app or the Docker host, or set up Radicle on the server from the Home page.';
const WHY_RAD_DESKTOP = 'Radicle is not set up on this computer yet.';
const WHY_GIT_DEFAULT = 'This needs Git on the machine that runs the actions. Use the desktop app with Git installed, or the Docker host.';
export const WHY_OUTDATED = 'Your Radicle host needs an update before it can make new repositories.';
const WHY_NO_HOST = 'This phone has not reached your host. Open the Hosts page.';
const WHY_SIGNED_OUT = 'Sign in to this host to use this. Open the Account page.';

/** Why rad actions are unavailable. A live binding: importers always see the current reason. */
export let WHY_NO_BRIDGE = WHY_RAD_DEFAULT;
/** Why Git actions are unavailable. */
export let WHY_NO_GIT = WHY_GIT_DEFAULT;

function apply(next: Capabilities): void {
  const changed = next.git !== current.git || next.rad !== current.rad || next.docker !== current.docker || next.state !== current.state || next.outdated !== current.outdated;
  current = next;
  WHY_NO_BRIDGE = next.state === 'signed-out' ? WHY_SIGNED_OUT : phone() && next.state === 'no-host' ? WHY_NO_HOST : desktop() ? WHY_RAD_DESKTOP : WHY_RAD_DEFAULT;
  WHY_NO_GIT = next.state === 'signed-out' ? WHY_SIGNED_OUT : phone() && next.state === 'no-host' ? WHY_NO_HOST : WHY_GIT_DEFAULT;
  if (changed) for (const w of watchers) w();
}

async function detect(): Promise<Capabilities> {
  if (isDemo()) return { git: true, rad: true, docker: false, state: 'ready' }; // demo answers come from demo-bridge.ts and change nothing
  const d = desktop();
  if (d) {
    const c = { ...NONE, state: 'ready' as const, ...(await d.capabilities()) };
    setRemoteBase(c.hostUrl ?? null);
    return c;
  }
  try {
    // Signed out means nothing can run. A host without sign-in answers null and is probed directly.
    const host = await hostStatus().catch(() => null);
    if (host && !host.signedIn) return { ...NONE, state: 'signed-out' };
    const r = await fetch(`${apiBase()}/bridge/status`, { headers: { 'content-type': 'application/json' } });
    if (r.status === 401) return { ...NONE, state: 'signed-out' };
    if (!r.ok) return NONE;
    const b = (await r.json()) as { git?: boolean; rad?: boolean; ok?: boolean; version?: string };
    return { git: Boolean(b.git), rad: Boolean(b.rad ?? b.ok), docker: false, version: b.version, state: 'ready' };
  } catch {
    return NONE;
  }
}

export function bridgeCapabilities(): Promise<Capabilities> {
  if (!pending) {
    const mine = ++generation;
    pending = detect().catch(() => NONE).then((c) => { if (mine === generation) apply(c); return c; });
  }
  return pending;
}

/** Whether rad actions can run, once the host has answered. */
export function bridgeAvailable(): Promise<boolean> {
  return bridgeCapabilities().then((c) => c.rad);
}

export function resetBridgeCache(): void { pending = null; void bridgeCapabilities(); }

/** Runs one action on the web host, with the session cookie and the CSRF token. */
async function runOnHost(op: BridgeOp): Promise<BridgeResult> {
  if (!csrfToken()) await hostStatus().catch(() => null);
  const post = () => fetch(`${apiBase()}/bridge/run`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken() }, body: JSON.stringify(op) });
  let res = await post();
  // Refused before anything ran: the token may be from before a new sign-in in another tab.
  if (res.status === 403) { await hostStatus().catch(() => null); res = await post(); }
  if (res.status === 401) resetBridgeCache();
  return (await res.json()) as BridgeResult;
}

/**
 * A host refuses an action it does not know with "That action is not allowed.". When the app talks
 * to a host (not to this computer), that almost always means the host runs an older Material
 * Radicle than the app, so say that and how to update it, instead of a dead end.
 */
export const WHY_HOST_OLDER = 'This host runs an older Material Radicle than this app, so it does not know this action yet. Update the host: in Material Radicle Deploy open Deployments and choose Update, or pull the newest image. Nothing was changed.';
function explain(r: BridgeResult, remote: boolean): BridgeResult {
  const unknown = r.error === 'That action is not allowed.' || (r.error === 'That Git action is not allowed.' && current.outdated);
  return remote && !r.ok && unknown ? { ...r, error: WHY_HOST_OLDER, hostOlder: true } as BridgeResult : r;
}
const remoteHost = (): boolean => !desktop() || Boolean(current.hostUrl);

/** Like runBridge, for questions asked again and again: no job is listed and nothing is suggested. */
export async function askBridge(op: BridgeOp): Promise<BridgeResult> {
  if (isDemo()) return (await import('./demo-bridge')).answerDemo(op);
  const d = desktop();
  return explain(await (d ? d.run(op) : runOnHost(op)), remoteHost());
}

export async function runBridge(op: BridgeOp): Promise<BridgeResult> {
  const job = jobs.start('Action', op.op, ['Asked the host']);
  try {
    let r: BridgeResult;
    const d = desktop();
    if (isDemo()) r = (await import('./demo-bridge')).answerDemo(op);
    else if (d) r = await d.run(op);
    else r = await runOnHost(op);
    r = explain(r, !isDemo() && remoteHost());
    if (!r.ok && r.error) r = { ...r, error: hostMessage(r.error) };
    if (r.ok) { jobs.finish(job); offerNext(op); }
    else jobs.fail(job, r.error ?? r.output);
    // The demo pretends that everything it is asked really happens.
    reported(op.op, r.ok, isDemo() || r.changed);
    reportAnswer(r.ok, `${r.error ?? ''}\n${r.output ?? ''}`, op.op);
    return r;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    jobs.fail(job, msg);
    reported(op.op, false);
    return { ok: false, output: '', error: msg };
  }
}
