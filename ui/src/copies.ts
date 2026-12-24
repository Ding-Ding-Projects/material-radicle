// The one store of who holds a copy. Home, the repository list, the repository page and the
// questions all read it, so they cannot disagree. The host is asked every few seconds while the
// page is visible; nothing is asked while it is hidden.
import { askBridge, canAct, capabilities } from './bridge';
import { apiBase, isDemo } from './api';
import { redraw } from './load';
import { notifications } from './notifications';
import { toast } from './ui';
import { tf } from './i18n';
import { jobs } from './jobs';
import './views/copies/demo';

export type NodeState = 'waiting' | 'eating' | 'done' | 'stalled' | 'old' | 'refused';
export interface CopyNode {
  nid: string; name: string; state: NodeState; online: boolean; lastSeen: number | null;
  version: string | null; sent: number | null; confirmedAt: number | null;
  retry: { try: number; at: number | null; stopped: boolean; running: boolean } | null;
}
export interface CopyRepo { rid: string; name: string; known: boolean; private: boolean; mine: boolean; leftOut: boolean; version: string | null; since: number | null; nodes: CopyNode[]; unpushed?: string[] }
export interface HostJob { id: number; op: string; rid: string | null; since: number }
export interface Picture { node: 'running' | 'unreachable'; checkedAt: number; auto: boolean; repos: CopyRepo[]; jobs: HostJob[] }

export type Status = 'only' | 'copying' | 'on' | 'older' | 'unknown';
/** The nodes a copy is waited for. A node that may not have it is listed but not counted. */
export const waitedFor = (r: CopyRepo): CopyNode[] => r.nodes.filter((n) => n.state !== 'refused');
export const doneCount = (r: CopyRepo): number => r.nodes.filter((n) => n.state === 'done').length;

export function statusOf(r: CopyRepo): Status {
  if (!r.known || (!r.mine && !r.version)) return 'unknown';
  if (waitedFor(r).some((n) => n.state === 'eating' || n.state === 'waiting')) return 'copying';
  if (doneCount(r)) return 'on';
  return r.nodes.some((n) => n.version) ? 'older' : 'only';
}
/** Safe to lose this computer for now: another node has the newest version and is online. */
export const safe = (r: CopyRepo): boolean => r.known && r.nodes.some((n) => n.state === 'done' && n.online);

export interface Blocker { kind: 'only' | 'copying' | 'older' | 'offline' | 'unknown' | 'unpushed' | 'job'; repo?: CopyRepo; job?: HostJob }
export function switchOff(p: Picture): { answer: 'yes' | 'no' | 'unknown'; blockers: Blocker[]; owned: CopyRepo[]; leftOut: CopyRepo[] } {
  // A repository that cannot be read may be yours, so it counts until it is known not to be.
  const mine = p.repos.filter((r) => r.mine || !r.known);
  const owned = mine.filter((r) => !r.leftOut);
  const leftOut = mine.filter((r) => r.leftOut);
  if (p.node !== 'running') return { answer: 'unknown', blockers: [], owned, leftOut };
  // A node that is saving a copy right now is a running job, also when another node already has it.
  const eating = (r: CopyRepo) => r.nodes.some((n) => n.state === 'eating');
  const blockers: Blocker[] = owned.filter((r) => !safe(r) || eating(r)).map((repo) => {
    const s = eating(repo) ? 'copying' : statusOf(repo);
    return { repo, kind: s === 'on' ? 'offline' : s };
  });
  blockers.push(...owned.filter((r) => r.unpushed?.length).map((repo) => ({ kind: 'unpushed' as const, repo })));
  blockers.push(...p.jobs.map((job) => ({ kind: 'job' as const, job })));
  return { answer: blockers.length ? 'no' : 'yes', blockers, owned, leftOut };
}

/** Whether the host is another computer than the one showing this page. */
export function remoteHost(address = apiBase() || capabilities().hostUrl || location.href): boolean {
  try {
    const host = new URL(address, location.href).hostname;
    return !!host && !['localhost', '127.0.0.1', '[::1]', '::1'].includes(host) && !host.endsWith('.localhost');
  } catch { return false; }
}

let picture: Picture | null = null;
let lastGood: Picture | null = null;
let shown = 0;
let asked = 0;
let asking = false;
let signature = '';
let timer: ReturnType<typeof setInterval> | undefined;

/** An answer older than this is shown as old, also when the host simply stopped answering. */
export const STALE = 20_000;
let received = 0;
let wasStale = false;
const stale = () => picture?.node === 'running' && Date.now() - received > STALE;

