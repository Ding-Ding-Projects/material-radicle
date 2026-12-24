// Which GitHub repositories are synced. Ordered include and leave-out rules decide first: the last
// rule that matches a repository wins, and with no matching rule it is included. A tick or untick
// by hand comes after the rules. Nothing here talks to the host, so the page and tests share it.

export interface GhRepo {
  id: string; account: string; owner: string; ownerType: 'user' | 'org'; name: string; fullName: string; description: string; language: string;
  bytes: number; stars: number; private: boolean; visibility: 'public' | 'private' | 'internal'; fork: boolean; archived: boolean; template: boolean;
  topics: string[]; pushedAt: number; defaultBranch: string; webUrl: string;
}

export type RuleKind = 'owner' | 'name' | 'topic' | 'language' | 'size' | 'visibility' | 'flag' | 'pushed';
export const RULE_KINDS: RuleKind[] = ['owner', 'name', 'topic', 'language', 'size', 'visibility', 'flag', 'pushed'];
export interface Rule { id: string; action: 'include' | 'exclude'; kind: RuleKind; value: string; regex?: boolean; cmp?: 'over' | 'under' | 'older' | 'newer' }

const DAY = 86_400_000;
const MB = 1024 * 1024;

/** A pattern typed by the owner, or null when it does not compile or is too long. */
export function pattern(text: string): RegExp | null {
  if (text.length > 200) return null;
  try { return new RegExp(text, 'i'); } catch { return null; }
}

export function matches(rule: Rule, r: GhRepo, now = Date.now()): boolean {
  const v = rule.value.trim();
  const lower = v.toLowerCase();
  switch (rule.kind) {
    case 'owner': return r.owner.toLowerCase() === lower;
    case 'name': {
      if (!v) return false;
      if (rule.regex) { const re = pattern(v); return !!re && (re.test(r.name) || re.test(r.fullName)); }
      return r.fullName.toLowerCase().includes(lower);
    }
    case 'topic': return r.topics.some((t) => t.toLowerCase() === lower);
    case 'language': return r.language.toLowerCase() === lower;
    case 'size': { const n = Number(v); if (!Number.isFinite(n)) return false; return rule.cmp === 'under' ? r.bytes < n * MB : r.bytes > n * MB; }
    case 'visibility': return lower === 'private' ? r.private : !r.private;
    case 'flag': return lower === 'fork' ? r.fork : lower === 'archived' ? r.archived : lower === 'template' ? r.template : false;
    case 'pushed': { const n = Number(v); if (!Number.isFinite(n) || !r.pushedAt) return false; const age = now - r.pushedAt; return rule.cmp === 'newer' ? age < n * DAY : age > n * DAY; }
    default: return false;
  }
}

/** What the rules say about one repository. */
export function byRules(rules: Rule[], r: GhRepo, now = Date.now()): boolean {
  let on = true;
  for (const rule of rules) if (matches(rule, r, now)) on = rule.action === 'include';
  return on;
}

export type Manual = Record<string, boolean>;
/** Whether a repository will sync: a tick by hand wins over the rules. */
export const chosen = (rules: Rule[], manual: Manual, r: GhRepo, now = Date.now()): boolean => manual[r.id] ?? byRules(rules, r, now);

/** Bulk changes. Each one returns the new hand-made ticks; `shown` is what the list shows now. */
export const bulk = {
  all: (manual: Manual, shown: GhRepo[]): Manual => ({ ...manual, ...Object.fromEntries(shown.map((r) => [r.id, true])) }),
  none: (manual: Manual, shown: GhRepo[]): Manual => ({ ...manual, ...Object.fromEntries(shown.map((r) => [r.id, false])) }),
  invert: (manual: Manual, shown: GhRepo[], isOn: (r: GhRepo) => boolean): Manual => ({ ...manual, ...Object.fromEntries(shown.map((r) => [r.id, !isOn(r)])) }),
  noForks: (manual: Manual, all: GhRepo[]): Manual => ({ ...manual, ...Object.fromEntries(all.filter((r) => r.fork).map((r) => [r.id, false])) }),
  noArchived: (manual: Manual, all: GhRepo[]): Manual => ({ ...manual, ...Object.fromEntries(all.filter((r) => r.archived).map((r) => [r.id, false])) }),
};

/** How many repositories a set of rules picks, for the live preview. */
export function preview(rules: Rule[], all: GhRepo[], now = Date.now()): { picked: number; privateCount: number; publicCount: number; left: number } {
  const picked = all.filter((r) => byRules(rules, r, now));
  const privateCount = picked.filter((r) => r.private).length;
  return { picked: picked.length, privateCount, publicCount: picked.length - privateCount, left: all.length - picked.length };
}

/** Cleans a stored rule list; anything damaged is dropped. */
export function cleanRules(raw: unknown): Rule[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 100).flatMap((x): Rule[] => {
    if (!x || typeof x !== 'object') return [];
    const o = x as Record<string, unknown>;
    if (!RULE_KINDS.includes(o.kind as RuleKind) || (o.action !== 'include' && o.action !== 'exclude')) return [];
    const cmp = ['over', 'under', 'older', 'newer'].includes(o.cmp as string) ? (o.cmp as Rule['cmp']) : undefined;
    return [{ id: typeof o.id === 'string' ? o.id.slice(0, 40) : String(Math.random()).slice(2), action: o.action, kind: o.kind as RuleKind, value: typeof o.value === 'string' ? o.value.slice(0, 200) : '', regex: o.regex === true, cmp }];
  });
}

export function humanSize(bytes: number): string {
  if (bytes >= 1024 * MB) return `${(bytes / 1024 / MB).toFixed(1)} GB`;
  if (bytes >= MB) return `${Math.round(bytes / MB)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
