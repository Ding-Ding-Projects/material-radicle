// Local personal-vocabulary file: a JSON map of original words to the person's own words.
// It is validated in full before use, stays on this device, and never leaves it.
import { own } from './storage-key';

export const VOCAB_KEY = own('material-radicle.vocabulary.v1');
export const LIMITS = { bytes: 256 * 1024, depth: 8, keyLength: 160, valueLength: 1000 };

export interface Vocabulary {
  version: 1;
  name?: string;
  entries: Record<string, string>;
}

export type VocabResult = { ok: true; vocabulary: Vocabulary } | { ok: false; error: string };

function depthOf(v: unknown, d = 0): number {
  if (d > LIMITS.depth) return d;
  if (v && typeof v === 'object') {
    let max = d;
    for (const x of Object.values(v as object)) max = Math.max(max, depthOf(x, d + 1));
    return max;
  }
  return d;
}

function hasDuplicateKeys(text: string): boolean {
  // JSON.parse silently keeps the last duplicate; scan object key sets ourselves.
  const stack: Set<string>[] = [];
  let i = 0;
  let expectKey = false;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      let s = '';
      while (j < text.length && text[j] !== '"') {
        if (text[j] === '\\') { s += text[j] + text[j + 1]; j += 2; continue; }
        s += text[j++];
      }
      const after = text.slice(j + 1).trimStart();
      if (stack.length && after.startsWith(':') && expectKey) {
        const set = stack[stack.length - 1];
        if (set.has(s)) return true;
        set.add(s);
      }
      i = j + 1;
      expectKey = false;
      continue;
    }
    if (c === '{') { stack.push(new Set()); expectKey = true; }
    else if (c === '}') stack.pop();
    else if (c === ',') expectKey = true;
    else if (c === '[') expectKey = false;
    i++;
  }
  return false;
}

export function validateVocabulary(text: string): VocabResult {
  if (new TextEncoder().encode(text).length > LIMITS.bytes) return { ok: false, error: 'The file is larger than 256 KiB.' };
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' };
  }
  if (hasDuplicateKeys(text)) return { ok: false, error: 'The file repeats a key.' };
  if (depthOf(parsed) > LIMITS.depth) return { ok: false, error: 'The file is nested more than 8 levels deep.' };
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: 'The file must hold a JSON object.' };
  // Accept either {version, entries:{...}} or a flat {original: replacement} map, or a list of
  // {term, meaning} style records found in larger vocabulary files.
  let source: Record<string, unknown> = parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : parsed;
  if (Array.isArray(parsed.terms)) {
    source = {};
    for (const t of parsed.terms) {
      if (t && typeof t.meaning === 'string' && typeof t.term === 'string') (source as any)[t.meaning] = t.term;
    }
  }
  const entries: Record<string, string> = {};
  for (const [k, v] of Object.entries(source)) {
    if (k === 'version' || k === 'name') continue;
    if (typeof v !== 'string') continue;
    if ([...k].length > LIMITS.keyLength) return { ok: false, error: `A key is longer than ${LIMITS.keyLength} characters.` };
    if ([...v].length > LIMITS.valueLength) return { ok: false, error: `A value is longer than ${LIMITS.valueLength} characters.` };
    if (!k.trim()) continue;
    entries[k] = v;
  }
  if (!Object.keys(entries).length) return { ok: false, error: 'The file has no word pairs.' };
  const name = typeof parsed.name === 'string' ? parsed.name.slice(0, 80) : typeof entries['private vocabulary'] === 'string' ? entries['private vocabulary'] : undefined;
  return { ok: true, vocabulary: { version: 1, name, entries } };
}

let cache: Vocabulary | null | undefined;
let compiled: { re: RegExp; map: Map<string, string> } | null = null;

export function loadVocabulary(): Vocabulary | null {
  if (cache !== undefined) return cache;
  try {
    const raw = localStorage.getItem(VOCAB_KEY);
    if (!raw) return (cache = null);
    const r = validateVocabulary(raw);
    cache = r.ok ? r.vocabulary : null;
    if (!r.ok) localStorage.removeItem(VOCAB_KEY); // a corrupt cache is purged, never half-used
  } catch {
    cache = null;
  }
  compiled = null;
  return cache;
}

export function saveVocabulary(text: string): VocabResult {
  const r = validateVocabulary(text);
  if (!r.ok) return r;
  localStorage.setItem(VOCAB_KEY, JSON.stringify({ version: 1, name: r.vocabulary.name, entries: r.vocabulary.entries }));
  cache = r.vocabulary;
  compiled = null;
  window.dispatchEvent(new CustomEvent('vocabulary-changed'));
  return r;
}

export function clearVocabulary(): void {
  localStorage.removeItem(VOCAB_KEY);
  cache = null;
  compiled = null;
  window.dispatchEvent(new CustomEvent('vocabulary-changed'));
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Replaces whole words and their simple plurals with the person's words. */
export function applyVocabulary(text: string): string {
  if (isSchoolMode()) return text;
  const v = loadVocabulary();
  if (!v) return text;
  if (!compiled) {
    const map = new Map<string, string>();
    for (const [k, val] of Object.entries(v.entries)) map.set(k.toLowerCase(), val);
    // An explicit plural always wins over an inferred form.
    for (const [k, val] of [...map]) {
      if (/[^aeiou]y$/.test(k) && !map.has(k.slice(0, -1) + 'ies')) map.set(k.slice(0, -1) + 'ies', val + 's');
      if (/ch$/.test(k) && !map.has(k + 'es')) map.set(k + 'es', val + 's');
    }
    const keys = [...map.keys()].sort((a, b) => b.length - a.length).map(escapeRe);
    if (!keys.length) return text;
    compiled = { re: new RegExp(`\\b(${keys.join('|')})(s|es)?\\b`, 'gi'), map };
  }
  // Placeholders such as {repo} are filled in after this, so the words inside them never change.
  return text.split(/(\{[A-Za-z0-9_.]+\})/).map((part, i) => (i % 2 ? part : part.replace(compiled!.re, (m, word: string, plural?: string) => {
    const rep = compiled!.map.get(word.toLowerCase());
    if (!rep) return m;
    const out = /^[A-Z]/.test(m) && !/^[A-Z]/.test(rep) ? rep[0].toUpperCase() + rep.slice(1) : rep;
    return plural ? out + 's' : out;
  }))).join('');
}

function isSchoolMode(): boolean {
  try {
    return JSON.parse(localStorage.getItem(own('material-radicle.settings.v1')) ?? '{}').schoolMode === true;
  } catch {
    return false;
  }
}
