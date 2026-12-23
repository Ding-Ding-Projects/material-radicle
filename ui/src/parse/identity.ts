// The repository identity document, its history and its list of proposed revisions.
import { boxRow, lines, stripAnsi } from './table';

export interface IdentityDoc {
  name: string; description: string; defaultBranch: string; delegates: string[]; threshold: number;
  visibility: 'public' | 'private'; allow: string[]; otherPayloads: string[];
}

export function parseIdentityDoc(output: string): IdentityDoc | null {
  let v: any;
  try { v = JSON.parse(stripAnsi(output)); } catch { return null; }
  if (!v || typeof v !== 'object' || !Array.isArray(v.delegates)) return null;
  const project = v.payload?.['xyz.radicle.project'] ?? {};
  return {
    name: String(project.name ?? ''), description: String(project.description ?? ''), defaultBranch: String(project.defaultBranch ?? ''),
    delegates: v.delegates.map(String), threshold: Number(v.threshold ?? 1),
    visibility: v.visibility?.type === 'private' ? 'private' : 'public', allow: (v.visibility?.allow ?? []).map(String),
    otherPayloads: Object.keys(v.payload ?? {}).filter((k) => k !== 'xyz.radicle.project'),
  };
}

export interface HistoryEntry { commit: string; date: string; title: string; doc: IdentityDoc | null }

export function parseHistory(output: string): HistoryEntry[] {
  return stripAnsi(output).split(/^commit\s+/m).slice(1).map((chunk) => {
    const brace = chunk.indexOf('{');
    const head = (brace < 0 ? chunk : chunk.slice(0, brace)).split('\n').map((l) => l.trim()).filter(Boolean);
    const json = brace < 0 ? '' : chunk.slice(brace, chunk.lastIndexOf('}') + 1);
    return {
      commit: head[0]?.split(/\s/)[0] ?? '',
      date: head.find((l) => /^date\s/i.test(l))?.replace(/^date\s+/i, '') ?? '',
      title: head.slice(1).find((l) => !/^(blob|date)\s/i.test(l)) ?? '',
      doc: parseIdentityDoc(json),
    };
  });
}

export interface Proposal { id: string; status: string; summary: string; detail: string }

export function parseProposals(output: string): Proposal[] {
  const out: Proposal[] = [];
  for (const line of lines(output)) {
    const row = boxRow(line);
    // "● <id>  <title and author>  <status>  <created and parent>"
    const m = row && /^(?:\S\s+)?([0-9a-f]{7,64})\s+(.*?)\s+(active|accepted|rejected|stale|redacted)\s+(.*)$/.exec(row);
    if (m) out.push({ id: m[1], summary: m[2].replace(/\s{2,}/g, ' · '), status: m[3], detail: m[4].replace(/\s{2,}/g, ' · ') });
  }
  return out;
}
