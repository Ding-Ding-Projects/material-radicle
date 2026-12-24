// What changed, what will be committed, and the commit itself.
import { extensionBar } from '../extensions';
import { presetBar } from '../../presets';
import { nothing, TemplateResult } from 'lit';
import { btn, icon, textField, toggle } from '../../c';
import { card } from '../parts';
import { confirm } from '../../ui';
import { FileChange, Status, parseStatus, parseDiff, Hunk } from './parse';
import { act, read } from './ops';
import { fileDiff, viewToggle } from './diffview';
import { RepoState, stateBanner, withState } from './conflicts';
import { html } from '../../words';

type Area = 'staged' | 'unstaged' | 'untracked';
const picked = new Set<string>();
const lines = new Map<string, Set<number>>();
let openDir = '';
let shown: { path: string; area: Area } | null = null;
let message = '';
let amend = false;

const key = (area: Area, path: string) => `${area}\n${path}`;

export function changes(dir: string, update: () => void): TemplateResult {
  if (openDir !== dir) { openDir = dir; picked.clear(); lines.clear(); shown = null; message = ''; amend = false; }
  return read(`status:${dir}`, { op: 'git-status', dir }, parseStatus, (s) => withState(dir, (state) => page(dir, s, state, update)));
}

export function trackingText(s: Pick<Status, 'upstream' | 'ahead' | 'behind'>): string {
  return s.upstream ? `tracks ${s.upstream}: ${s.ahead} ahead, ${s.behind} behind` : 'no upstream branch';
}

function page(dir: string, s: Status, state: RepoState, update: () => void): TemplateResult {
  const conflicts = s.files.filter((f) => f.conflict);
  const staged = s.files.filter((f) => !f.conflict && !f.untracked && f.index !== '.');
  const unstaged = s.files.filter((f) => !f.conflict && (f.untracked || f.work !== '.'));
  // Forget choices for files that are no longer listed.
  const live = new Set([...staged.map((f) => key('staged', f.path)), ...unstaged.map((f) => key(f.untracked ? 'untracked' : 'unstaged', f.path))]);
  for (const k of [...picked]) if (!live.has(k)) picked.delete(k);
  if (shown && !live.has(key(shown.area, shown.path))) shown = null;
  return html`<p class="muted">${state.detached ? 'Not on a branch (detached)' : html`On <strong>${s.branch}</strong>`} · ${trackingText(s)}</p>
    ${stateBanner(dir, state, update)}
    <div class="git-columns">
      <div>
        ${card(html`${group(dir, 'Staged', staged, true, update)}${group(dir, 'Not staged', unstaged, false, update)}
          ${!staged.length && !unstaged.length ? html`<p>${conflicts.length ? 'Only conflicting files are left.' : 'Nothing changed. The working copy matches the last commit.'}</p>` : nothing}`)}
        ${commitCard(dir, staged, state, update)}
      </div>
      <div>${shown ? diffPanel(dir, shown.path, shown.area, update) : card(html`<p class="muted">Choose a file to see its changes and to stage single parts or lines.</p>`)}</div>
    </div>`;
}

async function discard(dir: string, tracked: string[], untracked: string[]) {
  const names = [...tracked, ...untracked];
  const list = names.slice(0, 8).join(', ') + (names.length > 8 ? ` and ${names.length - 8} more` : '');
  if (!(await confirm(`Discard ${names.length} file(s)?`, `Your uncommitted changes are lost for good: ${list}.${untracked.length ? ' New files are deleted.' : ''}`, 'Discard'))) return;
  if (tracked.length && !(await act({ op: 'git-discard', dir, files: tracked }, 'Changes discarded'))) return;
  if (untracked.length) await act({ op: 'git-clean', dir, files: untracked }, 'New files deleted');
}