/** The current picture for a view. Asking also says that someone is looking. */
export function copies(): Picture | null {
  shown = Date.now();
  if (!asked) void refreshCopies();
  return picture && stale() ? { ...picture, node: 'unreachable' } : picture;
}
export const repoCopies = (rid: string): CopyRepo | undefined => copies()?.repos.find((r) => r.rid === rid);

const TOLD = 'material-radicle.copies.told.v1';
/** Says once per repository that a first other node has the newest version. */
function tellFirstCopy(p: Picture): void {
  let told: string[] = [];
  try { told = JSON.parse(localStorage.getItem(TOLD) ?? '[]'); } catch { /* start again */ }
  for (const r of p.repos) {
    const node = r.mine ? r.nodes.find((n) => n.state === 'done') : undefined;
    if (!node || told.includes(r.rid)) continue;
    told.push(r.rid);
    const message = tf('copies.told', { repo: r.name, node: node.name });
    toast(message, { timeout: 12000 });
    notifications.add({ source: 'watch', tone: 'info', title: message, href: `#/repo/${encodeURIComponent(r.rid)}/network` });
  }
  localStorage.setItem(TOLD, JSON.stringify(told.slice(-200)));
}

/** The host's times, read on this computer's clock: the two need not agree. */
function onThisClock(p: Picture, off: number): Picture {
  if (!p.checkedAt || Math.abs(off) < 2000) return p;
  const at = <T extends number | null>(t: T): T => (t ? ((t + off) as T) : t);
  return {
    ...p, checkedAt: p.checkedAt + off, jobs: p.jobs.map((j) => ({ ...j, since: at(j.since) })),
    repos: p.repos.map((r) => ({ ...r, since: at(r.since), nodes: r.nodes.map((n) => ({ ...n, lastSeen: at(n.lastSeen), confirmedAt: at(n.confirmedAt), retry: n.retry && { ...n.retry, at: at(n.retry.at) } })) })),
  };
}

/** Takes one answer from the host. An unreachable node keeps the last facts, marked as old. */
export function take(next: Picture): void {
  if (next.node === 'running') {
    received = Date.now();
    next = onThisClock(next, received - next.checkedAt);
    lastGood = next;
    if (!isDemo()) tellFirstCopy(next);
  } else if (lastGood) next = { ...lastGood, node: 'unreachable', jobs: next.jobs ?? [] };
  picture = next;
}

export async function refreshCopies(): Promise<void> {
  if (asking || !canAct()) return;
  asking = true;
  asked = Date.now();
  try {
    // A request that never returns must not stop every later one.
    const r = await Promise.race([askBridge({ op: 'copies' }), new Promise<never>((_, no) => setTimeout(() => no(new Error('No answer.')), 15_000))]);
    take(r.ok ? JSON.parse(r.output) as Picture : { node: 'unreachable', checkedAt: 0, auto: true, repos: [], jobs: [] });
  } catch {
    take({ node: 'unreachable', checkedAt: 0, auto: true, repos: [], jobs: [] });
  } finally { asking = false; }
  const next = JSON.stringify([picture?.node, picture?.auto, picture?.repos, picture?.jobs]);
  const changed = next !== signature;
  signature = next;
  if (changed || Date.now() - shown < 5000) redraw();
}

/** Sends a choice to the host, then reads the picture again. */
export async function choose(op: { op: 'copies-retry' | 'copies-stop' | 'copies-auto' | 'copies-leave-out'; [k: string]: unknown }): Promise<void> {
  const r = await askBridge(op);
  if (!r.ok) toast(r.error ?? r.output, { tone: 'error' });
  await refreshCopies();
}

/** Ask often while something that shows copies is on screen, seldom otherwise, never when hidden. */
export function startCopies(): void {
  if (timer) return;
  timer = setInterval(() => {
    if (document.hidden) return;
    const looking = Date.now() - shown < 5000;
    if (stale() !== wasStale) { wasStale = !wasStale; redraw(); }
    if (Date.now() - asked >= (looking ? 3000 : 10_000)) void refreshCopies();
    // Countdowns move every second while one is on screen.
    else if (looking && picture?.repos.some((r) => r.nodes.some((n) => n.retry?.at))) redraw();
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshCopies(); });
  // A job that ends here usually changes the answer.
  jobs.subscribe(() => { if (Date.now() - asked > 1000 && !document.hidden) void refreshCopies(); });
  void refreshCopies();
}
