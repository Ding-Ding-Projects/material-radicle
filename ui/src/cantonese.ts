// Cantonese for the wording the pages write straight into their templates. The key is the English
// text, with {} wherever a value goes. Only the app's own text is looked up: values put into a
// template are never touched, so anything a person wrote keeps its own words. Text with no entry
// stays in English.
import { settings } from './settings';
import table from './yue.json';
import words from './words.json';

const HOLE = /\{[^{}]*\}|[\u0001\u0002]/g;
const norm = (s: string) => s.replace(HOLE, '\u0001').replace(/\s+/g, ' ').trim();
const map = new Map<string, string>();
for (const p of words.phrases as { en: string | string[]; zh: string | string[] }[]) map.set(norm(String(p.en)), String(p.zh));
for (const [en, yue] of Object.entries(table as Record<string, string>)) map.set(norm(en), yue);

/** Whether this is the app's own wording, not something a person or another computer wrote. */
export const appText = (s: string): boolean => map.has(norm(s)) && !norm(s).includes('\u0001');

export const cantonese = () => { const s = settings.effective(); return s.language === 'yue' && !s.schoolMode; };
/** Text seen with no entry, so a walk through the pages in a browser can list what is missing. */
export const missing = new Set<string>();
(globalThis as { cantoneseMissing?: Set<string> }).cantoneseMissing = missing;

// A sentence that already has its values in ("Delete branch main?") is matched against the entry
// with holes. Entries with only a few letters of their own would match almost anything, so they are
// left to the templates.
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let patterns: Array<{ re: RegExp; yue: string }> | undefined;
function filled(text: string): string | undefined {
  patterns ??= [...map]
    .filter(([en]) => en.includes('\u0001') && en.replace(/[^A-Za-z]/g, '').length >= 6)
    .sort(([a], [b]) => b.replace(/\u0001/g, '').length - a.replace(/\u0001/g, '').length)
    .map(([en, yue]) => ({ re: new RegExp(`^${en.split('\u0001').map(escape).join('([\\s\\S]*?)')}$`), yue }));
  for (const { re, yue } of patterns) {
    const values = re.exec(text)?.slice(1);
    if (!values) continue;
    let n = 0;
    return yue.replace(/\{(\d*)\}/g, (_m, at: string) => values[at ? Number(at) - 1 : n++] ?? '');
  }
  return undefined;
}

/** The Cantonese for one piece of the app's text, or the text itself. {1}, {2} reorder values. */
export function inCantonese(s: string): string {
  const holes = s.match(HOLE) ?? [];
  const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s.replace(HOLE, '\u0001'))!;
  const found = map.get(core.replace(/\s+/g, ' '));
  if (found === undefined) {
    const whole = !holes.length && !/[\u4e00-\u9fff]/.test(core) ? filled(core.replace(/\s+/g, ' ')) : undefined;
    if (whole !== undefined) return lead + whole + trail;
    if (/[A-Za-z]{2}/.test(core) && !/[\u4e00-\u9fff]/.test(core)) missing.add(core.replace(/\s+/g, ' ').replace(/[\u0001\u0002]/g, '{}'));
    return s;
  }
  let n = 0;
  return lead + found.replace(/\{(\d*)\}/g, (_m, at: string) => holes[at ? Number(at) - 1 : n++] ?? '') + trail;
}

/** For helpers that are handed a finished piece of text: translated in Cantonese mode only. */
export const zh = <T>(s: T): T => (typeof s === 'string' && cantonese() ? (inCantonese(s) as T) : s);