function group(dir: string, title: string, files: FileChange[], staged: boolean, update: () => void) {
  if (!files.length) return nothing;
  const areaOf = (f: FileChange): Area => (staged ? 'staged' : f.untracked ? 'untracked' : 'unstaged');
  const chosen = files.filter((f) => picked.has(key(areaOf(f), f.path)));
  const target = chosen.length ? chosen : files;
  const paths = (list: FileChange[]) => list.map((f) => f.path);
  // Unstaging a rename has to name the old file as well.
  const withOld = (list: FileChange[]) => list.flatMap((f) => (f.from ? [f.path, f.from] : [f.path]));
  return html`<section aria-label=${title}>
    <div class="row git-group-head"><h2 class="md-typescale-title-large">${title} (${files.length})</h2>
      ${staged
        ? btn(chosen.length ? `Unstage ${chosen.length} chosen` : 'Unstage all', () => act({ op: 'git-unstage', dir, files: withOld(target) }, 'Unstaged'), { kind: 'text', icon: 'remove' })
        : html`${btn(chosen.length ? `Stage ${chosen.length} chosen` : 'Stage all', () => act({ op: 'git-stage', dir, files: paths(target) }, 'Staged'), { kind: 'text', icon: 'add' })}
          ${btn(chosen.length ? `Discard ${chosen.length} chosen` : 'Discard all', () => discard(dir, paths(target.filter((f) => !f.untracked)), paths(target.filter((f) => f.untracked))), { kind: 'text', icon: 'delete' })}`}
    </div>
    <ul class="git-list">${files.map((f) => {
      const area = areaOf(f);
      const k = key(area, f.path);
      const letter = f.untracked ? '?' : staged ? f.index : f.work;
      const meaning = ({ M: 'modified', A: 'added', D: 'deleted', R: 'renamed', C: 'copied', T: 'type changed', '?': 'new, not tracked' } as Record<string, string>)[letter] ?? 'changed';
      return html`<li class=${shown && shown.path === f.path && shown.area === area ? 'active' : ''}>
        <label class="git-check"><input type="checkbox" aria-label="Choose ${f.path}" .checked=${picked.has(k)} @change=${() => { picked.has(k) ? picked.delete(k) : picked.add(k); update(); }}></label>
        <button class="git-path" aria-pressed=${String(!!shown && shown.path === f.path && shown.area === area)} @click=${() => { shown = { path: f.path, area }; lines.clear(); update(); }}>
          <span class="git-letter" title=${meaning}>${letter}</span><code>${f.from ? `${f.from} → ${f.path}` : f.path}</code><span class="git-sr">, ${meaning}</span></button>
        ${staged ? btn('Unstage', () => act({ op: 'git-unstage', dir, files: withOld([f]) }, 'Unstaged'), { kind: 'text' })
          : btn('Stage', () => act({ op: 'git-stage', dir, files: [f.path] }, 'Staged'), { kind: 'text' })}
      </li>`;
    })}</ul></section>`;
}

