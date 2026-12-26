// Client for the radicle-httpd JSON API (v1). Responses are normalised defensively so the UI keeps
// working across small API changes. Demo mode answers from the sample records in demo.ts.
import { demo } from './demo';
import { settings } from './settings';
import { jobs } from './jobs';

export interface Author { id: string; alias?: string }
export interface RepoSummary {
  rid: string; name: string; description: string; defaultBranch: string; head: string;
  delegates: Author[]; threshold: number; visibility: string; seeding: number;
  issues: { open: number; closed: number };
  patches: { open: number; draft: number; archived: number; merged: number };
}
export interface Commit {
  id: string; summary: string; description: string; parents: string[];
  author: { name: string; email: string }; committer: { name: string; email: string; time: number };
}
export interface TreeEntry { name: string; path: string; oid: string; kind: 'tree' | 'blob' | 'submodule' }
export interface Tree { path: string; name: string; entries: TreeEntry[]; lastCommit?: Commit }
export interface Blob { path: string; name: string; binary: boolean; content: string; lastCommit?: Commit }
export interface Reaction { emoji: string; authors: string[] }
export interface Comment { id: string; author: Author; body: string; timestamp: number; replyTo?: string | null; reactions: Reaction[]; edits: number; location?: { path: string; line?: number } }
export interface Issue { id: string; title: string; author: Author; state: string; reason?: string; labels: string[]; assignees: Author[]; discussion: Comment[]; timestamp: number }
export interface Review { author: Author; verdict: 'accept' | 'reject' | null; summary: string; timestamp: number; comments: Comment[] }
export interface Revision { id: string; author: Author; description: string; base: string; oid: string; timestamp: number; discussions: Comment[]; reviews: Review[] }
export interface Patch { id: string; title: string; author: Author; state: string; labels: string[]; assignees: Author[]; revisions: Revision[]; merges: { revision: string; commit: string; timestamp: number }[]; timestamp: number }
export interface Remote { id: string; alias?: string; heads: Record<string, string>; delegate: boolean }
export interface NodeInfo { id: string; alias?: string; version?: string; apiVersion?: string; state?: string; connectAddress?: string; description?: string; externalAddresses: string[]; seedingPolicy?: string }
export interface DiffLine { type: 'addition' | 'deletion' | 'context'; line: string; old?: number; new?: number }
export interface DiffFile { path: string; state: string; hunks: { header: string; lines: DiffLine[] }[]; binary: boolean }
export interface CommitDetail { commit: Commit; files: DiffFile[]; branches: string[]; stats: { insertions: number; deletions: number; files: number } }

export class ApiError extends Error {
  constructor(message: string, public status: number, public url: string) { super(message); }
}

// Desktop only: while a remote host is selected, the desktop main process holds its session and
// makes the requests. The page never sees the password or the session.
interface DesktopHostApi { api(path: string): Promise<{ status: number; body: any; url: string } | null> }
let remoteBase: string | null = null;
/** Looking around a public Radicle server, read only, without a host of your own. */
let publicBase: string | null = sessionStorage.getItem('mr.publicView');
export function setPublicView(url: string | null): void { publicBase = url; if (url) sessionStorage.setItem('mr.publicView', url); else sessionStorage.removeItem('mr.publicView'); }
export const publicView = (): string | null => publicBase;
export function setRemoteBase(url: string | null): void { remoteBase = url; }

export function apiBase(): string {
  if (remoteBase) return remoteBase;
  const s = settings.get();
  if (s.apiBase) return s.apiBase.replace(/\/+$/, '');
  const injected = (globalThis as any).MATERIAL_RADICLE_API as string | undefined;
  return (injected ?? '').replace(/\/+$/, '');
}

export function isDemo(): boolean {
  return settings.get().demo;
}

/** Asks through the desktop app when a remote host is selected; undefined means fetch directly. */
async function getThroughDesktop<T>(path: string): Promise<T | undefined> {
  const hosts = (globalThis as any).materialRadicle?.hosts as DesktopHostApi | undefined;
  const r = await hosts?.api(`/api/v1${path}`);
  if (!r) return undefined;
  if (r.status >= 200 && r.status < 300) return r.body as T;
  throw new ApiError(String(r.body?.error ?? `The host answered ${r.status}.`), r.status, r.url);
}

