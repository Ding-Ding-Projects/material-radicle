// The JSON editor's working parts: a forgiving reader that knows where it is, paths, edits that
// never change the old document, tidying, counting and checking against a schema.
import { Validator, Schema } from '@cfworker/json-schema';
import { unsafeNumber } from '../bytes';

export const DOC_LIMIT = 5_000_000;
export type Json = null | boolean | number | string | Json[] | { [name: string]: Json };
export type Path = (string | number)[];
export type ParseResult = { value: Json; fixed: ('comments' | 'commas')[] } | { error: string; line: number; col: number };

export function parseJson(text: string, lax = false): ParseResult {
  if (text.length > DOC_LIMIT) return { error: 'The document is over the 5 MB limit.', line: 1, col: 1 };
  const fixed = new Set<'comments' | 'commas'>();
  let source = text.replace(/^\uFEFF/, '');
  if (lax) {
    // Strings are matched first so a comment mark inside one is left alone.
    const blank = (m: string) => m.replace(/[^\n]/g, ' ');
    source = source.replace(/("(?:[^"\\\n]|\\.)*")|(\/\/[^\n]*|\/\*[\s\S]*?\*\/)/g, (m, str, comment) => { if (comment) { fixed.add('comments'); return blank(m); } return str; });
    source = source.replace(/("(?:[^"\\\n]|\\.)*")|,(?=\s*[\]}])/g, (_m, str) => { if (str) return str; fixed.add('commas'); return ' '; });
  }
  try {
    const value = JSON.parse(source) as Json;
    // Saving would write a different number back, so the document is not taken at all.
    const bad = unsafeNumber(source);
    if (bad) {
      const before = source.slice(0, source.indexOf(bad)).split('\n');
      return { error: `The number ${bad} is too large to keep exactly.`, line: before.length, col: before.at(-1)!.length + 1 };
    }
    return { value, fixed: [...fixed] };
  } catch {
    const { at, why } = locate(source);
    const before = source.slice(0, at).split('\n');
    return { error: why, line: before.length, col: before.at(-1)!.length + 1 };
  }
}

/** Browsers word JSON errors differently, so the place is found here. */
function locate(t: string): { at: number; why: string } {
  let i = 0, depth = 0;
  class Stop { constructor(readonly at: number, readonly why: string) {} }
  const no = (why: string, at = i): never => { throw new Stop(at, why); };
  const gap = () => { while (/[ \t\r\n]/.test(t[i] ?? '')) i++; };
  const str = () => {
    const from = i;
    const m = /"(?:[^"\\\x00-\x1f]|\\["\\/bfnrt]|\\u[0-9a-fA-F]{4})*"/y;
    m.lastIndex = i;
    if (!m.test(t)) no('This text has no closing quote or holds a character that must be escaped.', from);
    i = m.lastIndex;
  };
  const val = () => {
    gap();
    const c = t[i];
    if (c === undefined) no('The end comes too early.');
    if (c === '"') return str();
    if (c === '{' || c === '[') {
      if (++depth > 500) no('This is nested more than 500 levels deep.');
      const end = c === '{' ? '}' : ']';
      i++; gap();
      if (t[i] === end) { i++; depth--; return; }
      for (;;) {
        if (end === '}') { gap(); if (t[i] !== '"') no('A name in quotes belongs here.'); str(); gap(); if (t[i] !== ':') no('A colon belongs here.'); i++; }
        val(); gap();
        if (t[i] === ',') { i++; continue; }
        if (t[i] === end) { i++; depth--; return; }
        no(`A comma or ${end} belongs here.`);
      }
    }
    const m = /true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    m.lastIndex = i;
    if (!m.test(t)) no('This is not a value.');
    i = m.lastIndex;
  };
  try { val(); gap(); if (i < t.length) no('Something is left after the end.'); return { at: 0, why: 'This is not JSON.' }; }
  catch (e) { if (e instanceof Stop) return e; throw e; }
}

export type ValueKind = 'text' | 'number' | 'boolean' | 'null' | 'list' | 'group';
export const kindOf = (x: Json): ValueKind => x === null ? 'null' : Array.isArray(x) ? 'list' : typeof x === 'object' ? 'group' : typeof x === 'string' ? 'text' : typeof x === 'number' ? 'number' : 'boolean';

