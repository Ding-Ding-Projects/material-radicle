// Draws a diff, unified or side by side, with optional per-line choosing for staging.
import { zh } from '../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { chip } from '../../c';
import { DiffLine, FileDiff, Hunk, diffLines, splitRows, parseDiff } from './parse';
import { html } from '../../words';

let split = false;
const MAX_LINES = 3000;

export function viewToggle(update: () => void): TemplateResult {
  return html`<div class="row" role="group" aria-label="Diff layout">
    ${chip('Unified', !split, () => { split = false; update(); })}
    ${chip('Side by side', split, () => { split = true; update(); })}</div>`;
}

export interface Picking { chosen: (hunk: number) => Set<number>; toggle: (hunk: number, line: number) => void }

const word = { '+': 'added', '-': 'removed', ' ': 'unchanged', '\\': 'note' };

function lineText(l: DiffLine) {
  return l.kind === '\\' ? html`<em>No newline at end of file</em>` : l.text.replace(/\r$/, '');
}

function cell(l: DiffLine | undefined, side: 'old' | 'new' | 'both', hunk: number, pick?: Picking): TemplateResult {
  if (!l) return html`<div class="dv-cell dv-blank"></div>`;
  const changed = l.kind === '+' || l.kind === '-';
  const cls = `dv-cell ${l.kind === '+' ? 'dv-add' : l.kind === '-' ? 'dv-del' : ''}`;
  const numbers = side === 'both'
    ? html`<span class="dv-no">${l.oldNo ?? ''}</span><span class="dv-no">${l.newNo ?? ''}</span>`
    : html`<span class="dv-no">${(side === 'old' ? l.oldNo : l.newNo) ?? ''}</span>`;
  const body = html`${numbers}<span class="dv-sign" aria-label=${word[l.kind]}>${l.kind}</span><code>${lineText(l)}</code>`;
  if (pick && changed) {
    return html`<label class="${cls} dv-pick"><input type="checkbox" .checked=${pick.chosen(hunk).has(l.index)} @change=${() => pick.toggle(hunk, l.index)} aria-label="Choose ${word[l.kind]} line ${(l.kind === '+' ? l.newNo : l.oldNo) ?? ''}">${body}</label>`;
  }
  return html`<div class=${cls}>${pick ? html`<span class="dv-gap"></span>` : nothing}${body}</div>`;
}

function hunkView(h: Hunk, i: number, pick?: Picking): TemplateResult {
  const lines = diffLines(h).slice(0, MAX_LINES);
  return html`${split
    ? html`<div class="dv-split">${splitRows(lines).map(([a, b]) => html`${cell(a, 'old', i, pick && a?.kind === '-' ? pick : undefined)}${cell(b, 'new', i, pick && b?.kind === '+' ? pick : undefined)}`)}</div>`
    : html`<div class="dv-unified">${lines.map((l) => cell(l, 'both', i, pick))}</div>`}
    ${h.lines.length > MAX_LINES ? html`<p class="muted">Only the first ${MAX_LINES} lines of this part are shown.</p>` : nothing}`;
}

export function fileDiff(f: FileDiff, hunkActions?: (hunk: number, h: Hunk) => TemplateResult, pick?: Picking): TemplateResult {
  if (f.binary) return html`<p class="muted">This is a binary file, so there are no lines to show.</p>`;
  if (!f.hunks.length) return html`<p class="muted">No line changes (an empty file, a rename or a mode change).</p>`;
  return html`${f.hunks.map((h, i) => html`<section class="dv-hunk" aria-label="Changed part ${i + 1}">
    <header><code>${h.header}</code>${hunkActions?.(i, h) ?? nothing}</header>${hunkView(h, i, pick)}</section>`)}`;
}

/** A whole patch with several files, each one foldable. */
export function patchView(patch: string): TemplateResult {
  const files = parseDiff(patch);
  if (!files.length) return html`<p class="muted">No file changes.</p>`;
  return html`${files.map((f, i) => html`<details class="dv-file" ?open=${i < 8}>
    <summary><code>${f.path}</code> <span class="muted">${f.added ? 'new' : f.deleted ? zh('deleted') : ''}</span></summary>${fileDiff(f)}</details>`)}`;
}
