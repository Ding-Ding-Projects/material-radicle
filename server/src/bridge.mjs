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

// People pages: values used by the cases near the end of buildArgs.
const NOTE = /^\d{1,9}$/;
const CONFIG_KEY = /^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)*$/;
const isJson = (v) => { try { JSON.parse(v); return true; } catch { return false; } };

/** A new identity revision. Every listed value must be valid; one bad value refuses the whole change. */
function identityUpdate(op) {
  // A title and a description are required, otherwise rad would open an editor to ask for them.
  if (!RID.test(op.rid) || !text(op.title, 300) || !text(op.description, 50_000)) return null;
  const changes = [];
  for (const [field, flag] of [['delegate', '--delegate'], ['rescind', '--rescind'], ['allow', '--allow'], ['disallow', '--disallow']]) {
    const list = op[field] ?? [];
    if (!Array.isArray(list) || list.length > 20 || !list.every((d) => DID.test(d))) return null;
    changes.push(...list.flatMap((d) => [flag, d]));
  }
  if (op.threshold !== undefined) {
    if (!Number.isInteger(op.threshold) || op.threshold < 1 || op.threshold > 100) return null;
    changes.push('--threshold', String(op.threshold));
  }
  if (op.visibility !== undefined) {
    if (!['public', 'private'].includes(op.visibility)) return null;
    changes.push('--visibility', op.visibility);
  }
  for (const [field, key] of [['name', 'name'], ['projectDescription', 'description'], ['defaultBranch', 'defaultBranch']]) {
    if (op[field] === undefined) continue;
    if (!text(op[field], 1000)) return null;
    changes.push('--payload', 'xyz.radicle.project', key, JSON.stringify(op[field]));
  }
  if (!changes.length) return null;
  return ['id', 'update', '--repo', op.rid, '--title', op.title, '--description', op.description, ...changes, '--no-confirm'];
}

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
    case 'seed': {
      if (!RID.test(op.rid)) return null;
      const from = (Array.isArray(op.from) ? op.from : []).filter((n) => NID.test(n)).slice(0, 10);
      return ['seed', op.rid, ...(['all', 'followed'].includes(op.scope) ? ['--scope', op.scope] : []), ...from.flatMap((n) => ['--from', n]), ...(op.noFetch ? ['--no-fetch'] : [])];
    }
    case 'seeding-default': return ['allow', 'block'].includes(op.policy) ? ['config', 'set', 'node.seedingPolicy.default', op.policy] : null;
    case 'seeding-scope': return ['all', 'followed'].includes(op.scope) ? ['config', 'set', 'node.seedingPolicy.scope', op.scope] : null;
    case 'watch': {
      if (!RID.test(op.rid) || !/^refs\/[A-Za-z0-9._\-/]{1,200}$/.test(op.ref ?? '') || op.ref.includes('..')) return null;
      const secs = Math.min(Math.max(Number(op.seconds) || 30, 1), 55);
      return ['watch', '--repo', op.rid, '--refstr', op.ref, '--timeout', `${secs}sec`, ...(OID.test(op.target ?? '') ? ['--target', op.target] : []), ...(NID.test(op.node ?? '') ? ['--node', op.node] : [])];
    }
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
    // People pages: inbox, policies, configuration and repository identity.
    case 'inbox-show': return NOTE.test(op.id ?? '') ? ['inbox', 'show', op.id] : null;
    // Clearing everything needs all: true, so a missing id can never empty the inbox.
    case 'inbox-clear': return NOTE.test(op.id ?? '') ? ['inbox', 'clear', op.id] : op.all === true && op.id === undefined ? ['inbox', 'clear'] : null;
    case 'seed-list': return ['seed'];
    case 'follow-list': return ['follow'];
    case 'seed-policy': return RID.test(op.rid) && ['all', 'followed'].includes(op.scope) ? ['seed', op.rid, '--scope', op.scope, '--no-fetch'] : null;
    case 'config-set': return CONFIG_KEY.test(op.key ?? '') && text(op.value, 10_000) && !op.value.startsWith('-') && isJson(op.value) ? ['config', 'set', op.key, op.value] : null;
    case 'id-show': return RID.test(op.rid) && OID.test(op.rev ?? '') ? ['id', 'show', op.rev, '--repo', op.rid] : null;
    case 'id-accept': case 'id-reject': case 'id-redact':
      return RID.test(op.rid) && OID.test(op.rev ?? '') ? ['id', op.op.slice(3), op.rev, '--repo', op.rid, '--no-confirm'] : null;
    case 'id-edit': return RID.test(op.rid) && OID.test(op.rev ?? '') && text(op.title, 300) && text(op.description, 50_000)
      ? ['id', 'edit', op.rev, '--title', op.title, '--description', op.description, '--repo', op.rid, '--no-confirm'] : null;
    case 'id-update': return identityUpdate(op);
    default: return null;
  }
}
