// The only rad commands the host will run. Every value is checked and passed as a separate
// argument, never through a shell.
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const NID = /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const OID = /^[0-9a-f]{7,64}$/;
const DID = /^did:key:z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const EMOJI = /^\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*$/u;
const ADDR = /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}@[A-Za-z0-9.\-:[\]]{1,255}:\d{1,5}$/;
const text = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && !v.includes('\0');
// Repository pages: a value that starts with a dash is joined to its option so it is not read as one.
const opt = (flag, value) => (value.startsWith('-') ? [`${flag}=${value}`] : [flag, value]);
const labelList = (list) => (Array.isArray(list) ? list.filter((l) => text(l, 50) && /^(?!-)[\w\-. ]+$/.test(l)).slice(0, 20) : []);

export function buildArgs(op) {
  if (!op || typeof op !== 'object') return null;
  const repo = (rid) => (RID.test(rid) ? ['--repo', rid] : null);
  switch (op.op) {
    case 'status': return ['node', 'status'];
    case 'self': return ['self'];
    case 'inbox': return ['inbox', 'list'];
    case 'node-start': return ['node', 'start'];
    case 'node-stop': return ['node', 'stop'];
    case 'node-connect': return ADDR.test(op.address) ? ['node', 'connect', op.address] : null;
    case 'seed': return RID.test(op.rid) ? ['seed', op.rid] : null;
    case 'unseed': return RID.test(op.rid) ? ['unseed', op.rid] : null;
    case 'follow': return NID.test(op.nid) ? ['follow', op.nid, ...(text(op.alias, 64) ? ['--alias', op.alias] : [])] : null;
    case 'unfollow': return NID.test(op.nid) ? ['unfollow', op.nid] : null;
    // --- Repository pages: issues and patches ---
    case 'issue-open': {
      const r = repo(op.rid);
      if (!r || !text(op.title, 300) || (op.description && !text(op.description, 50_000))) return null;
      return ['issue', 'open', ...r, ...opt('--title', op.title), ...opt('--description', op.description ?? ''), ...labelList(op.labels).flatMap((l) => ['--labels', l]), '--no-announce'];
    }
    case 'issue-comment': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !text(op.body, 50_000)) return null;
      return ['issue', 'comment', op.id, ...r, ...opt('--message', op.body), ...(op.replyTo && OID.test(op.replyTo) ? ['--reply-to', op.replyTo] : [])];
    }
    case 'issue-comment-edit': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !OID.test(op.comment) || !text(op.body, 50_000)) return null;
      return ['issue', 'comment', op.id, ...r, '--edit', op.comment, ...opt('--message', op.body)];
    }
    case 'issue-state': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !['open', 'closed'].includes(op.state)) return null;
      return ['issue', 'state', op.id, ...r, op.state === 'open' ? '--open' : op.reason === 'solved' ? '--solved' : '--closed'];
    }
    case 'issue-react': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !EMOJI.test(op.emoji ?? '')) return null;
      return ['issue', 'react', op.id, ...r, '--emoji', op.emoji, '--to', OID.test(op.comment ?? '') ? op.comment : op.id];
    }
    case 'issue-label':
    case 'patch-label': {
      const r = repo(op.rid);
      const add = labelList(op.add);
      const del = labelList(op.remove);
      if (!r || !OID.test(op.id) || (!add.length && !del.length)) return null;
      return [op.op === 'issue-label' ? 'issue' : 'patch', 'label', op.id, ...r, ...add.flatMap((l) => ['--add', l]), ...del.flatMap((l) => ['--delete', l])];
    }
    case 'issue-assign':
    case 'patch-assign': {
      const r = repo(op.rid);
      const add = (op.add ?? []).filter((d) => DID.test(d)).slice(0, 20);
      const del = (op.remove ?? []).filter((d) => DID.test(d)).slice(0, 20);
      if (!r || !OID.test(op.id) || (!add.length && !del.length)) return null;
      return [op.op === 'issue-assign' ? 'issue' : 'patch', 'assign', op.id, ...r, ...add.flatMap((d) => ['--add', d]), ...del.flatMap((d) => ['--delete', d])];
    }
    case 'issue-edit': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !text(op.title, 300) || (op.description && !text(op.description, 50_000))) return null;
      return ['issue', 'edit', op.id, ...r, ...opt('--title', op.title), ...opt('--description', op.description ?? '')];
    }
    case 'issue-delete': { const r = repo(op.rid); return r && OID.test(op.id) ? ['issue', 'delete', op.id, ...r] : null; }
    // rad patch comment takes a revision id; the first revision has the same id as the patch.
    case 'patch-comment': {
      const r = repo(op.rid);
      const revision = op.revision ?? op.id;
      if (!r || !OID.test(revision ?? '') || !text(op.body, 50_000)) return null;
      if (op.edit !== undefined) return OID.test(op.edit) ? ['patch', 'comment', revision, ...r, '--edit', op.edit, ...opt('--message', op.body)] : null;
      if (op.replyTo !== undefined && !OID.test(op.replyTo)) return null;
      return ['patch', 'comment', revision, ...r, ...opt('--message', op.body), ...(op.replyTo ? ['--reply-to', op.replyTo] : [])];
    }
    case 'patch-comment-react': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.revision ?? '') || !OID.test(op.comment ?? '') || !EMOJI.test(op.emoji ?? '')) return null;
      return ['patch', 'comment', op.revision, ...r, '--react', op.comment, '--emoji', op.emoji, ...(op.undo ? ['--undo'] : [])];
    }
    case 'patch-comment-redact': {
      const r = repo(op.rid);
      return r && OID.test(op.revision ?? '') && OID.test(op.comment ?? '') ? ['patch', 'comment', op.revision, ...r, '--redact', op.comment] : null;
    }
    case 'patch-review': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !['accept', 'reject'].includes(op.verdict)) return null;
      if (op.revision !== undefined && !OID.test(op.revision)) return null;
      // Without --revision rad reviews the first revision.
      return ['patch', 'review', op.id, ...r, ...(op.revision ? ['--revision', op.revision] : []), `--${op.verdict}`, ...(text(op.summary, 50_000) ? opt('--message', op.summary) : ['--no-message'])];
    }
    case 'patch-archive': { const r = repo(op.rid); return r && OID.test(op.id) ? ['patch', 'archive', op.id, ...r, ...(op.undo ? ['--undo'] : [])] : null; }
    case 'patch-ready': { const r = repo(op.rid); return r && OID.test(op.id) ? ['patch', 'ready', op.id, ...r, ...(op.undo ? ['--undo'] : [])] : null; }
    case 'patch-edit': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !text(op.message, 50_000) || (op.revision !== undefined && !OID.test(op.revision))) return null;
      return ['patch', 'edit', op.id, ...r, ...(op.revision ? ['--revision', op.revision] : []), ...opt('--message', op.message)];
    }
    case 'patch-redact': { const r = repo(op.rid); return r && OID.test(op.revision) ? ['patch', 'redact', op.revision, ...r] : null; }
    case 'patch-delete': { const r = repo(op.rid); return r && OID.test(op.id) ? ['patch', 'delete', op.id, ...r] : null; }
    // --- end of repository pages ---
    case 'sync': return RID.test(op.rid) ? ['sync', op.rid, ...(op.mode === 'fetch' ? ['--fetch'] : op.mode === 'announce' ? ['--announce'] : [])] : null;
    case 'sync-status': return RID.test(op.rid) ? ['sync', 'status', op.rid] : null;
    case 'node-routing': return ['node', 'routing'];
    case 'node-sessions': return ['node', 'sessions'];
    case 'node-inventory': return ['node', 'inventory'];
    case 'node-config': return ['node', 'config'];
    case 'inspect': return RID.test(op.rid) ? ['inspect', op.rid, ...(['payload', 'identity', 'refs', 'delegates', 'policy', 'history'].includes(op.what) ? [`--${op.what}`] : [])] : null;
    case 'config': return ['config'];
    case 'path': return ['path'];
    case 'ls': return ['ls'];
    case 'id-list': return RID.test(op.rid) ? ['id', 'list', '--repo', op.rid] : null;
    case 'block': return RID.test(op.target) || NID.test(op.target) ? ['block', op.target] : null;
    case 'clean': return RID.test(op.rid) ? ['clean', op.rid, '--no-confirm'] : null;
    case 'node-events': return ['node', 'events', '--timeout', `${Math.min(Math.max(Number(op.seconds) || 5, 1), 30)}sec`];
    case 'cob-list': return RID.test(op.rid) && /^[a-z0-9.]{3,80}$/.test(op.type ?? '') ? ['cob', 'list', '--repo', op.rid, '--type', op.type] : null;
    case 'fork': return RID.test(op.rid) ? ['fork', op.rid] : null;
    case 'publish': return RID.test(op.rid) ? ['publish', op.rid] : null;
    default: return null;
  }
}