function diffPanel(dir: string, path: string, area: Area, update: () => void): TemplateResult {
  return card(html`<div class="row git-group-head"><h2 class="md-typescale-title-medium"><code>${path}</code></h2>${viewToggle(update)}</div>
    <p class="muted">${area === 'staged' ? 'What will be committed.' : area === 'untracked' ? 'A new file. Stage it to include it.' : 'Changes not staged yet.'}</p>
    ${read(`diff:${dir}:${area}:${path}`, { op: 'git-diff-file', dir, file: path, area }, parseDiff, (files) => {
      const f = files[0];
      if (!f) return html`<p class="muted">No line changes to show.</p>`;
      const whole = area === 'untracked' || f.added || f.deleted;
      const chosen = (i: number) => { let s = lines.get(`${area}\n${path}\n${i}`); if (!s) lines.set(`${area}\n${path}\n${i}`, (s = new Set())); return s; };
      const apply = async (action: 'stage' | 'unstage' | 'discard', i: number, h: Hunk) => {
        const set = chosen(i);
        if (action === 'discard' && !(await confirm(set.size ? `Discard ${set.size} line(s)?` : 'Discard this part?', `These edits in ${path} are lost for good.`, 'Discard'))) return;
        const ok = await act({ op: 'git-apply-lines', dir, file: path, action, hunk: i, lines: set.size ? [...set] : null, expect: [h.header, ...h.lines].join('\n') }, action === 'stage' ? 'Staged' : action === 'unstage' ? 'Unstaged' : 'Discarded');
        if (ok) lines.clear();
      };
      if (whole) return html`<p class="muted">New and deleted files are staged or unstaged whole, from the list.</p>${fileDiff(f)}`;
      return fileDiff(f, (i, h) => {
        const n = chosen(i).size;
        const part = n ? `${n} line(s)` : 'part';
        return html`<span class="row">${area === 'staged'
          ? btn(`Unstage ${part}`, () => apply('unstage', i, h), { kind: 'text' })
          : html`${btn(`Stage ${part}`, () => apply('stage', i, h), { kind: 'tonal' })}${btn(`Discard ${part}`, () => apply('discard', i, h), { kind: 'text' })}`}</span>`;
      }, { chosen, toggle: (i, line) => { const s = chosen(i); s.has(line) ? s.delete(line) : s.add(line); update(); } });
    })}`);
}

/** A starting point for a commit message, from the names of the staged files. */
export function suggestMessage(files: { path: string; index: string }[]): string {
  if (!files.length) return '';
  const verbs: Record<string, string> = { A: 'Add', D: 'Remove', R: 'Rename' };
  const verb = files.every((f) => f.index === files[0].index) ? verbs[files[0].index] ?? 'Update' : 'Update';
  const names = files.map((f) => f.path.split('/').pop() as string);
  const summary = names.length === 1 ? names[0] : names.length === 2 ? names.join(' and ') : `${names.length} files`;
  const body = files.length > 2 ? `\n\n${files.slice(0, 20).map((f) => `- ${f.path}`).join('\n')}` : '';
  return `${verb} ${summary}${body}`;
}

function commitCard(dir: string, staged: FileChange[], state: RepoState, update: () => void) {
  const [summary = '', second = ''] = message.split('\n');
  const hint = summary.length > 72 ? 'The first line is long. 50 to 72 characters read best.' : second.trim() ? 'Leave the second line empty, then give the details.' : `First line: ${summary.length} characters. Then an empty line and the details.`;
  const merging = state.operation === 'merge';
  return card(html`<h2 class="md-typescale-title-large">Commit</h2>
    <p class="muted">${staged.length} staged file(s) will be committed.</p>
    ${presetBar('commit', () => ({ message }), (v) => { message = v.message; update(); })}
    ${extensionBar('commit.message', () => ({ message }), (v) => { message = String(v.message); update(); }, update)}
    ${textField('Commit message', message, (v) => { message = v; update(); }, { multiline: true, rows: 5, supporting: hint })}
    <div class="row">
      ${btn('Suggest from staged files', () => { message = suggestMessage(staged); update(); }, { kind: 'text', icon: 'edit_note', disabled: !staged.length, why: 'Stage a file first.' })}
      ${state.preparedMessage ? btn('Use the prepared message', () => { message = state.preparedMessage; update(); }, { kind: 'text' }) : nothing}
    </div>
    ${toggle('Amend the last commit', amend, (v) => { amend = v; if (v && !message.trim()) message = state.lastMessage; update(); }, 'Replaces the last commit. If it is already pushed, others will see history change.')}
    <div class="row">${btn(amend ? 'Amend' : `Commit ${staged.length} file(s)`, async () => { if (await act({ op: 'git-commit', dir, message, amend }, 'Committed')) { message = ''; amend = false; update(); } },
      { icon: 'check', important: true, disabled: !message.trim() || (!staged.length && !amend && !merging) || state.conflicts.length > 0, why: state.conflicts.length ? 'Resolve the conflicts first.' : !message.trim() ? 'Write a commit message first.' : 'Stage at least one file first.' })}</div>`);
}
