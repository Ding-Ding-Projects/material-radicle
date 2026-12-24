// A half-finished merge, rebase, cherry-pick or revert: what is stuck and how to get out.
import { zh } from '../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { btn, icon, textField } from '../../c';
import { card } from '../parts';
import { confirm } from '../../ui';
import { act, read } from './ops';
import { keepBoth } from './parse';
import { html } from '../../words';

export interface RepoState { operation: string | null; conflicts: string[]; detached: boolean; branch: string; lastMessage: string; preparedMessage: string }
interface Sides { file: string; base: string | null; ours: string | null; theirs: string | null; working: string | null; binary: boolean; link: boolean; editable: boolean }

let open = '';
const edits = new Map<string, string>();
const MARKERS = /^(<{7}|>{7})( |\r?$)/m;

export function withState(dir: string, view: (s: RepoState) => TemplateResult): TemplateResult {
  return read(`state:${dir}`, { op: 'git-state', dir }, (o) => JSON.parse(o) as RepoState, view);
}

export function stateBanner(dir: string, s: RepoState, update: () => void): TemplateResult | typeof nothing {
  if (!s.operation && !s.conflicts.length) return nothing;
  const what = s.operation;
  return card(html`<h2 class="md-typescale-title-large">${icon('warning')} ${what ? zh(`A ${what} is in progress`) : zh('There are unresolved conflicts')}</h2>
    <p>${s.conflicts.length ? `${s.conflicts.length} file(s) still conflict. Open each one and choose what to keep.` : zh('No conflicts are left. Continue to finish it.')}</p>
    ${s.conflicts.length ? html`<ul class="git-list">${s.conflicts.map((f) => html`<li><button class="git-path" aria-expanded=${String(open === `${dir}\n${f}`)} @click=${() => { const k = `${dir}\n${f}`; open = open === k ? '' : k; update(); }}><code>${f}</code></button></li>`)}</ul>` : nothing}
    ${s.conflicts.filter((f) => open === `${dir}\n${f}`).map((f) => resolver(dir, f, s, update))}
    ${what ? html`<div class="row">
      ${btn(`Continue ${what}`, () => act({ op: 'git-continue', dir, what }, `The ${what} went on`), { icon: 'play_arrow', important: true, disabled: s.conflicts.length > 0, why: 'Resolve every conflicting file first.' })}
      ${what === 'merge' ? nothing : btn('Skip this commit', async () => { if (await confirm('Skip this commit?', `The changes of the commit being applied are left out of the ${what}.`, 'Skip it')) act({ op: 'git-skip', dir, what }, 'Commit skipped'); }, { kind: 'outlined' })}
      ${btn(`Abort ${what}`, async () => { if (await confirm(`Abort the ${what}?`, 'Any conflict choices and edits made since it started are lost. The branch goes back to where it was.', 'Abort')) act({ op: 'git-abort', dir, what }, `${what} aborted`); }, { kind: 'outlined', icon: 'undo' })}
    </div>` : nothing}`, 'git-conflicts');
}

function side(title: string, text: string | null): TemplateResult {
  return html`<section><h4>${title}</h4>${text === null ? html`<p class="muted">The file does not exist on this side.</p>` : html`<pre class="code" tabindex="0">${text}</pre>`}</section>`;
}

function resolver(dir: string, file: string, s: RepoState, update: () => void): TemplateResult {
  return read(`conflict:${dir}:${file}`, { op: 'git-conflict-file', dir, file }, (o) => JSON.parse(o) as Sides, (c) => {
    const key = `${dir}\n${file}`;
    const text = edits.get(key) ?? c.working ?? '';
    // During a rebase git's "ours" is the branch being rebased onto, so the names swap.
    const rebasing = s.operation === 'rebase';
    const choose = (how: string, done: string) => act({ op: 'git-resolve', dir, file, how }, done).then((ok) => { if (ok) { edits.delete(key); open = ''; } });
    const marked = async () => {
      if (MARKERS.test(c.working ?? '') && !(await confirm('Conflict markers are still in the file', 'The lines starting with <<<<<<< and >>>>>>> will be committed as they are.', 'Mark resolved anyway'))) return;
      choose('mark', 'Marked as resolved');
    };
    return html`<div class="git-resolver">
      <h3 class="md-typescale-title-medium">${file}</h3>
      ${rebasing ? html`<p class="muted">In a rebase, "ours" is the branch you are moving onto and "theirs" is your commit.</p>` : nothing}
      ${c.binary ? html`<p>This is a binary file, so it can only be taken whole from one side.</p>`
        : c.link ? html`<p>This path is a link, so it can only be taken whole from one side.</p>`
        : html`<div class="git-sides">${side('Ours', c.ours)}${side('Before both changes', c.base)}${side('Theirs', c.theirs)}</div>`}
      <div class="row">
        ${c.editable && keepBoth(text) !== null ? btn('Keep both (ours, then theirs)', () => { edits.set(key, keepBoth(text) as string); update(); }, { kind: 'tonal', title: 'Fills the result box; check it, then save' }) : nothing}
        ${btn(c.ours === null ? 'Use ours (delete the file)' : 'Use ours', () => choose('ours', 'Kept our side'), { kind: 'tonal' })}
        ${btn(c.theirs === null ? 'Use theirs (delete the file)' : 'Use theirs', () => choose('theirs', 'Took their side'), { kind: 'tonal' })}
        ${btn('Mark resolved as it is on disk', marked, { kind: 'text' })}
      </div>
      ${c.editable ? html`${textField('Result (edit by hand)', text, (v) => { edits.set(key, v); update(); }, { multiline: true, rows: 14 })}
        <div class="row">${btn('Save my edit and mark resolved', () => act({ op: 'git-resolve', dir, file, how: 'manual', content: text }, 'Saved and marked resolved').then((ok) => { if (ok) { edits.delete(key); open = ''; } }), { icon: 'check', disabled: MARKERS.test(text), why: 'Remove the <<<<<<< and >>>>>>> lines first.' })}</div>`
        : html`<p class="muted">Editing here is not offered for binary, linked or very large files. Edit it on the host, then mark it resolved.</p>`}
    </div>`;
  });
}
