// Readers for the text git prints. No page code here, so each one can be tested on its own.
export interface FileChange { path: string; index: string; work: string; untracked: boolean; conflict: boolean; from?: string }
export interface Status { branch: string; upstream: string; ahead: number; behind: number; files: FileChange[] }

/** Reads `git status --porcelain=v2 --branch`, with NUL (-z) or newline separated records. */
export function parseStatus(out: string): Status {
  const s: Status = { branch: '', upstream: '', ahead: 0, behind: 0, files: [] };
  const zero = out.includes('\0');
  const records = out.split(zero ? '\0' : '\n');
  const add = (path: string, xy: string, extra: Partial<FileChange> = {}) => s.files.push({ path, index: xy[0], work: xy[1], untracked: false, conflict: false, ...extra });
  for (let i = 0; i < records.length; i++) {
    const line = records[i];
    const p = line.split(' ');
    if (line.startsWith('# branch.head ')) s.branch = line.slice(14);
    else if (line.startsWith('# branch.upstream ')) s.upstream = line.slice(18);
    else if (line.startsWith('# branch.ab ')) { const m = /\+(\d+) -(\d+)/.exec(line); if (m) { s.ahead = +m[1]; s.behind = +m[2]; } }
    else if (line.startsWith('1 ')) add(p.slice(8).join(' '), p[1]);
    else if (line.startsWith('2 ')) {
      // A rename has the old name after a tab, or as the next record with -z.
      const [path, tabFrom] = p.slice(9).join(' ').split('\t');
      add(path, p[1], { from: zero ? records[++i] : tabFrom });
    } else if (line.startsWith('u ')) add(p.slice(10).join(' '), p[1], { conflict: true });
    else if (line.startsWith('? ')) add(line.slice(2), '.?', { untracked: true });
  }
  return s;
}

export interface LogEntry { oid: string; parents: string[]; author: string; email: string; time: number; refs: string; subject: string }
export function parseLog(out: string): LogEntry[] {
  return out.split('\n').filter(Boolean).map((l) => {
    const [oid, p, author, email, t, refs, subject] = l.split('\x1f');
    return { oid, parents: p ? p.split(' ') : [], author, email, time: +t, refs: refs ?? '', subject: subject ?? '' };
  });
}

export interface Ref { name: string; kind: 'head' | 'branch' | 'tag' }
export function parseRefs(refs: string): Ref[] {
  return refs.split(', ').filter(Boolean).map((r) => {
    if (r.startsWith('tag: ')) return { name: r.slice(5), kind: 'tag' as const };
    if (r === 'HEAD' || r.startsWith('HEAD -> ')) return { name: r.replace('HEAD -> ', ''), kind: 'head' as const };
    return { name: r, kind: 'branch' as const };
  });
}

/** One line of the graph: from (x1, y1) to (x2, y2). y is 0 at the top, 1 at the dot, 2 at the bottom. */
export interface Edge { x1: number; y1: number; x2: number; y2: number }
export interface Row { lane: number; lanes: number; edges: Edge[] }

/** Assigns each commit a lane so the history can be drawn as a graph. */
export function lanes(log: LogEntry[]): Row[] {
  const active: (string | null)[] = [];
  const free = () => { const i = active.indexOf(null); return i < 0 ? active.length : i; };
  return log.map((c) => {
    let lane = active.indexOf(c.oid);
    const isTip = lane < 0;
    if (isTip) lane = free();
    const before = [...active];
    const edges: Edge[] = [];
    before.forEach((oid, i) => {
      if (!oid) return;
      if (oid === c.oid) { edges.push({ x1: i, y1: 0, x2: lane, y2: 1 }); active[i] = null; }
      else edges.push({ x1: i, y1: 0, x2: i, y2: 2 });
    });
    active[lane] = c.parents[0] ?? null;
    if (c.parents[0]) edges.push({ x1: lane, y1: 1, x2: lane, y2: 2 });
    for (const parent of c.parents.slice(1)) {
      let i = active.indexOf(parent);
      if (i < 0) { i = free(); active[i] = parent; }
      edges.push({ x1: lane, y1: 1, x2: i, y2: 2 });
    }
    const width = Math.max(before.length, active.length, lane + 1);
    while (active.length && active[active.length - 1] === null) active.pop();
    return { lane, lanes: width, edges };
  });
}

/** Resolves every conflict block by keeping our lines followed by their lines. Null if a block is incomplete. */
export function keepBoth(text: string): string | null {
  const out: string[] = [];
  let part: 'none' | 'ours' | 'base' | 'theirs' = 'none';
  let found = false;
  for (const line of text.split('\n')) {
    const mark = line.replace(/\r$/, '');
    if (part === 'none' && /^<{7}( |$)/.test(mark)) { part = 'ours'; found = true; }
    else if (part === 'ours' && /^\|{7}( |$)/.test(mark)) part = 'base';
    else if ((part === 'ours' || part === 'base') && mark === '=======') part = 'theirs';
    else if (part === 'theirs' && /^>{7}( |$)/.test(mark)) part = 'none';
    else if (part !== 'base') out.push(line);
  }
  return found && part === 'none' ? out.join('\n') : null;
}

export interface BlameRow { oid: string; author: string; line: string }
export function parseBlame(out: string): BlameRow[] {
  const rows: BlameRow[] = [];
  let oid = '', author = '';
  for (const l of out.split('\n')) {
    if (/^[0-9a-f]{40} /.test(l)) oid = l.slice(0, 40);
    else if (l.startsWith('author ')) author = l.slice(7);
    else if (l.startsWith('\t')) rows.push({ oid, author, line: l.slice(1) });
  }
  return rows;
}

