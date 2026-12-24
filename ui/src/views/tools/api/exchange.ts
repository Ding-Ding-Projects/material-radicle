// Import and export of Postman 2.1 collections. An export never leaves with a typed-in secret.
import { Collection, PmItem, SCHEMA } from './store';

export const IMPORT_LIMIT = 2 * 1024 * 1024;

export function importCollection(text: string): { collection: Collection; requests: number; scripts: number } {
  if (text.length > IMPORT_LIMIT) throw new Error('large');
  let v: any;
  // Empty entries, and a list that is not a list, would break the page that draws them.
  try {
    v = JSON.parse(text, (key, value) => {
      if (Array.isArray(value)) return value.filter((x) => x !== null);
      return (key === 'variable' || key === 'x-checks') && !Array.isArray(value) ? undefined : value;
    });
  } catch { throw new Error('json'); }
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
  const item = walk(v.item, 0);
  return { collection: { ...v, info: { ...v.info, name: String(v.info.name) }, item }, requests, scripts };
}

const SENSITIVE = /(authorization|api[-_]?key|access[-_]?key|token|secret|password|passwd|passphrase|cookie)/i;
// Names that only say where or how a token is used.
const NOT_A_VALUE = /(url|uri|type|name|endpoint|addTokenTo)$/i;
const typedIn = (value: unknown) => {
  const s = String(value ?? '').replace(/^(bearer|basic|token)\s+/i, '').trim();
  return s !== '' && !/^\{\{[\w.-]+\}\}$/.test(s);
};

/** Where a collection holds a secret as plain text, as "Folder / Request: field". */
export function secretsIn(col: Collection): string[] {
  const found: string[] = [];
  const check = (where: string, label: string, key: unknown, value: unknown) => {
    const k = String(key ?? '');
    if (SENSITIVE.test(k) && !NOT_A_VALUE.test(k) && typeof value !== 'object' && typedIn(value)) found.push(`${where}: ${label} ${k}`);
  };
  const rows = (where: string, label: string, list: any) => {
    // Postman 2.0 may keep headers as one block of text.
    if (typeof list === 'string') for (const line of list.split('\n')) check(where, label, line.split(':')[0], line.slice(line.indexOf(':') + 1));
    for (const r of Array.isArray(list) ? list : []) check(where, label, r?.key, r?.value);
  };
  // Version 2.1 keeps sign-in settings as a list, version 2.0 as an object.
  const auth = (where: string, a: any) => {
    const kept = a?.[a?.type];
    const pairs: [unknown, unknown][] = Array.isArray(kept) ? kept.map((r: any) => [r?.key, r?.value]) : Object.entries(kept ?? {});
    for (const [key, value] of pairs) {
      if (key === 'value') { if (typedIn(value)) found.push(`${where}: sign in value`); } else check(where, 'sign in', key, value);
    }
  };
  const address = (where: string, url: any) => {
    const raw = String(typeof url === 'string' ? url : url?.raw ?? '');
    if (/^([a-z]+:)?\/\/[^/?#]*:[^/?#{}]+@/i.test(raw)) found.push(`${where}: password in the address`);
    const query = url?.query?.length ? url.query : [...(raw.split('#')[0].split('?')[1] ?? '').split('&')].map((p) => ({ key: p.split('=')[0], value: p.slice(p.indexOf('=') + 1 || p.length) }));
    rows(where, 'parameter', query);
    rows(where, 'path value', url?.variable);
  };
  const text = (where: string, body: unknown) => {
    const s = String(body ?? '');
    for (const m of s.matchAll(/"([^"]*)"\s*:\s*"([^"]*)"/g)) check(where, 'body', m[1], m[2]);
    if (!/^\s*[{[<]/.test(s)) for (const m of s.matchAll(/(?:^|&)([^=&\s]+)=([^&]*)/g)) check(where, 'body', m[1], m[2]);
  };
  const request = (where: string, r: any) => {
    if (typeof r === 'string') return address(where, r);
    auth(where, r?.auth);
    address(where, r?.url);
    rows(where, 'header', r?.header);
    rows(where, 'form field', r?.body?.urlencoded);
    rows(where, 'form field', r?.body?.formdata);
    text(where, r?.body?.raw);
    text(where, r?.body?.graphql?.variables);
    check(where, 'certificate', 'passphrase', r?.certificate?.passphrase);
    check(where, 'proxy', 'password', r?.proxy?.password);
  };
  const walk = (items: PmItem[], prefix: string) => {
    for (const i of items) {
      const where = prefix + i.name;
      auth(where, i.auth);
      rows(where, 'variable', i.variable);
      if (i.item) { walk(i.item, `${where} / `); continue; }
      request(where, i.request);
      // Saved example answers keep a copy of the request they were made with.
      for (const example of Array.isArray(i.response) ? i.response : []) {
        request(`${where} / example`, example?.originalRequest);
        rows(`${where} / example`, 'header', example?.header);
      }
    }
  };
  auth(col.info.name, col.auth);
  rows(col.info.name, 'variable', col.variable);
  walk(col.item, '');
  return [...new Set(found)];
}

export const exportCollection = (col: Collection): string => `${JSON.stringify({ ...col, info: { ...col.info, schema: SCHEMA } }, null, 2)}\n`;
