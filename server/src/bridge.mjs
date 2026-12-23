// The only rad commands the host will run. Every value is checked and passed as a separate
// argument, never through a shell.
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const NID = /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const OID = /^[0-9a-f]{7,64}$/;
const EMOJI = /^\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*$/u;
const ADDR = /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}@[A-Za-z0-9.\-:[\]]{1,255}:\d{1,5}$/;
const text = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && !v.includes('\0');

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
    case 'issue-open': {
      const r = repo(op.rid);
      if (!r || !text(op.title, 300) || (op.description && !text(op.description, 50_000))) return null;
      const labels = Array.isArray(op.labels) ? op.labels.filter((l) => text(l, 50) && /^[\w\-. ]+$/.test(l)).slice(0, 20) : [];
      return ['issue', 'open', ...r, '--title', op.title, '--description', op.description ?? '', ...labels.flatMap((l) => ['--label', l]), '--no-announce'];
    }
    case 'issue-comment': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !text(op.body, 50_000)) return null;
      return ['issue', 'comment', op.id, ...r, '--message', op.body, ...(op.replyTo && OID.test(op.replyTo) ? ['--reply-to', op.replyTo] : [])];
    }
    case 'issue-state': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !['open', 'closed'].includes(op.state)) return null;
      return ['issue', 'state', op.id, ...r, op.state === 'open' ? '--open' : '--closed'];
    }
    case 'issue-react': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !EMOJI.test(op.emoji ?? '')) return null;
      return ['issue', 'react', op.id, ...r, '--emoji', op.emoji, ...(OID.test(op.comment ?? '') ? ['--to', op.comment] : [])];
    }
    case 'patch-comment': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !text(op.body, 50_000)) return null;
      return ['patch', 'comment', op.id, ...r, '--message', op.body];
    }
    case 'patch-review': {
      const r = repo(op.rid);
      if (!r || !OID.test(op.id) || !['accept', 'reject'].includes(op.verdict)) return null;
      return ['patch', 'review', op.id, ...r, `--${op.verdict}`, ...(text(op.summary, 50_000) ? ['--message', op.summary] : [])];
    }
    default: return null;
  }
}
