// A repository's identity document: what it says, how it changed, and proposing changes to it.
import { zh } from '../../cantonese';
import { nothing } from 'lit';
import { btn, textField, select } from '../../c';
import { canAct } from '../../bridge';
import { confirm, toast } from '../../ui';
import { empty } from '../parts';
import { parseIdentityDoc, parseHistory, parseProposals, IdentityDoc, Proposal } from '../../parse/identity';
import { act, copyValue, hostData, panel, redraw, whyNoHost } from './shared';
import { html, say } from '../../words';

const DID = /^did:key:z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;

interface Draft { title: string; description: string; delegate: string; rescind: string; threshold: string; visibility: string; allow: string; disallow: string; name: string; projectDescription: string; defaultBranch: string }
const blank = (): Draft => ({ title: '', description: '', delegate: '', rescind: '', threshold: '', visibility: '', allow: '', disallow: '', name: '', projectDescription: '', defaultBranch: '' });
const drafts = new Map<string, Draft>();
let viewing: { rid: string; rev: string } | null = null;
let editing: { rid: string; rev: string; title: string; description: string } | null = null;

const dids = (v: string) => v.split(/[\s,]+/).filter(Boolean);

/** Builds the update action from the form, or says what is wrong with it. */
export function updateOp(rid: string, d: Draft): { op: Record<string, unknown> & { op: 'id-update' } } | { error: string } {
  if (!d.title.trim() || !d.description.trim()) return { error: 'Give the proposal a title and a description.' };
  const op: Record<string, unknown> & { op: 'id-update' } = { op: 'id-update', rid, title: d.title.trim(), description: d.description.trim() };
  let changes = 0;
  for (const field of ['delegate', 'rescind', 'allow', 'disallow'] as const) {
    const list = dids(d[field]);
    const bad = list.find((x) => !DID.test(x));
    if (bad) return { error: say`${bad} is not a DID. A DID starts with did:key:z6Mk.` };
    if (list.length) { op[field] = list; changes++; }
  }
  if (d.threshold.trim()) {
    const n = Number(d.threshold);
    if (!Number.isInteger(n) || n < 1 || n > 100) return { error: say('The threshold is a whole number of 1 or more.') };
    op.threshold = n; changes++;
  }
  if (d.visibility) { op.visibility = d.visibility; changes++; }
  for (const field of ['name', 'projectDescription', 'defaultBranch'] as const) if (d[field].trim()) { op[field] = d[field].trim(); changes++; }
  return changes ? { op } : { error: say('Change at least one thing: delegates, threshold, visibility or project details.') };
}

const keys = (rid: string) => [`id-doc:${rid}`, `id-history:${rid}`, `id-list:${rid}`];

function document(doc: IdentityDoc | null) {
  if (!doc) return html`<p class="help" role="note">The document is not in the expected form. See the original text.</p>`;
  return html`<dl class="facts people-facts">
    ${doc.name ? html`<dt>Name</dt><dd>${doc.name}</dd>` : nothing}
    ${doc.description ? html`<dt>Description</dt><dd>${doc.description}</dd>` : nothing}
    ${doc.defaultBranch ? html`<dt>Default branch</dt><dd><code>${doc.defaultBranch}</code></dd>` : nothing}
    <dt>Visibility</dt><dd>${doc.visibility}<span class="help">${doc.visibility === 'private' ? say('Only delegates and the people allowed below can get it.') : say('Anyone on the network can get it.')}</span></dd>
    ${doc.allow.length ? html`<dt>Allowed</dt><dd>${doc.allow.map((d) => copyValue(d, say('DID')))}</dd>` : nothing}
    <dt>Threshold</dt><dd>${doc.threshold} of ${doc.delegates.length}<span class="help">How many delegates must push the same commit before it becomes the default branch. Changing this document needs more than half of the delegates.</span></dd>
    <dt>Delegates</dt><dd>${doc.delegates.map((d) => copyValue(d, say('DID')))}<span class="help">The people who can change this repository.</span></dd>
    ${doc.otherPayloads.length ? html`<dt>Other data</dt><dd>${doc.otherPayloads.join(', ')}</dd>` : nothing}
  </dl>`;
}

function history(output: string) {
  const list = parseHistory(output);
  if (!list.length) return output.trim() ? html`<p class="help" role="note">No history could be read into a list. See the original text.</p>` : empty('No history yet.', 'history');
  return html`<ol class="rows">${list.map((h) => html`<li><div class="row-text"><strong>${h.title || zh('Identity change')}</strong> <span class="muted">${h.date}</span><br><code>${h.commit.slice(0, 12)}</code></div>
    ${h.doc ? html`<details><summary>Document at this point</summary>${document(h.doc)}</details>` : nothing}</li>`)}</ol>`;
}

async function decide(rid: string, p: Proposal, verb: 'accept' | 'reject' | 'redact') {
  const text = {
    accept: [say('Accept this revision?'), say`Your signature is added to revision ${p.id}. Once more than half of the delegates accept it, it becomes the identity of the repository.`, 'Accept'],
    reject: [say('Reject this revision?'), say`Revision ${p.id} gets your rejection. It cannot be taken back.`, 'Reject'],
    redact: [say('Redact this revision?'), say`Revision ${p.id} is withdrawn and its content is removed from the proposal list. It cannot be restored.`, 'Redact'],
  }[verb];
  if (!(await confirm(text[0], text[1], text[2]))) return;
  await act({ op: `id-${verb}`, rid, rev: p.id }, say(verb === 'redact' ? 'Revision redacted' : verb === 'accept' ? 'Revision accepted' : 'Revision rejected'), ...keys(rid));
}

