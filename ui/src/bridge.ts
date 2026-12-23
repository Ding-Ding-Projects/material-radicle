// Actions that change things (open an issue, comment, seed a repository, review a patch) need a
// Radicle identity on the machine. The desktop app and the Docker host run the `rad` command line
// tool for these. In a plain browser with no host, the controls say why they are unavailable.
import { jobs } from './jobs';
import { apiBase, isDemo } from './api';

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
  | { op: 'seed'; rid: string }
  | { op: 'unseed'; rid: string }
  | { op: 'follow'; nid: string; alias?: string }
  | { op: 'unfollow'; nid: string }
  | { op: 'clone'; rid: string; dir?: string }
  | { op: 'node-start' }
  | { op: 'node-stop' }
  | { op: 'node-connect'; address: string }
  // People pages: inbox, policies, configuration and repository identity.
  | { op: 'inbox-show' | 'inbox-clear' | 'seed-list' | 'follow-list' | 'seed-policy' | 'config-set' | 'id-show' | 'id-accept' | 'id-reject' | 'id-redact' | 'id-edit' | 'id-update'; [k: string]: unknown }
  | { op: `git-${string}` | `lfs-${string}`; dir?: string; [k: string]: unknown }
  | { op: 'issue-label' | 'issue-assign' | 'issue-edit' | 'issue-delete' | 'patch-archive' | 'patch-ready' | 'patch-label' | 'patch-checkout' | 'sync' | 'sync-status' | 'node-routing' | 'node-sessions' | 'node-logs' | 'node-inventory' | 'node-config' | 'inspect' | 'config' | 'path' | 'ls' | 'id-list' | 'block' | 'clean' | 'fork' | 'publish' | 'node-events' | 'cob-list' | 'patch-edit' | 'patch-redact' | 'patch-assign' | 'patch-delete' | 'issue-comment-edit' | 'clone' | 'auth' | 'watch' | 'seeding-default' | 'seeding-scope'; [k: string]: unknown };

export interface BridgeResult { ok: boolean; output: string; error?: string }

interface DesktopBridge { run(op: BridgeOp): Promise<BridgeResult>; available(): Promise<boolean> }

function desktop(): DesktopBridge | undefined {
  return (globalThis as any).materialRadicle?.bridge as DesktopBridge | undefined;
}

let availability: Promise<boolean> | null = null;
let usable = false;
const watchers = new Set<() => void>();

/** Whether host actions can run right now. Views read this each time they draw. */
export function canAct(): boolean { return usable; }
/** Runs when the answer of canAct() changes, so the page can redraw. */
export function onAvailability(fn: () => void): void { watchers.add(fn); }

export function bridgeAvailable(): Promise<boolean> {
  availability ??= (async () => {
    if (isDemo()) return true; // demo answers come from demo-bridge.ts and change nothing
    const d = desktop();
    if (d) return d.available();
    try {
      const r = await fetch(`${apiBase()}/bridge/status`, { method: 'GET' });
      return r.ok;
    } catch {
      return false;
    }
  })().then((v) => { if (v !== usable) { usable = v; for (const w of watchers) w(); } return v; });
  return availability;
}

export function resetBridgeCache(): void { availability = null; void bridgeAvailable(); }

export const WHY_NO_BRIDGE = 'This needs a Radicle identity on the machine. Use the desktop app or the Docker host, or install the rad command line tool on the server, to make this usable.';

export async function runBridge(op: BridgeOp): Promise<BridgeResult> {
  const job = jobs.start('Action', op.op, ['Asked the host']);
  try {
    let r: BridgeResult;
    const d = desktop();
    if (isDemo()) r = (await import('./demo-bridge')).answerDemo(op);
    else if (d) r = await d.run(op);
    else {
      const res = await fetch(`${apiBase()}/bridge/run`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(op) });
      r = (await res.json()) as BridgeResult;
    }
    if (r.ok) jobs.finish(job);
    else jobs.fail(job, r.error ?? r.output);
    return r;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    jobs.fail(job, msg);
    return { ok: false, output: '', error: msg };
  }
}
