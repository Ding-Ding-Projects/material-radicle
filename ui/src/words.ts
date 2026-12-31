// The only module that knows both wordings. With "GitHub words" on, text written by the app is
// swapped for the sentences in words.json (built by scripts/words/words.mjs). Values put into a
// template are never touched, so anything a person wrote keeps its own words.
import { html as litHtml, TemplateResult } from 'lit';
import { applyVocabulary } from './vocab';
import { settings } from './settings';
import data from './words.json';
import { cantonese, inCantonese, zh } from './cantonese';
import { phone, phoneWords } from './phone';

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

export interface Swapper { text(s: string): string; html(strings: ReadonlyArray<string>, text?: (s: string) => string): string[] }

/** Builds the two swap functions for a list of phrases. Tests use it to drop a phrase on purpose. */
export function swapper(list: Phrase[]): Swapper {
  const exact = new Map<string, string>();
  for (const p of list) if (p.source) exact.set(norm(p.source), norm(String(p.en)));
  // A phrase matches inside longer text only when it has a space in it. Longest first, one pass.
  const inside = [...exact.keys()].filter((k) => k.includes(' ')).sort((a, b) => b.length - a.length)
    .map((k) => `${/^\w/.test(k) ? '(?<![A-Za-z0-9])' : ''}${escapeRe(k)}${/\w$/.test(k) ? '(?![A-Za-z0-9])' : ''}`);
  const re = inside.length ? new RegExp(inside.join('|'), 'g') : null;

  function swapText(s: string): string {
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

  // Code and icon names are kept as written: an icon name that is translated draws as clipped text.
  function html(strings: ReadonlyArray<string>, text: (s: string) => string = swapText): string[] {
    const codes: string[] = [];
    const joined = strings.join('\u0001').replace(/<(code|md-icon)\b[^>]*>[^<]*<\/\1>/g, (m) => { codes.push(m); return '\u0002'; });
    const parts = joined.split(TAG).map((part, i) => i % 2
      ? part.replace(SPOKEN, (_m, a: string, v: string, b: string) => a + text(v).replace(/"/g, '&quot;') + b)
      : text(part).replace(/</g, '&lt;'));
    let n = 0;
    const out = parts.join('').replace(/\u0002/g, () => codes[n++]).split('\u0001');
    return out.length === strings.length ? out : [...strings];
  }
  return { text: swapText, html };
}

const github = swapper(phrases);
const caches = new Map<string, WeakMap<TemplateStringsArray, TemplateStringsArray>>();

/** The app's text in the words and the language chosen, before any value is put in. */
function worded(text: string): string {
  const out = wordsMode() === 'github' ? github.text(text) : text;
  return phoneWords(cantonese() ? inCantonese(out) : out);
}

/** Lit keeps a page's elements while the same strings come back, so keep one copy per template. */
function templateFor(strings: TemplateStringsArray, key: string): TemplateStringsArray {
  let cache = caches.get(key);
  if (!cache) caches.set(key, (cache = new WeakMap()));
  let out = cache.get(strings);
  if (!out) {
    const next = github.html(strings, worded);
    out = next.every((s, i) => s === strings[i]) ? strings : (Object.assign(next, { raw: next }) as unknown as TemplateStringsArray);
    cache.set(strings, out);
  }
  return out;
}

export function html(strings: TemplateStringsArray, ...values: unknown[]): TemplateResult {
  const key = `${wordsMode()} ${cantonese()}`;
  return litHtml(key === 'radicle false' && !phone() ? strings : templateFor(strings, key), ...values);
}

/** Text passed to a helper (`say('Stop seeding')`) or holding values (say`Revision ${n}`). */
export function say(text: string): string;
export function say(strings: TemplateStringsArray, ...values: unknown[]): string;
export function say(input: string | TemplateStringsArray, ...values: unknown[]): string {
  if (typeof input === 'string') return applyVocabulary(worded(input));
  return applyVocabulary(worded(input.join('\u0001'))).split('\u0001').map((s, i) => (i ? String(zh(values[i - 1])) : '') + s).join('');
}

/** Job names are operation ids such as "seed-list"; GitHub words name them the GitHub way. */
const JOB_WORDS: Record<string, string> = { inbox: 'notification', patch: 'pull-request', node: 'server', seed: 'mirror', unseed: 'unmirror' };
export function jobName(title: string): string {
  const named = wordsMode() !== 'github' ? title : title.replace(/^[a-z]+(-[a-z]+)*(?=$| finished$| failed$)/, (id) => id.split('-').map((w) => JOB_WORDS[w] ?? w).join('-'));
  if (!cantonese()) return named;
  // The job keeps its own name; what happened to it is said in Cantonese.
  return named.replace(/ finished$/, ' 做完').replace(/ failed$/, ' 失敗').replace(/^Could not load /, '載唔到 ');
}

// Messages the app's own host and sample data send back. Anything else in an error is the
// original output of a program and stays as it is.
const HOST_MESSAGES: Array<[string, string]> = [
  ['Connect your own node to do this for real.', 'Connect your own server to do this for real.'],
  ['The node has not written a log file on this computer yet.', 'Your server has not written a log file on this computer yet.'],
  ['Check this repository out on the Git page first, then check out the patch.', 'Clone this repository on the Local clones page first, then check out the pull request.'],
  ['Check this repository out on the Git page first, then merge the patch.', 'Clone this repository on the Local clones page first, then merge the pull request.'],
  ['Pick an alias of up to 32 letters', 'Pick a username of up to 32 letters'],
  ['The patch commit is not available in the working copy.', 'The pull request commit is not in the local clone.'],
  ['The patch conflicts with ', 'The pull request conflicts with '],
  ['Resolve it on a branch from the Git page and push a new revision.', 'Resolve it on a branch from the Local clones page and push an update.'],
];
export const hostMessage = (s: string): string => (wordsMode() === 'github' ? HOST_MESSAGES.reduce((t, [a, b]) => t.split(a).join(b), s) : s);

export const toGitHub = (s: string) => github.text(s);
