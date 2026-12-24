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

export const cantonese = () => { const s = settings.effective(); return s.language === 'yue' && !s.schoolMode; };
/** Text seen with no entry, so a walk through the pages in a browser can list what is missing. */
export const missing = new Set<string>();
(globalThis as { cantoneseMissing?: Set<string> }).cantoneseMissing = missing;

/** The Cantonese for one piece of the app's text, or the text itself. {1}, {2} reorder values. */
export function inCantonese(s: string): string {
  const holes = s.match(HOLE) ?? [];
  const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s.replace(HOLE, '\u0001'))!;
  const found = map.get(core.replace(/\s+/g, ' '));
  if (found === undefined) {
    if (/[A-Za-z]{2}/.test(core) && !/[\u4e00-\u9fff]/.test(core)) missing.add(core.replace(/\s+/g, ' ').replace(/[\u0001\u0002]/g, '{}'));
    return s;
  }
  let n = 0;
  return lead + found.replace(/\{(\d*)\}/g, (_m, at: string) => holes[at ? Number(at) - 1 : n++] ?? '') + trail;
}

/** For helpers that are handed a finished piece of text: translated in Cantonese mode only. */
export const zh = <T>(s: T): T => (typeof s === 'string' && cantonese() ? (inCantonese(s) as T) : s);
