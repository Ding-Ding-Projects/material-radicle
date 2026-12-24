// What the merge box says. Pure, so every condition can be tested: it never claims what it has not
// been told. A line is missing (blocks the merge), passed, or only known later.
export type LineState = 'ok' | 'missing' | 'later' | 'info';
export type LineId = 'state' | 'host' | 'clone' | 'clean' | 'maintainer' | 'reviews' | 'conflicts' | 'needed';

export interface MergeInput {
  state: string;
  merged: boolean;
  canAct: boolean;
  /** undefined while loading or when the host could not say. */
  copy: string | null | undefined;
  copyError: string;
  dirty: string[];
  /** undefined when the host could not tell who you are. */
  maintainer: boolean | undefined;
  approvals: number;
  changesRequested: number;
  threshold: number;
}
export interface MergeLine { id: LineId; state: LineState; count?: number }

export function mergeLines(i: MergeInput): MergeLine[] {
  const lines: MergeLine[] = [];
  if (i.merged) return [{ id: 'state', state: 'ok' }];
  if (i.state !== 'open') lines.push({ id: 'state', state: 'missing' });
  if (!i.canAct) lines.push({ id: 'host', state: 'missing' });
  else {
    if (i.copy === undefined) lines.push({ id: 'clone', state: 'missing' });
    else if (i.copy === null) lines.push({ id: 'clone', state: 'missing' });
    else lines.push({ id: 'clone', state: 'ok' });
    if (i.copy) lines.push(i.copyError || i.dirty.length ? { id: 'clean', state: 'missing', count: i.dirty.length } : { id: 'clean', state: 'ok' });
    lines.push({ id: 'maintainer', state: i.maintainer === undefined ? 'later' : i.maintainer ? 'ok' : 'missing' });
  }
  lines.push({ id: 'reviews', state: 'info', count: i.approvals });
  lines.push({ id: 'conflicts', state: 'later' });
  if (i.threshold > 1) lines.push({ id: 'needed', state: 'later', count: i.threshold });
  return lines;
}

export const missingCount = (lines: MergeLine[]) => lines.filter((l) => l.state === 'missing').length;

/** The last verdict of each person on the newest update. */
export function verdicts(reviews: { author: { id: string }; verdict: 'accept' | 'reject' | null; timestamp: number }[]): { approvals: number; changesRequested: number } {
  const last = new Map<string, 'accept' | 'reject'>();
  for (const r of [...reviews].sort((a, b) => a.timestamp - b.timestamp)) if (r.verdict) last.set(r.author.id, r.verdict);
  const all = [...last.values()];
  return { approvals: all.filter((v) => v === 'accept').length, changesRequested: all.filter((v) => v === 'reject').length };
}