async function get<T>(path: string): Promise<T> {
  if (isDemo()) return demo.answer(path) as T;
  const forwarded = publicBase ? undefined : await getThroughDesktop<T>(path);
  if (forwarded !== undefined) return forwarded;
  const url = `${publicBase ?? apiBase()}/api/v1${path}`;
  const job = jobs.start('Fetch', path, ['Request sent']);
  try {
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    jobs.step(job, `Answer ${res.status}`);
    if (!res.ok) {
      let msg = `${res.status} ${res.statusText}`;
      try { const body = await res.json(); if (body?.error) msg = String(body.error); } catch { /* not JSON */ }
      throw new ApiError(msg, res.status, url);
    }
    const data = (await res.json()) as T;
    jobs.finish(job);
    return data;
  } catch (e) {
    jobs.fail(job, e instanceof Error ? e.message : String(e));
    if (e instanceof ApiError) throw e;
    throw new ApiError(`Could not reach ${url}. ${e instanceof Error ? e.message : ''}`.trim(), 0, url);
  }
}

const enc = encodeURIComponent;
const ts = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return 0;
  return n > 1e12 ? Math.floor(n / 1000) : n; // accept seconds or milliseconds
};
const author = (a: any): Author => ({ id: String(a?.id ?? a ?? ''), alias: a?.alias ?? undefined });

export function normaliseRepo(r: any): RepoSummary {
  const p = r?.payloads?.['xyz.radicle.project'] ?? {};
  const data = p.data ?? r?.project ?? r ?? {};
  const meta = p.meta ?? {};
  const issues = meta.issues ?? r?.issues ?? {};
  const patches = meta.patches ?? r?.patches ?? {};
  return {
    rid: String(r?.rid ?? r?.id ?? ''),
    name: String(data.name ?? 'unnamed'),
    description: String(data.description ?? ''),
    defaultBranch: String(data.defaultBranch ?? 'main'),
    head: String(meta.head ?? r?.head ?? ''),
    delegates: (r?.delegates ?? []).map(author),
    threshold: Number(r?.threshold ?? 1),
    visibility: String(r?.visibility?.type ?? r?.visibility ?? 'public'),
    seeding: Number(r?.seeding ?? r?.trackings ?? 0),
    issues: { open: Number(issues.open ?? 0), closed: Number(issues.closed ?? 0) },
    patches: { open: Number(patches.open ?? 0), draft: Number(patches.draft ?? 0), archived: Number(patches.archived ?? 0), merged: Number(patches.merged ?? 0) },
  };
}

export function normaliseCommit(c: any): Commit {
  const x = c?.commit ?? c ?? {};
  return {
    id: String(x.id ?? ''),
    summary: String(x.summary ?? x.message?.split('\n')[0] ?? ''),
    description: String(x.description ?? ''),
    parents: Array.isArray(x.parents) ? x.parents.map(String) : [],
    author: { name: String(x.author?.name ?? ''), email: String(x.author?.email ?? '') },
    committer: { name: String(x.committer?.name ?? x.author?.name ?? ''), email: String(x.committer?.email ?? ''), time: ts(x.committer?.time ?? x.author?.time) },
  };
}

function normaliseComment(c: any): Comment {
  return {
    id: String(c?.id ?? ''), author: author(c?.author), body: String(c?.body ?? ''), timestamp: ts(c?.timestamp),
    location: c?.location?.path ? { path: String(c.location.path), line: Number(c.location.new?.start ?? c.location.new?.line ?? c.location.old?.start ?? c.location.line ?? 0) || undefined } : undefined,
    replyTo: c?.replyTo ?? null, edits: Array.isArray(c?.edits) ? c.edits.length : Number(c?.edits ?? 0),
    reactions: Array.isArray(c?.reactions) ? c.reactions.map((r: any) => ({ emoji: String(r.emoji ?? r[1] ?? ''), authors: (r.authors ?? []).map((a: any) => String(a?.id ?? a)) })) : [],
  };
}

export function normaliseIssue(i: any): Issue {
  const discussion = (i?.discussion ?? []).map(normaliseComment);
  return {
    id: String(i?.id ?? ''), title: String(i?.title ?? ''), author: author(i?.author),
    state: String(i?.state?.status ?? i?.state ?? 'open'), reason: i?.state?.reason,
    labels: (i?.labels ?? []).map(String), assignees: (i?.assignees ?? []).map(author),
    discussion, timestamp: discussion[0]?.timestamp ?? ts(i?.timestamp),
  };
}

