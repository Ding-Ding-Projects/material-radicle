// Import and export of Postman 2.1 collections. An export never leaves with a typed-in secret.
import { Collection, PmItem, SCHEMA } from './store';

export const IMPORT_LIMIT = 2 * 1024 * 1024;

export function importCollection(text: string): { collection: Collection; requests: number; scripts: number } {
  if (text.length > IMPORT_LIMIT) throw new Error('large');
  let v: any;
  try { v = JSON.parse(text); } catch { throw new Error('json'); }
  if (!v?.info?.name || !Array.isArray(v.item) || !/collection\/v2\.[01]/.test(String(v.info.schema ?? ''))) throw new Error('format');
  let requests = 0;
  let scripts = Array.isArray(v.event) ? v.event.length : 0;
  const walk = (items: any[], depth: number): PmItem[] => {
    if (depth > 8) throw new Error('format');
    return items.filter((i) => i && typeof i === 'object').map((i) => {
      scripts += Array.isArray(i.event) ? i.event.length : 0;
      const name = String(i.name ?? 'Request');
      if (Array.isArray(i.item)) return { ...i, name, item: walk(i.item, depth + 1) };
      requests++;
      return { ...i, name };
    });
  };
  return { collection: { ...v, item: walk(v.item, 0) }, requests, scripts };
}

const SENSITIVE = /(authorization|api[-_]?key|token|secret|password|passwd|cookie)/i;
const typedIn = (value: unknown) => {
  const s = String(value ?? '').replace(/^(bearer|basic|token)\s+/i, '').trim();
  return s !== '' && !/^\{\{[\w.-]+\}\}$/.test(s);
};

/** Where a collection holds a secret as plain text, as "Folder / Request: field". */
export function secretsIn(col: Collection): string[] {
  const found: string[] = [];
  const rows = (where: string, label: string, list: any) => {
    for (const r of Array.isArray(list) ? list : []) if (SENSITIVE.test(String(r.key)) && typedIn(r.value)) found.push(`${where}: ${label} ${r.key}`);
  };
  const auth = (where: string, a: any) => {
    for (const r of Array.isArray(a?.[a?.type]) ? a[a.type] : []) if (['token', 'password', 'value', 'clientSecret', 'accessToken'].includes(r.key) && typedIn(r.value)) found.push(`${where}: sign in ${r.key}`);
  };
  const walk = (items: PmItem[], prefix: string) => {
    for (const i of items) {
      const where = prefix + i.name;
      auth(where, i.auth);
      if (i.item) { walk(i.item, `${where} / `); continue; }
      const r: any = i.request ?? {};
      auth(where, r.auth);
      rows(where, 'header', r.header);
      rows(where, 'parameter', r.url?.query);
      rows(where, 'form field', r.body?.urlencoded);
      const raw = String(typeof r.url === 'string' ? r.url : r.url?.raw ?? '');
      if (/^[a-z]+:\/\/[^/?#]*:[^/?#{}]+@/i.test(raw)) found.push(`${where}: password in the address`);
      for (const m of String(r.body?.raw ?? '').matchAll(/"([^"]*)"\s*:\s*"([^"]*)"/g)) if (SENSITIVE.test(m[1]) && typedIn(m[2])) found.push(`${where}: body ${m[1]}`);
    }
  };
  auth(col.info.name, col.auth);
  rows(col.info.name, 'variable', col.variable);
  walk(col.item, '');
  return found;
}

export const exportCollection = (col: Collection): string => `${JSON.stringify({ ...col, info: { ...col.info, schema: SCHEMA } }, null, 2)}\n`;