export interface Hunk { header: string; oldStart: number; newStart: number; lines: string[] }
export interface FileDiff { path: string; header: string[]; hunks: Hunk[]; binary: boolean; added: boolean; deleted: boolean }

/** Splits a unified diff (one or many files) into files and hunks. Line text is kept exactly. */
export function parseDiff(text: string): FileDiff[] {
  const files: FileDiff[] = [];
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  let file: FileDiff | undefined;
  let hunk: Hunk | undefined;
  const clean = (p: string) => p.replace(/[\t\r]+$/, '').replace(/^"(.*)"$/, '$1').replace(/^[ab]\//, '');
  for (const line of lines) {
    if (line.startsWith('diff ')) {
      const m = / b\/(.*)$/.exec(line);
      file = { path: m ? clean(m[1]) : line.slice(line.lastIndexOf(' ') + 1), header: [line], hunks: [], binary: false, added: false, deleted: false };
      files.push(file);
      hunk = undefined;
      continue;
    }
    if (!file) continue;
    const m = /^@@+ -(\d+)(?:,\d+)? (?:-\d+(?:,\d+)? )?\+(\d+)/.exec(line);
    if (m) { hunk = { header: line, oldStart: +m[1], newStart: +m[2], lines: [] }; file.hunks.push(hunk); continue; }
    if (hunk) { hunk.lines.push(line); continue; }
    file.header.push(line);
    if (line.startsWith('new file mode')) file.added = true;
    if (line.startsWith('deleted file mode')) file.deleted = true;
    if (line.startsWith('Binary files') || line.startsWith('GIT binary patch')) file.binary = true;
    if (line.startsWith('+++ ') && !line.includes('/dev/null')) file.path = clean(line.slice(4));
    if (line.startsWith('rename to ')) file.path = line.slice(10);
  }
  return files;
}

export interface DiffLine { kind: ' ' | '+' | '-' | '\\'; text: string; index: number; oldNo?: number; newNo?: number }
export function diffLines(hunk: Hunk): DiffLine[] {
  let oldNo = hunk.oldStart, newNo = hunk.newStart;
  return hunk.lines.map((raw, index) => {
    const kind = (raw[0] ?? ' ') as DiffLine['kind'];
    const line: DiffLine = { kind, text: kind === '\\' ? raw.slice(2) : raw.slice(1), index };
    if (kind === '-' || kind === ' ') line.oldNo = oldNo++;
    if (kind === '+' || kind === ' ') line.newNo = newNo++;
    return line;
  });
}

/** Pairs removed and added lines for the side by side view. */
export function splitRows(lines: DiffLine[]): [DiffLine | undefined, DiffLine | undefined][] {
  const rows: [DiffLine | undefined, DiffLine | undefined][] = [];
  let gone: DiffLine[] = [], came: DiffLine[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(gone.length, came.length); i++) rows.push([gone[i], came[i]]);
    gone = []; came = [];
  };
  for (const l of lines) {
    if (l.kind === '-') gone.push(l);
    else if (l.kind === '+') came.push(l);
    else if (l.kind === ' ') { flush(); rows.push([l, l]); }
  }
  flush();
  return rows;
}

export interface Commit { oid: string; parents: string[]; author: string; email: string; time: number; committer: string; committed: number; refs: string; message: string; patch: string }
export function parseShow(out: string): Commit {
  const [oid = '', parents = '', author = '', email = '', time = '0', committer = '', committed = '0', refs = '', message = '', ...rest] = out.split('\0');
  return { oid, parents: parents ? parents.split(' ') : [], author, email, time: +time, committer, committed: +committed, refs, message: message.trim(), patch: rest.join('\0').replace(/^\n+/, '') };
}

export interface Branch { name: string; oid: string; upstream: string; ahead: number; behind: number; gone: boolean; current: boolean; remote: boolean; subject: string }
export function parseBranches(out: string): Branch[] {
  return out.split('\n').filter(Boolean).map((l) => {
    const [name, oid, upstream, track = '', head, full = '', subject = ''] = l.split('\x1f');
    return { name, oid, upstream, ahead: +(/ahead (\d+)/.exec(track)?.[1] ?? 0), behind: +(/behind (\d+)/.exec(track)?.[1] ?? 0), gone: track.includes('gone'), current: head === '*', remote: full.startsWith('refs/remotes/'), subject };
  }).filter((b) => b.name && !b.name.startsWith('(') && !(b.remote && /(^|\/)HEAD$/.test(b.name)));
}

export interface Remote { name: string; fetch: string; push: string }
export function parseRemotes(out: string): Remote[] {
  const map = new Map<string, Remote>();
  for (const l of out.split('\n')) {
    const m = /^(\S+)\t(.*) \((fetch|push)\)\r?$/.exec(l);
    if (!m) continue;
    const r = map.get(m[1]) ?? { name: m[1], fetch: '', push: '' };
    r[m[3] as 'fetch' | 'push'] = m[2];
    map.set(m[1], r);
  }
  return [...map.values()];
}

export interface Worktree { path: string; name: string; head: string; branch: string }
export function parseWorktrees(out: string): Worktree[] {
  return out.split(/\r?\n\r?\n/).filter((b) => b.startsWith('worktree ')).map((block) => {
    const get = (k: string) => block.split(/\r?\n/).find((l) => l.startsWith(k + ' '))?.slice(k.length + 1) ?? '';
    const path = get('worktree');
    return { path, name: path.split(/[\\/]/).pop() ?? path, head: get('HEAD'), branch: get('branch').replace('refs/heads/', '') };
  });
}

export interface ReflogEntry { oid: string; ref: string; what: string; time: number }
export function parseReflog(out: string): ReflogEntry[] {
  return out.split('\n').filter(Boolean).map((l) => { const [oid, ref, what, t] = l.split('\x1f'); return { oid, ref, what, time: +t }; });
}
