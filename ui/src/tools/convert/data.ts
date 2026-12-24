// Tables and data: one reader and one writer per format, joined through plain values.
import { parse as yamlParse, stringify as yamlWrite } from 'yaml';
import { parse as tomlParse, stringify as tomlWrite } from 'smol-toml';
import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';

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
  const names = head.map((h, i) => (head.indexOf(h) === i && h ? h : `${h || 'column'}_${i + 1}`));
  return rest.map((r) => Object.fromEntries(names.map((n, i) => [n, r[i] ?? ''])));
}

function toTable(value: unknown): unknown[][] {
  const list = Array.isArray(value) ? value : [value];
  const objects: Record<string, unknown>[] = list.map((v) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : { value: v }));
  const names = [...new Set(objects.flatMap((o) => Object.keys(o)))];
  return [names, ...objects.map((o) => names.map((n) => o[n]))];
}

export function readData(text: string, from: string): unknown {
  const clean = text.replace(/^\uFEFF/, '');
  switch (from) {
    case 'csv': return fromTable(parseCsv(clean));
    case 'tsv': return fromTable(parseCsv(clean, '\t'));
    case 'json': return JSON.parse(clean);
    case 'ndjson': return clean.split(/\r?\n/).filter((l) => l.trim()).map((l, i) => { try { return JSON.parse(l); } catch { throw new Error(`Line ${i + 1} is not JSON.`); } });
    case 'yaml': return yamlParse(clean, { maxAliasCount: 100 });
    case 'toml': return tomlParse(clean);
    case 'xml': {
      const bad = XMLValidator.validate(clean);
      if (bad !== true) throw new Error(`The XML is broken at line ${bad.err.line}: ${bad.err.msg}`);
      return new XMLParser({ ignoreAttributes: false, processEntities: true }).parse(clean);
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
