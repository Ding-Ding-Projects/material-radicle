// Turns a list of records into the file formats the app exports. Pure functions, no page access.
export type FormatId = 'json' | 'jsonl' | 'csv' | 'tsv' | 'yaml' | 'toml' | 'xml' | 'md' | 'html' | 'sql';

export interface Format { id: FormatId; label: string; ext: string; type: string; /** i18n keys of what this format cannot carry. */ loss: string[] }

const FLAT = ['export.loss.nesting', 'export.loss.types'];
export const FORMATS: Format[] = [
  { id: 'json', label: 'JSON', ext: 'json', type: 'application/json', loss: [] },
  { id: 'jsonl', label: 'JSON Lines', ext: 'jsonl', type: 'application/x-ndjson', loss: [] },
  { id: 'yaml', label: 'YAML', ext: 'yaml', type: 'application/yaml', loss: [] },
  { id: 'toml', label: 'TOML', ext: 'toml', type: 'application/toml', loss: ['export.loss.null'] },
  { id: 'xml', label: 'XML', ext: 'xml', type: 'application/xml', loss: ['export.loss.types'] },
  { id: 'csv', label: 'CSV', ext: 'csv', type: 'text/csv', loss: [...FLAT, 'export.loss.formula'] },
  { id: 'tsv', label: 'TSV', ext: 'tsv', type: 'text/tab-separated-values', loss: [...FLAT, 'export.loss.tabs', 'export.loss.formula'] },
  { id: 'md', label: 'Markdown', ext: 'md', type: 'text/markdown', loss: [...FLAT, 'export.loss.lines'] },
  { id: 'html', label: 'HTML', ext: 'html', type: 'text/html', loss: FLAT },
  { id: 'sql', label: 'SQL', ext: 'sql', type: 'application/sql', loss: FLAT },
];

export function flatten(o: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (!o || typeof o !== 'object' || Array.isArray(o)) { out[prefix || 'value'] = cell(o); return out; }
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = cell(v);
  }
  return out;
}
const cell = (v: unknown): string => (Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join('; ') : String(v ?? ''));

function table(rows: unknown[]): { cols: string[]; flat: Record<string, string>[] } {
  const flat = rows.map((r) => flatten(r));
  return { cols: [...new Set(flat.flatMap((r) => Object.keys(r)))], flat };
}

// A spreadsheet runs a cell that starts with one of these as a formula, so it is marked as text.
const guard = (v: string) => (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v);
const csvCell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function toCsv(rows: unknown[]): string {
  const { cols, flat } = table(rows);
  return [cols.map((c) => csvCell(guard(c))).join(','), ...flat.map((r) => cols.map((c) => csvCell(guard(r[c] ?? ''))).join(','))].join('\n');
}
export function toTsv(rows: unknown[]): string {
  const { cols, flat } = table(rows);
  const clean = (v: string) => guard(v).replace(/[\t\r\n]+/g, ' ');
  return [cols.map((c) => clean(c)).join('\t'), ...flat.map((r) => cols.map((c) => clean(r[c] ?? '')).join('\t'))].join('\n');
}
export function toMarkdown(rows: unknown[]): string {
  const { cols, flat } = table(rows);
  const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/\r?\n/g, ' ');
  return [`| ${cols.map(esc).join(' | ')} |`, `| ${cols.map(() => '---').join(' | ')} |`, ...flat.map((r) => `| ${cols.map((c) => esc(r[c] ?? '')).join(' | ')} |`)].join('\n');
}
const xmlEscape = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export function toHtml(name: string, rows: unknown[]): string {
  const { cols, flat } = table(rows);
  const e = xmlEscape;
  return `<!doctype html><meta charset="utf-8"><title>${e(name)}</title><table border="1"><tr>${cols.map((c) => `<th>${e(c)}</th>`).join('')}</tr>${flat.map((r) => `<tr>${cols.map((c) => `<td>${e(r[c] ?? '')}</td>`).join('')}</tr>`).join('')}</table>`;
}
export function toSql(name: string, rows: unknown[]): string {
  const { cols, flat } = table(rows);
  const id = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const t = id(name);
  if (!cols.length) return `-- ${name}: no rows\n`;
  return [`CREATE TABLE ${t} (${cols.map((c) => `${id(c)} TEXT`).join(', ')});`, ...flat.map((r) => `INSERT INTO ${t} VALUES (${cols.map((c) => `'${(r[c] ?? '').replace(/'/g, "''")}'`).join(', ')});`)].join('\n') + '\n';
}

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** JSON strings are valid YAML double-quoted strings, so nothing needs a second quoting rule. */
export function toYaml(v: unknown, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (Array.isArray(v)) return v.length ? v.map((x) => (isMap(x) || Array.isArray(x)) && Object.keys(x).length ? `${pad}-\n${toYaml(x, indent + 1)}` : `${pad}- ${scalar(x)}`).join('\n') : `${pad}[]`;
  if (isMap(v)) {
    const entries = Object.entries(v).filter(([, x]) => x !== undefined);
    return entries.length ? entries.map(([k, x]) => (isMap(x) || Array.isArray(x)) && Object.keys(x).length ? `${pad}${JSON.stringify(k)}:\n${toYaml(x, indent + 1)}` : `${pad}${JSON.stringify(k)}: ${scalar(x)}`).join('\n') : `${pad}{}`;
  }
  return pad + scalar(v);
}
const scalar = (v: unknown) => (Array.isArray(v) ? '[]' : isMap(v) ? '{}' : JSON.stringify(v ?? null));

