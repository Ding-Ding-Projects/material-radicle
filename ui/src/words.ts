// The only module that knows both wordings. With "GitHub words" on, text written by the app is
// swapped for the sentences in words.json (built by scripts/words/words.mjs). Values put into a
// template are never touched, so anything a person wrote keeps its own words.
import { html as litHtml, TemplateResult } from 'lit';
import { settings } from './settings';
import data from './words.json';

export type WordsMode = 'radicle' | 'github';
export interface Phrase { source?: string; key?: string; en: string | string[]; zh: string | string[] }
export const phrases = data.phrases as Phrase[];
export const truths = data.truths as Record<string, { en: string; zh: string }>;
let forced: WordsMode | undefined;
export const wordsMode = (): WordsMode => forced ?? settings.effective().words;
export const otherMode = (): WordsMode => (wordsMode() === 'github' ? 'radicle' : 'github');
/** Runs `make` as if the other words were chosen, so search can index both names. */
export function inWords<T>(mode: WordsMode, make: () => T): T {
  const before = forced;
  forced = mode;
  try { return make(); } finally { forced = before; }
}
/** "Radicle: Stop seeding", shown when a search result was found by the name not on screen. */
export const otherName = (label: string) => `${otherMode() === 'github' ? 'GitHub' : 'Radicle'}: ${label}`;
export const keyed: Record<string, Phrase> = Object.fromEntries(phrases.filter((p) => p.key).map((p) => [p.key!, p]));

// Values ({name}, \u0001 for a template hole, \u0002 for a <code> element) stay where they are.
const HOLE = /\{[^{}]*\}|[\u0001\u0002]/g;
const norm = (s: string) => s.replace(HOLE, '\u0001').replace(/\s+/g, ' ').trim();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export interface Swapper { text(s: string): string; html(strings: ReadonlyArray<string>): string[] }

/** Builds the two swap functions for a list of phrases. Tests use it to drop a phrase on purpose. */
export function swapper(list: Phrase[]): Swapper {
  const exact = new Map<string, string>();
  for (const p of list) if (p.source) exact.set(norm(p.source), norm(String(p.en)));
  // A phrase matches inside longer text only when it has a space in it. Longest first, one pass.
  const inside = [...exact.keys()].filter((k) => k.includes(' ')).sort((a, b) => b.length - a.length)
    .map((k) => `${/^\w/.test(k) ? '(?<![A-Za-z0-9])' : ''}${escapeRe(k)}${/\w$/.test(k) ? '(?![A-Za-z0-9])' : ''}`);
  const re = inside.length ? new RegExp(inside.join('|'), 'g') : null;

  function text(s: string): string {
    const holes = s.match(HOLE) ?? [];
    const flat = s.replace(HOLE, '\u0001');
    const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(flat)!;
    const one = core.replace(/\s+/g, ' ');
    let out = exact.get(one);
    if (out === undefined) out = re ? one.replace(re, (m) => exact.get(m)!) : one;
    if (out === one) return s;
    let n = 0;
    return (lead + out + trail).replace(/\u0001/g, () => holes[n++] ?? '');
  }

  const SPOKEN = /(\s(?:aria-label|title|placeholder|alt|label|data-label|supporting-text)=")([^"]*)(")/g;
  const TAG = /(<!--[\s\S]*?-->|<\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^<>"'])*>)/;

  function html(strings: ReadonlyArray<string>): string[] {
    const codes: string[] = [];
    const joined = strings.join('\u0001').replace(/<code\b[^>]*>[^<]*<\/code>/g, (m) => { codes.push(m); return '\u0002'; });
    const parts = joined.split(TAG).map((part, i) => i % 2
      ? part.replace(SPOKEN, (_m, a: string, v: string, b: string) => a + text(v).replace(/"/g, '&quot;') + b)
      : text(part).replace(/</g, '&lt;'));
    let n = 0;
    const out = parts.join('').replace(/\u0002/g, () => codes[n++]).split('\u0001');
    return out.length === strings.length ? out : [...strings];
  }
  return { text, html };
}

const github = swapper(phrases);
const swapped = new WeakMap<TemplateStringsArray, TemplateStringsArray>();

/** Lit keeps a page's elements while the same strings come back, so keep one copy per template. */
function templateFor(strings: TemplateStringsArray): TemplateStringsArray {
  let out = swapped.get(strings);
  if (!out) {
    const next = github.html(strings);
    out = next.every((s, i) => s === strings[i]) ? strings : (Object.assign(next, { raw: next }) as unknown as TemplateStringsArray);
    swapped.set(strings, out);
  }
  return out;
}

export function html(strings: TemplateStringsArray, ...values: unknown[]): TemplateResult {
  return litHtml(wordsMode() === 'github' ? templateFor(strings) : strings, ...values);
}

/** Text passed to a helper (`say('Stop seeding')`) or holding values (say`Revision ${n}`). */
export function say(text: string): string;
export function say(strings: TemplateStringsArray, ...values: unknown[]): string;
export function say(input: string | TemplateStringsArray, ...values: unknown[]): string {
  const hub = wordsMode() === 'github';
  if (typeof input === 'string') return hub ? github.text(input) : input;
  let joined = input.join('\u0001');
  if (hub) joined = github.text(joined);
  return joined.split('\u0001').map((s, i) => (i ? String(values[i - 1]) : '') + s).join('');
}

export const toGitHub = (s: string) => github.text(s);