function proposals(rid: string) {
  return (output: string) => {
    const list = parseProposals(output);
    if (!list.length) return output.trim() ? html`<p class="help" role="note">No revisions could be read into a list. See the original text.</p>` : empty(say('No revisions proposed.'), 'difference');
    return html`<ul class="rows">${list.map((p) => {
      const open = p.status === 'active';
      return html`<li><div class="row-text"><span class="badge ${open ? 'state-open' : ''}">${p.status}</span> <strong>${p.summary}</strong><br><code>${p.id}</code> <span class="muted">${p.detail}</span></div>
        <div class="row">${btn('View', () => { viewing = { rid, rev: p.id }; redraw(); }, { kind: 'tonal', icon: 'visibility', title: say`View revision ${p.id}` })}
          ${open ? html`${btn('Accept', () => decide(rid, p, 'accept'), { kind: 'text', icon: 'check' })}${btn('Reject', () => decide(rid, p, 'reject'), { kind: 'text', icon: 'close' })}
            ${btn('Edit', () => { editing = { rid, rev: p.id, title: '', description: '' }; redraw(); }, { kind: 'text', icon: 'edit' })}` : nothing}
          ${p.status !== 'redacted' && p.status !== 'accepted' ? btn('Redact', () => decide(rid, p, 'redact'), { kind: 'text', icon: 'delete' }) : nothing}</div>
        ${viewing?.rid === rid && viewing.rev === p.id ? html`<div role="region" aria-label="Revision ${p.id}">${hostData(`id-show:${rid}:${p.id}`, { op: 'id-show', rid, rev: p.id }, (o) => html`<pre class="cli-output" tabindex="0">${o}</pre>`)}
          ${btn('Close', () => { viewing = null; redraw(); }, { kind: 'text' })}</div>` : nothing}
        ${editing?.rid === rid && editing.rev === p.id ? editForm(rid) : nothing}
      </li>`;
    })}</ul>`;
  };
}

function editForm(rid: string) {
  const e = editing!;
  const save = async () => {
    if (!e.title.trim() || !e.description.trim()) { toast('Give a title and a description.', { tone: 'error' }); return; }
    if (await act({ op: 'id-edit', rid, rev: e.rev, title: e.title.trim(), description: e.description.trim() }, say('Revision edited'), ...keys(rid))) { editing = null; redraw(); }
  };
  return html`<form class="stack-form" @submit=${(ev: Event) => { ev.preventDefault(); void save(); }}>
    ${textField('New title', e.title, (v) => (e.title = v))}
    ${textField('New description', e.description, (v) => (e.description = v), { multiline: true })}
    <div class="row">${btn('Save', () => save(), { icon: 'save' })}${btn('Cancel', () => { editing = null; redraw(); }, { kind: 'text' })}</div></form>`;
}

function proposeForm(rid: string) {
  const d = drafts.get(rid) ?? blank();
  drafts.set(rid, d);
  const field = (label: string, key: keyof Draft, supporting?: string) => textField(label, d[key], (v) => (d[key] = v), { supporting });
  const propose = async () => {
    const built = updateOp(rid, d);
    if ('error' in built) { toast(built.error, { tone: 'error', timeout: 10000 }); return; }
    if (dids(d.rescind).length && !(await confirm(say('Remove delegates?'), say`The proposal removes ${dids(d.rescind).length} delegate(s). Once accepted they can no longer change the repository.`, 'Propose'))) return;
    if (d.visibility === 'public' && !(await confirm('Make the repository public?', 'Once accepted, anyone on the network can copy it. Copies cannot be taken back.', 'Propose'))) return;
    if (await act(built.op, say('Revision proposed'), ...keys(rid))) { drafts.set(rid, blank()); redraw(); }
  };
  return html`<form class="stack-form" @submit=${(e: Event) => { e.preventDefault(); void propose(); }}>
    ${field('Title', 'title')}
    ${textField('Why this change', d.description, (v) => (d.description = v), { multiline: true, rows: 3 })}
    <details><summary>Delegates and threshold</summary>
      ${field(say('Add delegates'), 'delegate', say('DIDs separated by spaces or commas.'))}${field(say('Remove delegates'), 'rescind', say('DIDs separated by spaces or commas.'))}
      ${textField(say('New threshold'), d.threshold, (v) => (d.threshold = v), { type: 'number' })}</details>
    <details><summary>Visibility</summary>
      ${select('Visibility', d.visibility, [['', 'Leave as it is'], ['public', 'Public'], ['private', 'Private']], (v) => (d.visibility = v))}
      ${field('Allow (private only)', 'allow', say('DIDs that may get a private repository.'))}${field('Stop allowing', 'disallow')}</details>
    <details><summary>Project details</summary>${field('New name', 'name')}${field('New description', 'projectDescription')}${field('New default branch', 'defaultBranch')}</details>
    <div class="row">${btn('Propose change', () => propose(), { icon: 'send', disabled: !canAct() })}</div>
    ${whyNoHost()}</form>`;
}

/** The identity of one repository. The repository page places this wherever it shows the network. */
export function identityPanel(rid: string) {
  return html`<div class="identity-doc">
    ${panel(say('Identity document'), say('The signed document that says who can change this repository and who can see it.'), hostData(`id-doc:${rid}`, { op: 'inspect', rid, what: 'identity' }, (o) => document(parseIdentityDoc(o))), `id-doc:${rid}`)}
    ${panel('Proposed changes', say('A change takes effect when more than half of the delegates accept it.'), hostData(`id-list:${rid}`, { op: 'id-list', rid }, proposals(rid)), `id-list:${rid}`)}
    ${panel('Propose a change', '', proposeForm(rid))}
    ${panel('History', 'Every version of the document.', hostData(`id-history:${rid}`, { op: 'inspect', rid, what: 'history' }, history), `id-history:${rid}`)}
  </div>`;
}
