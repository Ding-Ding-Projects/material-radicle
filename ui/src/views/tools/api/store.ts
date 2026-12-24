// Collections are kept in the Postman 2.1 shape, so import and export lose nothing that was read.
import host from '../../../../../docs/postman/material-radicle.postman_collection.json';
import type { Auth, RequestSpec, Row } from '../../../../../server/src/api-build.mjs';

export interface PmItem { name: string; item?: PmItem[]; request?: any; event?: unknown[]; 'x-checks'?: Check[]; [k: string]: unknown }
export interface Collection { info: { name: string; schema?: string; description?: string; [k: string]: unknown }; item: PmItem[]; variable?: { key: string; value: string }[]; [k: string]: unknown }
export interface Check { kind: 'status' | 'contains' | 'json' | 'time'; path?: string; value: string }
export interface Environment { name: string; vars: Row[] }
export interface Sent { at: number; name: string; method: string; url: string; status: number; ms: number; error?: string }
export interface Data { collections: Collection[]; environments: Environment[]; env: string; history: Sent[] }

export const SCHEMA = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
export const HOST_COLLECTION = host as unknown as Collection;
const KEY = 'material-radicle.api.v1';

const fresh = (): Data => ({ collections: [], environments: [], env: '', history: [] });

export function loadData(): Data {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!v || !Array.isArray(v.collections)) return fresh();
    return { ...fresh(), ...v };
  } catch { return fresh(); }
}
export function saveData(d: Data): void {
  d.history = d.history.slice(0, 100);
  localStorage.setItem(KEY, JSON.stringify(d));
}

/** Where a request sits: the collection number (-1 is the host's own, read only) and the path inside it. */
export const collectionAt = (d: Data, c: number): Collection | undefined => (c < 0 ? HOST_COLLECTION : d.collections[c]);
export function itemAt(col: Collection | undefined, path: number[]): PmItem | undefined {
  let list = col?.item;
  let found: PmItem | undefined;
  for (const i of path) { found = list?.[i]; list = found?.item; }
  return found;
}

const list = (rows: any): { key: string; value: string; on: boolean }[] => (Array.isArray(rows) ? rows : []).map((r) => ({ key: String(r.key ?? ''), value: String(r.value ?? ''), on: !r.disabled }));
const authValue = (rows: any, key: string): string => String((Array.isArray(rows) ? rows.find((r: any) => r.key === key)?.value : rows?.[key]) ?? '');

export function toSpec(item: PmItem): RequestSpec {
  const r = typeof item.request === 'string' ? { method: 'GET', url: item.request } : item.request ?? {};
  const url = typeof r.url === 'string' ? r.url : String(r.url?.raw ?? '');
  const query = list(r.url?.query);
  const a = r.auth ?? {};
  const auth: Auth = a.type === 'bearer' ? { type: 'bearer', token: authValue(a.bearer, 'token') }
    : a.type === 'basic' ? { type: 'basic', username: authValue(a.basic, 'username'), password: authValue(a.basic, 'password') }
      : a.type === 'apikey' ? { type: 'apikey', key: authValue(a.apikey, 'key'), value: authValue(a.apikey, 'value'), in: authValue(a.apikey, 'in') === 'query' ? 'query' : 'header' }
        : { type: 'none' };
  const b = r.body;
  const body = b?.mode === 'raw' ? { mode: b.options?.raw?.language === 'json' ? 'json' as const : 'text' as const, text: String(b.raw ?? '') }
    : b?.mode === 'urlencoded' ? { mode: 'form' as const, form: list(b.urlencoded) }
      : { mode: 'none' as const };
  return { method: String(r.method ?? 'GET').toUpperCase(), url: query.length ? url.split('?')[0] : url, params: query, headers: list(r.header), auth, body };
}

/** Writes an edited request back over the item, keeping what this app does not edit. */
export function fromSpec(item: PmItem, spec: RequestSpec): void {
  const rows = (x: Row[] | undefined) => (x ?? []).filter((r) => r.key || r.value).map((r) => ({ key: r.key, value: r.value, ...(r.on === false ? { disabled: true } : {}) }));
  const q = rows(spec.params);
  const shown = q.filter((r) => !('disabled' in r)).map((r) => `${r.key}=${r.value}`).join('&');
  const kv = (o: Record<string, string | undefined>) => Object.entries(o).map(([key, value]) => ({ key, value: value ?? '', type: 'string' }));
  const a = spec.auth ?? { type: 'none' };
  const old = typeof item.request === 'object' ? item.request : {};
  const b = spec.body ?? { mode: 'none' };
  item.request = {
    ...old,
    method: spec.method,
    url: q.length ? { raw: `${spec.url}${shown ? `?${shown}` : ''}`, query: q } : { raw: spec.url },
    header: rows(spec.headers),
    auth: a.type === 'bearer' ? { type: 'bearer', bearer: kv({ token: a.token }) }
      : a.type === 'basic' ? { type: 'basic', basic: kv({ username: a.username, password: a.password }) }
        : a.type === 'apikey' ? { type: 'apikey', apikey: kv({ key: a.key, value: a.value, in: a.in ?? 'header' }) }
          : { type: 'noauth' },
    body: b.mode === 'json' || b.mode === 'text' ? { mode: 'raw', raw: b.text ?? '', options: { raw: { language: b.mode === 'json' ? 'json' : 'text' } } }
      : b.mode === 'form' ? { mode: 'urlencoded', urlencoded: rows(b.form) }
        : old.body && !['raw', 'urlencoded'].includes(old.body.mode) ? old.body : undefined,
  };
}

/** Collection variables, then the environment over them. */
export function variables(col: Collection | undefined, env: Environment | undefined, base: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const v of col?.variable ?? []) if (v.key && v.value) out[v.key] = v.value;
  if (col === HOST_COLLECTION) out.base = base;
  for (const v of env?.vars ?? []) if (v.on !== false && v.key) out[v.key] = v.value;
  return out;
}