export const pathText = (p: Path): string => '$' + p.map((k) => typeof k === 'number' ? `[${k}]` : /^[A-Za-z_]\w*$/.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`).join('');
export const pointerText = (p: Path): string => p.map((k) => '/' + String(k).replace(/~/g, '~0').replace(/\//g, '~1')).join('');

const own = (o: object, k: string | number) => Object.prototype.hasOwnProperty.call(o, k);
export function getAt(doc: Json, path: Path): Json | undefined {
  let at: Json | undefined = doc;
  for (const k of path) {
    if (at === null || typeof at !== 'object' || !own(at, k)) return undefined;
    at = (at as Record<string | number, Json>)[k];
  }
  return at;
}

export interface Row { path: Path; value: Json }
/** Every value in the document, parents before children. */
export function walk(doc: Json, path: Path = [], out: Row[] = []): Row[] {
  out.push({ path, value: doc });
  if (Array.isArray(doc)) doc.forEach((v, i) => walk(v, [...path, i], out));
  else if (doc && typeof doc === 'object') for (const [k, v] of Object.entries(doc)) walk(v, [...path, k], out);
  return out;
}

/** A small JSON path: $, .name, ["name"], [0], [*], .*, and ..name for "anywhere below". */
export function query(doc: Json, path: string): Row[] | null {
  const text = path.trim();
  if (!text.startsWith('$')) return null;
  const token = /(\.\.)?(?:\.?\*|\[\*\]|\[(-?\d+)\]|\[("(?:[^"\\]|\\.)*"|'[^']*')\]|\.?([A-Za-z_$\u00c0-\uffff][\w$\u00c0-\uffff-]*))/y;
  let found: Row[] = [{ path: [], value: doc }];
  let at = 1;
  while (at < text.length) {
    token.lastIndex = at;
    const deep = text.startsWith('..', at);
    const m = token.exec(deep ? text.slice(0, at) + text.slice(at + 1) : text);
    if (!m) return null;
    at = token.lastIndex + (deep ? 1 : 0);
    const name = m[3] !== undefined ? m[3].slice(1, -1) : m[4];
    const index = m[2] !== undefined ? Number(m[2]) : undefined;
    const next: Row[] = [];
    const from = deep ? found.flatMap((r) => walk(r.value, r.path)) : found;
    for (const { path: p, value } of from) {
      if (value === null || typeof value !== 'object') continue;
      if (name !== undefined) { if (!Array.isArray(value) && own(value, name)) next.push({ path: [...p, name], value: value[name] }); }
      else if (index !== undefined) { if (Array.isArray(value)) { const i = index < 0 ? value.length + index : index; if (i in value) next.push({ path: [...p, i], value: value[i] }); } }
      else for (const [k, v] of Object.entries(value)) next.push({ path: [...p, Array.isArray(value) ? Number(k) : k], value: v });
    }
    found = next;
  }
  return found;
}

/** A copy of the document with `change` applied to the container that holds `path`'s last step. */
export function edit(doc: Json, path: Path, change: (box: Json[] | Record<string, Json>, key: string | number) => void): Json {
  const copy = structuredClone(doc);
  const box = getAt(copy, path.slice(0, -1));
  if (box && typeof box === 'object') change(box as Json[], path.at(-1)!);
  return copy;
}

export function setValue(doc: Json, path: Path, value: Json): Json {
  return path.length ? edit(doc, path, (box, k) => Object.defineProperty(box, k, { value, writable: true, enumerable: true, configurable: true })) : value;
}

/** Rebuilds a group from its entries so that order is kept through renames and moves. */
function reorder(doc: Json, path: Path, change: (entries: [string, Json][]) => [string, Json][]): Json {
  const box = getAt(doc, path);
  if (!box || typeof box !== 'object' || Array.isArray(box)) return doc;
  return setValue(doc, path, Object.fromEntries(change(Object.entries(structuredClone(box)))));
}

export function rename(doc: Json, path: Path, name: string): Json {
  const parent = path.slice(0, -1), old = path.at(-1) as string;
  const box = getAt(doc, parent) as Record<string, Json>;
  if (name === old || own(box, name)) return doc;
  return reorder(doc, parent, (e) => e.map(([k, v]) => [k === old ? name : k, v]));
}

export function remove(doc: Json, path: Path): Json {
  return edit(doc, path, (box, k) => { if (Array.isArray(box)) box.splice(Number(k), 1); else delete box[k]; });
}

export function move(doc: Json, path: Path, by: -1 | 1): { doc: Json; path: Path } {
  const parent = path.slice(0, -1), key = path.at(-1)!;
  const box = getAt(doc, parent)!;
  const keys = Array.isArray(box) ? box.map((_, i) => i) : Object.keys(box as object);
  const i = keys.indexOf(key as never), j = i + by;
  if (i < 0 || j < 0 || j >= keys.length) return { doc, path };
  const swap = <T>(list: T[]) => { const a = [...list]; [a[i], a[j]] = [a[j], a[i]]; return a; };
  return Array.isArray(box)
    ? { doc: setValue(doc, parent, swap(structuredClone(box))), path: [...parent, j] }
    : { doc: reorder(doc, parent, swap), path };
}

/** Adds a new entry at the end of a list or group and returns where it went. */
export function addTo(doc: Json, path: Path, value: Json = ''): { doc: Json; path: Path } {
  const box = getAt(doc, path);
  if (Array.isArray(box)) return { doc: setValue(doc, path, [...structuredClone(box), value]), path: [...path, box.length] };
  if (!box || typeof box !== 'object') return { doc, path };
  let name = 'new';
  for (let n = 2; own(box, name); n++) name = `new${n}`;
  return { doc: reorder(doc, path, (e) => [...e, [name, value]]), path: [...path, name] };
}

export function turnInto(value: Json, kind: ValueKind): Json {
  const text = value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (kind === 'text') return text;
  if (kind === 'number') return Number.isFinite(Number(text)) ? Number(text) : 0;
  if (kind === 'boolean') return text === 'true';
  if (kind === 'null') return null;
  if (kind === 'list') return Array.isArray(value) ? value : value === '' || value === null ? [] : [value];
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export const sortNames = (x: Json): Json => Array.isArray(x) ? x.map(sortNames) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort((a, b) => a.localeCompare(b)).map((k) => [k, sortNames(x[k])])) : x;
export function dropEmpty(x: Json): Json {
  const empty = (v: Json) => v === null || v === '' || (typeof v === 'object' && Object.keys(v).length === 0);
  if (Array.isArray(x)) return x.map(dropEmpty).filter((v) => !empty(v));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, dropEmpty(v)] as [string, Json]).filter(([, v]) => !empty(v)));
  return x;
}

export function stats(doc: Json): { fields: number; deep: number; longest: number; empty: number } {
  const rows = walk(doc);
  return {
    fields: rows.length - 1,
    deep: rows.reduce((m, r) => Math.max(m, r.path.length), 0),
    longest: rows.reduce((m, r) => Math.max(m, Array.isArray(r.value) ? r.value.length : 0), 0),
    empty: rows.filter((r) => r.value === null || r.value === '').length,
  };
}

/** The shape a document has now, as a JSON Schema: what "lock the shape" saves. */
export function inferSchema(x: Json): Record<string, unknown> {
  if (Array.isArray(x)) {
    if (!x.length) return { type: 'array' };
    const shapes = x.map(inferSchema);
    if (x.every((v) => kindOf(v) === 'group')) {
      const objects = x as Record<string, Json>[];
      const names = [...new Set(objects.flatMap((o) => Object.keys(o)))];
      return { type: 'array', items: { type: 'object', properties: Object.fromEntries(names.map((n) => [n, inferSchema(objects.find((o) => own(o, n))![n])])), required: names.filter((n) => objects.every((o) => own(o, n))) } };
    }
    const types = [...new Set(shapes.map((s) => s.type))];
    return { type: 'array', items: types.length === 1 ? shapes[0] : { type: types } };
  }
  if (x && typeof x === 'object') return { type: 'object', properties: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, inferSchema(v)])), required: Object.keys(x) };
  return { type: x === null ? 'null' : typeof x };
}

export interface Problem { path: Path; text: string }
/** Every place the document breaks the schema. Throws when the schema itself cannot be used. */
export function check(doc: Json, schema: Json): Problem[] {
  if (!schema || (typeof schema !== 'object' && typeof schema !== 'boolean')) throw new Error('A schema is a group of rules.');
  const TYPES = ['string', 'number', 'integer', 'boolean', 'null', 'array', 'object'];
  for (const { path, value } of walk(schema)) {
    const last = path.at(-1);
    if (last === 'type' && path.at(-2) !== 'properties' && !([] as Json[]).concat(value).every((t) => typeof t === 'string' && TYPES.includes(t))) throw new Error(`The schema names a kind that does not exist at ${pathText(path)}: ${JSON.stringify(value)}`);
  }
  const result = new Validator(schema as Schema, '2020-12', false).validate(doc);
  const steps = (where: string): Path => {
    const out: Path = [];
    let at: Json | undefined = doc;
    for (const part of where.replace(/^#\/?/, '').split('/').filter(Boolean).map((s) => decodeURIComponent(s).replace(/~1/g, '/').replace(/~0/g, '~'))) {
      const k: string | number = Array.isArray(at) ? Number(part) : part;
      out.push(k);
      at = at && typeof at === 'object' ? (at as Record<string | number, Json>)[k] : undefined;
    }
    return out;
  };
  // Wrapper messages ("property did not match") repeat what the deeper one says.
  const useful = result.errors.filter((e) => !['properties', 'items', 'prefixItems', '$ref', 'allOf'].includes(e.keyword));
  return useful.slice(0, 200).map((e) => ({ path: steps(e.instanceLocation), text: e.error }));
}