export function normalisePatch(p: any): Patch {
  const revisions: Revision[] = (p?.revisions ?? []).map((r: any) => ({
    id: String(r.id ?? ''), author: author(r.author), description: String(r.description ?? ''), base: String(r.base ?? ''), oid: String(r.oid ?? r.head ?? ''),
    timestamp: ts(r.timestamp), discussions: (r.discussions ?? r.discussion ?? []).map(normaliseComment),
    reviews: (Array.isArray(r.reviews) ? r.reviews : Object.values(r.reviews ?? {})).map((v: any) => ({
      author: author(v.author), verdict: v.verdict ?? null, summary: String(v.summary ?? v.comment ?? ''), timestamp: ts(v.timestamp), comments: (v.comments ?? []).map(normaliseComment),
    })),
  }));
  return {
    id: String(p?.id ?? ''), title: String(p?.title ?? ''), author: author(p?.author), state: String(p?.state?.status ?? p?.state ?? 'open'),
    labels: (p?.labels ?? []).map(String), assignees: (p?.assignees ?? []).map(author), revisions,
    merges: (p?.merges ?? []).map((m: any) => ({ revision: String(m.revision ?? ''), commit: String(m.commit ?? ''), timestamp: ts(m.timestamp) })),
    timestamp: revisions[0]?.timestamp ?? 0,
  };
}

export function normaliseDiffFiles(d: any): DiffFile[] {
  const files = d?.diff?.files ?? d?.files ?? [];
  const out: DiffFile[] = [];
  for (const f of files) {
    const diff = f.diff ?? {};
    out.push({
      path: String(f.path ?? f.newPath ?? f.new?.path ?? f.old?.path ?? ''), state: String(f.status ?? f.state ?? 'modified'), binary: diff.type === 'binary',
      hunks: (diff.hunks ?? []).map((h: any) => ({
        header: String(h.header ?? '').trimEnd(),
        lines: (h.lines ?? []).map((l: any) => ({ type: l.type === 'addition' ? 'addition' : l.type === 'deletion' ? 'deletion' : 'context', line: String(l.line ?? '').replace(/\r?\n$/, ''), old: l.type === 'addition' ? undefined : l.lineNoOld ?? l.lineNo, new: l.type === 'deletion' ? undefined : l.lineNoNew ?? l.lineNo })),
      })),
    });
  }
  return out;
}

