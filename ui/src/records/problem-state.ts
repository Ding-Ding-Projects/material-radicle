// Collects grouped, plain problem counts for the optional private log. No messages, no paths.
import { jobs, Job } from '../jobs';
import { redraw } from './redraw';
import pkg from '../../../desktop/package.json';

export interface Diagnostic { category: string; code: string; count: number; first: string; last: string; version: string }
export interface ProblemStatus {
  signedIn: boolean; login?: string; repo?: string; private?: boolean; enabled: boolean; paused?: string;
  queued: number; lastSent?: string; signingIn?: { code: string; url: string } | null;
}
export interface DesktopProblems {
  status(): Promise<ProblemStatus>;
  signIn(): Promise<{ ok: boolean; error?: string }>;
  cancelSignIn(): Promise<void>;
  setRepo(name: string, create: boolean): Promise<{ ok: boolean; error?: string }>;
  setEnabled(on: boolean): Promise<{ ok: boolean; error?: string }>;
  add(items: Diagnostic[]): Promise<void>;
  send(): Promise<{ ok: boolean; error?: string }>;
  clear(): Promise<void>;
}
export const desktopProblems = (): DesktopProblems | undefined => (globalThis as any).materialRadicle?.problems;

/** Keeps only a category and a short operation name, so nothing a person typed can travel. */
export function diagnosticsFrom(list: Job[], version = pkg.version): Diagnostic[] {
  const groups = new Map<string, Diagnostic>();
  for (const j of list) {
    if (j.state !== 'failed') continue;
    const category = j.kind === 'Action' ? 'action' : 'load';
    const code = category === 'action' && /^[a-z][a-z-]{1,40}$/.test(j.title) ? j.title : category;
    const when = new Date(j.ended ?? j.started).toISOString();
    const g = groups.get(`${category}/${code}`);
    if (!g) groups.set(`${category}/${code}`, { category, code, count: 1, first: when, last: when, version });
    else { g.count++; if (when < g.first) g.first = when; if (when > g.last) g.last = when; }
  }
  return [...groups.values()];
}

export const problems: { status?: ProblemStatus; error?: string } = {};
export async function refreshProblems(): Promise<void> {
  const d = desktopProblems();
  if (!d) return;
  problems.status = await d.status();
  redraw();
}

let started = false;
const seen = new Set<number>();
export function startProblemLog(): void {
  const d = desktopProblems();
  if (!d || started) return;
  started = true;
  void refreshProblems();
  jobs.subscribe(() => {
    if (!problems.status?.enabled) return;
    const fresh = jobs.all().filter((j) => j.state === 'failed' && !seen.has(j.id));
    for (const j of fresh) seen.add(j.id);
    if (fresh.length) void d.add(diagnosticsFrom(fresh));
  });
}
