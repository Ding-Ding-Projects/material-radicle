// Node status, sessions, routing, inventory, and the follow and seeding policy lists.
import { boxRow, lines } from './table';

export type Running = 'running' | 'stopped' | 'unknown';

export function parseRunning(output: string): Running {
  if (/not running|is stopped|node is down/i.test(output)) return 'stopped';
  if (/node is running/i.test(output)) return 'running';
  return 'unknown';
}

export function parseStatus(output: string): { state: Running; nid: string; listening: string } {
  return {
    state: parseRunning(output),
    nid: /Node ID\s+(z6Mk[1-9A-HJ-NP-Za-km-z]+)/.exec(output)?.[1] ?? '',
    listening: /listening for inbound connections on\s+(\S+?)\.?(?:\s|$)/.exec(output)?.[1] ?? '',
  };
}

export interface Session { nid: string; address: string; state: string; direction: string; since: string }

// The symbols are the ones in the legend `rad node status` prints.
const STATES: Record<string, string> = { '✓': 'connected', '✗': 'disconnected', '!': 'attempted', '•': 'initial' };
const DIRECTIONS: Record<string, string> = { '↘': 'inbound', '↗': 'outbound' };

export function parseSessions(output: string): Session[] {
  const out: Session[] = [];
  for (const line of lines(output)) {
    const row = boxRow(line);
    const m = row && /^(z6Mk[1-9A-HJ-NP-Za-km-z…]+)\s+(?:(\S+)\s+)??([✓✗!•])(?:\s+([↘↗]))?(?:\s+(.*))?$/.exec(row);
    if (m) out.push({ nid: m[1], address: m[2] ?? '', state: STATES[m[3]], direction: m[4] ? DIRECTIONS[m[4]] : '', since: (m[5] ?? '').trim() });
  }
  return out;
}

export function parseRouting(output: string): { rid: string; nid: string }[] {
  const out: { rid: string; nid: string }[] = [];
  for (const line of lines(output)) {
    const m = /(rad:z[1-9A-HJ-NP-Za-km-z]+)\s+(z6Mk[1-9A-HJ-NP-Za-km-z]+)/.exec(line);
    if (m) out.push({ rid: m[1], nid: m[2] });
  }
  return out;
}

export function parseRids(output: string): string[] {
  return [...new Set(output.match(/rad:z[1-9A-HJ-NP-Za-km-z]{10,}/g) ?? [])];
}

export interface Policy { id: string; policy: 'allow' | 'block'; scope: '' | 'all' | 'followed'; label: string; partial: boolean }

/** One row per id. `partial` means rad shortened the id, so it cannot be used in an action. */
function parsePolicies(output: string, id: RegExp, scoped: boolean): Policy[] {
  const out: Policy[] = [];
  for (const line of lines(output)) {
    const row = boxRow(line) ?? line.trim();
    const found = id.exec(row);
    if (!found) continue;
    let rest = row.replace(found[0], ' ');
    const policy = /\b(allow|block)(?:ed)?\b/i.exec(rest);
    if (!policy) continue;
    rest = rest.replace(policy[0], ' ');
    const scope = scoped ? /\b(all|followed)\b/i.exec(rest) : null;
    if (scope) rest = rest.replace(scope[0], ' ');
    out.push({
      id: found[1], policy: policy[1].toLowerCase() as Policy['policy'], scope: (scope?.[1].toLowerCase() ?? '') as Policy['scope'],
      label: rest.replace(/\s+/g, ' ').trim(), partial: found[1].includes('…'),
    });
  }
  return out;
}

export const parseFollowPolicies = (output: string) => parsePolicies(output, /(?:did:key:)?(z6Mk[1-9A-HJ-NP-Za-km-z…]+)/, false);
export const parseSeedPolicies = (output: string) => parsePolicies(output, /(rad:z[1-9A-HJ-NP-Za-km-z…]+)/, true);
