// A source file with line numbers. Selecting a number (Shift for a range) puts it in the address,
// so the link can be shared.
import { viewHash } from '../../router';
import { nothing, TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { highlightLines, escapeCode, textLines } from '../../highlight';
import { load } from '../../load';
import { btn } from '../../c';
import { html } from '../../words';

export interface Range { from: number; to: number }
const PIECE = 3000;
const limits = new Map<string, number>();

/** Reads "?at=<commit>&L=3-9" from the end of an address. */
export function parseSuffix(hash: string): { at?: string; range?: Range; suffix: string } {
  const m = /\?([^/?]*)$/.exec(hash);
  if (!m) return { suffix: '' };
  const q = new URLSearchParams(m[1]);
  const l = /^(\d{1,7})(?:-(\d{1,7}))?$/.exec(q.get('L') ?? '');
  const at = q.get('at') ?? '';
  let range: Range | undefined;
  if (l) {
    const a = Number(l[1]), b = Number(l[2] ?? l[1]);
    if (a > 0 && b > 0) range = { from: Math.min(a, b), to: Math.max(a, b) };
  }
  return { at: /^[0-9a-f]{7,64}$/.test(at) ? at : undefined, range, suffix: m[0] };
}

/**
 * The path in a route, without the "?at=...&L=..." an address may carry. The route is read when the
 * address changes, but selecting a line rewrites the address without reading it again, so the path
 * must not be cut by looking at the current address.
 */
export function pathOf(fromRoute: string): string {
  return fromRoute.replace(/\?(?=at=|L=)(?:at=[0-9a-f]{7,64})?(?:&?L=\d{1,7}(?:-\d{1,7})?)?$/, '');
}

/** The address with a new line range, keeping the commit it was made on. */
export function lineAddress(hash: string, sha: string, range: Range): string {
  const base = hash.slice(0, hash.length - parseSuffix(hash).suffix.length);
  return `${base}?at=${sha}&L=${range.from}${range.to > range.from ? `-${range.to}` : ''}`;
}

export function codeView(code: string, name: string, sha: string, update: () => void): TemplateResult {
  const key = `hl:${sha}:${name}`;
  const draw = (lines: string[]) => codeLines(lines, key, sha, update);
  return load(key, () => highlightLines(code, name), draw, () => draw(textLines(code).map(escapeCode)));
}

function codeLines(lines: string[], key: string, sha: string, update: () => void): TemplateResult {
  const at = viewHash();
  const { range } = parseSuffix(at);
  const limit = Math.max(limits.get(key) ?? PIECE, range?.to ?? 0);
  const select = (e: MouseEvent, n: number) => {
    e.preventDefault();
    const next = e.shiftKey && range ? { from: Math.min(range.from, n), to: Math.max(range.from, n) } : { from: n, to: n };
    // replaceState does not reload the page or move the view.
    history.replaceState(null, '', lineAddress(location.hash, sha, next));
    update();
  };
  return html`<pre class="code source-code" tabindex="0" aria-label="File contents"><code>${lines.slice(0, limit).map((l, i) => {
    const n = i + 1;
    const on = range && n >= range.from && n <= range.to;
    return html`<span class="code-line ${on ? 'selected' : ''}" id="L${n}"><a class="ln" href=${lineAddress(at, sha, { from: n, to: n })} aria-label="Line ${n}" aria-current=${on ? 'true' : nothing} @click=${(e: MouseEvent) => select(e, n)}>${n}</a><span>${unsafeHTML(l)}</span>\n</span>`;
  })}</code></pre>
  ${lines.length > limit ? html`<div class="row load-more">${btn(`Show ${Math.min(PIECE, lines.length - limit)} more lines`, () => { limits.set(key, limit + PIECE); update(); }, { kind: 'outlined' })}</div>` : nothing}`;
}