export const api = {
  async root() { return (await get<any>('')) as { message?: string; service?: string; version?: string; apiVersion?: string; nid?: string; path?: string }; },
  async node(): Promise<NodeInfo> {
    const n = await get<any>('/node');
    return {
      id: String(n?.id ?? ''), alias: n?.alias ?? n?.config?.alias, version: n?.version, apiVersion: n?.apiVersion, state: n?.state,
      connectAddress: n?.connectAddress, description: n?.description, externalAddresses: n?.config?.externalAddresses ?? [],
      seedingPolicy: typeof n?.config?.seedingPolicy === 'object' ? n.config.seedingPolicy.default : n?.config?.seedingPolicy,
    };
  },
  async stats() { const s = await get<any>('/stats'); return { repos: Number(s?.repos?.total ?? s?.repos ?? 0) }; },
  async repos(show: 'pinned' | 'all' = 'all', page = 0, perPage = 50) { return (await get<any[]>(`/repos?show=${show}&page=${page}&perPage=${perPage}`)).map(normaliseRepo); },
  async repo(rid: string) { return normaliseRepo(await get<any>(`/repos/${enc(rid)}`)); },
  async commits(rid: string, parent?: string, page = 0, perPage = 30) {
    const q = new URLSearchParams({ page: String(page), perPage: String(perPage) });
    if (parent) q.set('parent', parent);
    const r = await get<any>(`/repos/${enc(rid)}/commits?${q}`);
    const list = Array.isArray(r) ? r : r?.commits ?? [];
    return list.map(normaliseCommit);
  },
  async commit(rid: string, sha: string): Promise<CommitDetail> {
    const r = await get<any>(`/repos/${enc(rid)}/commits/${enc(sha)}`);
    const files = normaliseDiffFiles(r);
    const st = r?.diff?.stats ?? r?.stats ?? {};
    return { commit: normaliseCommit(r), files, branches: (r?.branches ?? []).map(String), stats: { insertions: Number(st.insertions ?? 0), deletions: Number(st.deletions ?? 0), files: Number(st.filesChanged ?? files.length) } };
  },
  async diff(rid: string, base: string, oid: string) { return normaliseDiffFiles(await get<any>(`/repos/${enc(rid)}/diff/${enc(base)}/${enc(oid)}`)); },
  async tree(rid: string, sha: string, path = ''): Promise<Tree> {
    const r = await get<any>(`/repos/${enc(rid)}/tree/${enc(sha)}/${path.split('/').map(enc).join('/')}`);
    const entries: TreeEntry[] = (r?.entries ?? []).map((e: any) => ({ name: String(e.name), path: String(e.path ?? e.name), oid: String(e.oid ?? ''), kind: e.kind === 'tree' ? 'tree' : e.kind === 'submodule' ? 'submodule' : 'blob' }));
    entries.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'tree' ? -1 : 1));
    return { path: String(r?.path ?? path), name: String(r?.name ?? ''), entries, lastCommit: r?.lastCommit ? normaliseCommit(r.lastCommit) : undefined };
  },
  async blob(rid: string, sha: string, path: string): Promise<Blob> {
    const r = await get<any>(`/repos/${enc(rid)}/blob/${enc(sha)}/${path.split('/').map(enc).join('/')}`);
    return { path: String(r?.path ?? path), name: String(r?.name ?? path.split('/').pop()), binary: Boolean(r?.binary), content: String(r?.content ?? ''), lastCommit: r?.lastCommit ? normaliseCommit(r.lastCommit) : undefined };
  },
  async readme(rid: string, sha: string): Promise<Blob | null> {
    try { const r = await get<any>(`/repos/${enc(rid)}/readme/${enc(sha)}`); return { path: r.path, name: r.name, binary: !!r.binary, content: String(r.content ?? '') }; } catch (e) { if (e instanceof ApiError && e.status === 404) return null; throw e; }
  },
  async remotes(rid: string): Promise<Remote[]> {
    return (await get<any[]>(`/repos/${enc(rid)}/remotes`)).map((r) => ({ id: String(r.id), alias: r.alias, heads: r.heads ?? {}, delegate: Boolean(r.delegate) }));
  },
  async issues(rid: string, state = 'open', page = 0, perPage = 50) { return (await get<any[]>(`/repos/${enc(rid)}/issues?state=${state}&page=${page}&perPage=${perPage}`)).map(normaliseIssue); },
  async issue(rid: string, id: string) { return normaliseIssue(await get<any>(`/repos/${enc(rid)}/issues/${enc(id)}`)); },
  async patches(rid: string, state = 'open', page = 0, perPage = 50) { return (await get<any[]>(`/repos/${enc(rid)}/patches?state=${state}&page=${page}&perPage=${perPage}`)).map(normalisePatch); },
  async patch(rid: string, id: string) { return normalisePatch(await get<any>(`/repos/${enc(rid)}/patches/${enc(id)}`)); },
  async delegateRepos(did: string) { return (await get<any[]>(`/delegates/${enc(did)}/repos?show=all`)).map(normaliseRepo); },
  async peer(nid: string) { return get<any>(`/nodes/${enc(nid)}`); },
  async inventory(nid: string) { return (await get<any[]>(`/nodes/${enc(nid)}/inventory`)).map(String); },
};

export function shortId(id: string, n = 7): string {
  if (id.startsWith('did:key:')) return `did:key:${id.slice(8, 14)}…${id.slice(-6)}`;
  if (id.startsWith('rad:')) return `rad:${id.slice(4, 10)}…${id.slice(-4)}`;
  if (id.startsWith('z6Mk')) return `${id.slice(0, 8)}…${id.slice(-6)}`;
  return id.slice(0, n);
}

export function authorName(a: Author): string {
  return a.alias || shortId(a.id.replace(/^did:key:/, ''));
}

export function cloneCommand(rid: string): string {
  return `rad clone ${rid}`;
}
