// Sends through the host or desktop app when there is one. Without one the browser sends it itself,
// with the browser's own limits, and no secrets.
import { buildRequest, type RequestSpec } from '../../../../../server/src/api-build.mjs';
import { askBridge, capabilities } from '../../../bridge';
import { isDemo } from '../../../api';
import { t, tf } from '../../../i18n';
import type { Check } from './store';

export interface Answer { status: number; statusText: string; ms: number; size: number; truncated: boolean; headers: [string, string][]; body: string; binary: boolean; redirects: { status: number; to: string }[] }
export interface Outcome { answer?: Answer; error?: string; refused?: string }

export const hasHost = (): boolean => !isDemo() && capabilities().state === 'ready';

export async function sendRequest(spec: RequestSpec, vars: Record<string, string>): Promise<Outcome> {
  if (hasHost()) {
    try {
      const r = await askBridge({ op: 'api-send', request: spec, vars });
      if (r.ok) return { answer: JSON.parse(r.output) };
      return { error: r.error, refused: r.output ? JSON.parse(r.output).refused : undefined };
    } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  }
  const built = buildRequest(spec, vars);
  if (built.missing.length) return { error: tf('api.missing', { names: built.missing.join(', ') }) };
  if (!/^https?:\/\//i.test(built.url)) return { error: t('api.badAddress') };
  const started = Date.now();
  try {
    const res = await fetch(built.url, { method: built.method, headers: built.headers, body: built.body, credentials: 'omit', signal: AbortSignal.timeout(30_000) });
    const all = await res.text();
    const body = all.slice(0, 2 * 1024 * 1024);
    return { answer: { status: res.status, statusText: res.statusText, ms: Date.now() - started, size: new TextEncoder().encode(all).length, truncated: all.length > body.length, headers: [...res.headers], body, binary: false, redirects: [] } };
  } catch {
    return { error: t('api.browserBlocked') };
  }
}

function jsonAt(body: string, path: string): unknown {
  let v: any = JSON.parse(body);
  for (const part of path.split(/[.[\]]+/).filter(Boolean)) v = v === null || typeof v !== 'object' ? undefined : Object.hasOwn(v, part) ? v[part] : undefined;
  return v;
}

export function runCheck(c: Check, a: Answer): boolean {
  if (c.kind === 'status') return String(a.status) === c.value.trim();
  if (c.kind === 'contains') return a.body.includes(c.value);
  if (c.kind === 'time') return a.ms <= Number(c.value);
  try {
    const found = jsonAt(a.body, c.path ?? '');
    return found !== undefined && (typeof found === 'object' ? JSON.stringify(found) : String(found)) === c.value;
  } catch { return false; }
}
