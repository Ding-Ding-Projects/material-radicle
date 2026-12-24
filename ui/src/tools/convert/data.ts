// Tables and data: one reader and one writer per format, joined through plain values.
import { parse as yamlParse, stringify as yamlWrite } from 'yaml';
import { parse as tomlParse, stringify as tomlWrite } from 'smol-toml';
import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';
import { unsafeNumber } from '../bytes';

/** CSV by the book: quoted fields, doubled quotes, line breaks inside quotes. Every cell stays text. */
export function parseCsv(text: string, sep = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (quoted) throw new Error('A quoted cell never ends.');
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function writeCsv(rows: unknown[][], sep = ','): string {
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return s.includes(sep) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(sep)).join('\n') + '\n';
}

function fromTable(rows: string[][]): Record<string, string>[] {
  const [head = [], ...rest] = rows;
  // A row longer than the headings keeps its extra cells, and no two columns share a name.
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0);
  const used = new Set<string>();
  const names = Array.from({ length: width }, (_, i) => {
    let name = head[i] || `column_${i + 1}`;
    while (used.has(name)) name = `${name}_${i + 1}`;
    used.add(name);
    return name;
  });
  const blank = (r: string[]) => width > 1 && r.length === 1 && r[0] === '';
  return rest.filter((r) => !blank(r)).map((r) => Object.fromEntries(names.map((n, i) => [n, r[i] ?? ''])));
}

function toTable(value: unknown): unknown[][] {
  const list = Array.isArray(value) ? value : [value];
  const objects: Record<string, unknown>[] = list.map((v) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : { value: v }));
  const names = [...new Set(objects.flatMap((o) => Object.keys(o)))];
  return [names, ...objects.map((o) => names.map((n) => o[n]))];
}

const tooBig = (n: string) => new Error(`The number ${n} is too large to keep exactly, so nothing was converted.`);
function exact(text: string): unknown {
  const value = JSON.parse(text) as unknown;
  const bad = unsafeNumber(text);
  if (bad) throw tooBig(bad);
  return value;
}
/** YAML whole numbers are read in full first, so a long id is never silently rounded. */
function whole(v: unknown): unknown {
  if (typeof v === 'bigint') { if (v > BigInt(Number.MAX_SAFE_INTEGER) || v < -BigInt(Number.MAX_SAFE_INTEGER)) throw tooBig(String(v)); return Number(v); }
  if (Array.isArray(v)) return v.map(whole);
  return v && typeof v === 'object' && !(v instanceof Date) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, whole(x)])) : v;
}

export function readData(text: string, from: string): unknown {
  const clean = text.replace(/^\uFEFF/, '');
  switch (from) {
    case 'csv': return fromTable(parseCsv(clean));
    case 'tsv': return fromTable(parseCsv(clean, '\t'));
    case 'json': return exact(clean);
    case 'ndjson': return clean.split(/\r?\n/).filter((l) => l.trim()).map((l, i) => { let value: unknown; try { value = JSON.parse(l); } catch { throw new Error(`Line ${i + 1} is not JSON.`); } const bad = unsafeNumber(l); if (bad) throw tooBig(bad); return value; });
    case 'yaml': return whole(yamlParse(clean, { maxAliasCount: 100, intAsBigInt: true }));
    case 'toml': return tomlParse(clean);
    case 'xml': {
      const bad = XMLValidator.validate(clean);
      if (bad !== true) throw new Error(`The XML is broken at line ${bad.err.line}: ${bad.err.msg}`);
      // Text stays text: guessing numbers would turn 00123 into 123 and 1.10 into 1.1.
      return new XMLParser({ ignoreAttributes: false, ignoreDeclaration: true, parseTagValue: false, processEntities: true }).parse(clean);
    }
    default: throw new Error(`Cannot read ${from}.`);
  }
}

export function writeData(value: unknown, to: string): string {
  switch (to) {
    case 'csv': return writeCsv(toTable(value));
    case 'tsv': return writeCsv(toTable(value), '\t');
    case 'json': case 'json-2': return JSON.stringify(value, null, 2) + '\n';
    case 'json-4': return JSON.stringify(value, null, 4) + '\n';
    case 'json-min': return JSON.stringify(value);
    case 'ndjson': return (Array.isArray(value) ? value : [value]).map((v) => JSON.stringify(v)).join('\n') + '\n';
    case 'yaml': return yamlWrite(value);
    case 'toml': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('TOML needs a group of names at the top, not a list or a single value.');
      return tomlWrite(value) + '\n';
    }
    case 'xml': {
      const top = value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1 ? (value as Record<string, unknown>) : { root: Array.isArray(value) ? { item: value } : value };
      return new XMLBuilder({ format: true, ignoreAttributes: false }).build(top);
    }
    default: throw new Error(`Cannot write ${to}.`);
  }
}