const tomlKey = (k: string) => (/^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k));
function tomlValue(v: unknown): string {
  if (Array.isArray(v)) return `[${v.filter((x) => x != null).map(tomlValue).join(', ')}]`;
  if (isMap(v)) return `{ ${Object.entries(v).filter(([, x]) => x != null).map(([k, x]) => `${tomlKey(k)} = ${tomlValue(x)}`).join(', ')} }`;
  return typeof v === 'string' ? JSON.stringify(v).replace(/\u007f/g, '\\u007f') : String(v);
}
export function toToml(rows: unknown[]): string {
  return rows.map((r) => `[[rows]]\n${Object.entries(isMap(r) ? r : { value: r }).filter(([, v]) => v != null).map(([k, v]) => `${tomlKey(k)} = ${tomlValue(v)}`).join('\n')}\n`).join('\n');
}

function xmlNode(tag: string, v: unknown): string {
  if (Array.isArray(v)) return `<${tag}>${v.map((x) => xmlNode('item', x)).join('')}</${tag}>`;
  if (isMap(v)) return `<${tag}>${Object.entries(v).map(([k, x]) => (/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(k) && !/^xml/i.test(k) ? xmlNode(k, x) : xmlNode('field', { name: k, value: x }))).join('')}</${tag}>`;
  return `<${tag}>${xmlEscape(String(v ?? ''))}</${tag}>`;
}
export const toXml = (rows: unknown[]) => `<?xml version="1.0" encoding="UTF-8"?>\n<rows>\n${rows.map((r) => xmlNode('row', r)).join('\n')}\n</rows>\n`;

export function formatRows(id: FormatId, name: string, rows: unknown[]): string {
  switch (id) {
    case 'json': return JSON.stringify(rows, null, 2) + '\n';
    case 'jsonl': return rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
    case 'yaml': return toYaml(rows) + '\n';
    case 'toml': return toToml(rows);
    case 'xml': return toXml(rows);
    case 'csv': return toCsv(rows) + '\n';
    case 'tsv': return toTsv(rows) + '\n';
    case 'md': return toMarkdown(rows) + '\n';
    case 'html': return toHtml(name, rows);
    case 'sql': return toSql(name, rows);
  }
}

/** Reads back the formats that can round-trip. Returns null for the formats the app only writes. */
export function parseRows(id: FormatId, text: string): unknown[] | null {
  if (id === 'json') { const v = JSON.parse(text); return Array.isArray(v) ? v : null; }
  if (id === 'jsonl') return text.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  if (id !== 'csv' && id !== 'tsv') return null;
  const sep = id === 'csv' ? ',' : '\t';
  const lines: string[][] = [[]];
  let field = '', quoted = false;
  const body = text.replace(/\n$/, '');
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (body[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && id === 'csv' && !field) quoted = true;
    else if (c === sep) { lines[lines.length - 1].push(field); field = ''; }
    else if (c === '\n') { lines[lines.length - 1].push(field); field = ''; lines.push([]); }
    else if (c !== '\r') field += c;
  }
  lines[lines.length - 1].push(field);
  const [cols, ...rest] = lines;
  return rest.map((l) => Object.fromEntries(cols.map((c, i) => [c, (l[i] ?? '').replace(/^'(?=[=+\-@\t\r])/, '')])));
}
