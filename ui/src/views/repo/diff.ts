// Diffs: unified or side by side, big files closed until asked for, long files drawn in pieces.
import { zh } from '../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { DiffFile, DiffLine } from '../../api';
import { btn, chip } from '../../c';
import { html } from '../../words';
import { bi } from '../github/l';
import { isViewed, setViewed } from './viewed';

export interface Note { path: string; line?: number; body: string; who: string }
export interface DiffOptions { notes?: Note[]; key?: string; update?: () => void; onLine?: (path: string, line: number, text: string) => void; viewed?: string }

const MODE_KEY = 'mr-diff-mode';
const PIECE = 500;
const BIG = 400;
const OPEN_FILES = 20;
const openState = new Map<string, boolean>();
const limits = new Map<string, number>();

export function diffMode(): 'unified' | 'split' {
  try { return localStorage.getItem(MODE_KEY) === 'split' ? 'split' : 'unified'; } catch { return 'unified'; }
}

export interface SplitRow { left?: DiffLine; right?: DiffLine }
/** Pairs each run of removed lines with the run of added lines that follows it. */
export function splitRows(lines: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let dels: DiffLine[] = [];
  let adds: DiffLine[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(dels.length, adds.length); i++) rows.push({ left: dels[i], right: adds[i] });
    dels = []; adds = [];
  };
  for (const l of lines) {
    if (l.type === 'deletion') { if (adds.length) flush(); dels.push(l); }
    else if (l.type === 'addition') adds.push(l);
    else { flush(); rows.push({ left: l, right: l }); }
  }
  flush();
  return rows;
}

export function changedLines(f: DiffFile): number { return f.hunks.reduce((n, h) => n + h.lines.length, 0); }

const sign = (l: DiffLine) => (l.type === 'addition' ? '+' : l.type === 'deletion' ? '-' : ' ');

function number(n: number | undefined, f: DiffFile, l: DiffLine, o: DiffOptions, side: 'old' | 'new'): TemplateResult {
  if (n === undefined) return html`<td class="ln"></td>`;
  if (!o.onLine || side === 'old' && l.type !== 'deletion') return html`<td class="ln">${n}</td>`;
  return html`<td class="ln"><button class="line-comment" aria-label="Comment on ${f.path} line ${n}" title="Comment on this line" @click=${() => o.onLine!(f.path, n, l.line)}>${n}</button></td>`;
}

function noteRows(f: DiffFile, l: DiffLine | undefined, o: DiffOptions, span: number) {
  if (!l || l.new === undefined) return nothing;
  return (o.notes ?? []).filter((x) => x.path === f.path && x.line === l.new).map((x) => html`<tr><td colspan=${span}><div class="inline-note"><strong>${x.who}</strong> ${x.body}</div></td></tr>`);
}

function unifiedRows(f: DiffFile, lines: DiffLine[], o: DiffOptions) {
  return lines.map((l) => html`<tr class="dl ${l.type}">${number(l.old, f, l, o, 'old')}${number(l.new, f, l, o, 'new')}<td class="code-cell" style="white-space:pre-wrap">${sign(l)}${l.line}</td></tr>${noteRows(f, l, o, 3)}`);
}

function splitTable(f: DiffFile, lines: DiffLine[], o: DiffOptions) {
  return splitRows(lines).map((r) => html`<tr class="dl">${r.left ? number(r.left.old, f, r.left, o, 'old') : html`<td class="ln"></td>`}
    <td class="code-cell ${r.left?.type === 'deletion' ? 'deletion' : ''}" style="white-space:pre-wrap">${r.left ? sign(r.left) + r.left.line : ''}</td>
    ${r.right ? number(r.right.new, f, r.right, o, 'new') : html`<td class="ln"></td>`}
    <td class="code-cell ${r.right?.type === 'addition' ? 'addition' : ''}" style="white-space:pre-wrap">${r.right ? sign(r.right) + r.right.line : ''}</td></tr>${noteRows(f, r.right, o, 4)}`);
}

function fileBody(f: DiffFile, id: string, o: DiffOptions): TemplateResult {
  if (f.binary) return html`<p class="diff-note">Binary file changed.</p>`;
  if (!f.hunks.length) return html`<p class="diff-note">No line changes (renamed, moved or mode change).</p>`;
  const split = diffMode() === 'split';
  const limit = limits.get(id) ?? PIECE;
  let left = limit;
  const parts = f.hunks.map((h) => {
    const lines = h.lines.slice(0, Math.max(0, left));
    left -= h.lines.length;
    if (!lines.length) return nothing;
    return html`<tbody><tr><th class="hunk-head" scope="colgroup" colspan=${split ? 4 : 3}>${h.header}</th></tr>${split ? splitTable(f, lines, o) : unifiedRows(f, lines, o)}</tbody>`;
  });
  return html`<div class="diff-scroll" tabindex="0" role="region" aria-label="Changes in ${f.path}"><table class="diff-table ${split ? 'split' : ''}">${parts}</table></div>
    ${left < 0 ? html`<div class="row load-more">${btn(`Show ${Math.min(PIECE, -left)} more lines`, () => { limits.set(id, limit + PIECE); o.update?.(); }, { kind: 'outlined' })}</div>` : nothing}`;
}

export function diffView(files: DiffFile[], o: DiffOptions = {}): TemplateResult {
  if (!files.length) return html`<p>No changes.</p>`;
  const setMode = (m: string) => { try { localStorage.setItem(MODE_KEY, m); } catch { /* private window */ } o.update?.(); };
  return html`<div class="chip-row" role="group" aria-label="Diff layout">${chip('Unified', diffMode() === 'unified', () => setMode('unified'))}${chip('Side by side', diffMode() === 'split', () => setMode('split'))}</div>
    ${o.viewed ? html`<p class="muted" role="status">${files.filter((f) => isViewed(o.viewed!, f.path)).length} ${bi('of', '/')} ${files.length} ${bi('viewed', '個睇咗')}</p>` : nothing}
    ${files.map((f, i) => {
      const seen = !!o.viewed && isViewed(o.viewed, f.path);
      const id = `${o.key ?? ''}:${f.path}`;
      const open = openState.get(id) ?? (!seen && i < OPEN_FILES && changedLines(f) <= BIG);
      const notes = (o.notes ?? []).filter((x) => x.path === f.path && x.line === undefined);
      return html`<details class="diff-file" ?open=${open} @toggle=${(e: Event) => { const now = (e.target as HTMLDetailsElement).open; if (now !== open) { openState.set(id, now); o.update?.(); } }}>
        <summary class=${o.viewed ? 'has-viewed' : ''}><span class="badge">${zh(f.state)}</span> <code>${f.path}</code> <span class="muted">${changedLines(f) > BIG ? `${changedLines(f)} lines, large file` : ''}</span>${o.viewed ? html`<label class="hub-viewed" @click=${(e: Event) => e.stopPropagation()}><input type="checkbox" aria-label="${bi('Viewed', '睇咗')} ${f.path}" .checked=${seen} @change=${(e: Event) => {
          const on = (e.target as HTMLInputElement).checked;
          setViewed(o.viewed!, f.path, on);
          openState.set(id, !on);
          o.update?.();
        }}>${bi('Viewed', '睇咗')}</label>` : nothing}</summary>
        ${open ? fileBody(f, id, o) : nothing}
        ${notes.map((x) => html`<div class="inline-note"><strong>${x.who}</strong> on this file: ${x.body}</div>`)}
      </details>`;
    })}`;
}
