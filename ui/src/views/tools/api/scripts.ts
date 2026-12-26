// Request scripts, in the Postman shape (an item's event list with "prerequest" and "test"), run in
// a Web Worker with no network, no storage and a time limit. They see the variables, the request
// and, for test scripts, the answer, and can set variables and record test results through `pm`.
import type { PmItem } from './store';
import type { Answer } from './send';

export type ScriptKind = 'prerequest' | 'test';
export interface ScriptResult { tests: { name: string; passed: boolean; error?: string }[]; logs: string[]; vars: Record<string, string>; error?: string }

export function scriptOf(item: PmItem | undefined, kind: ScriptKind): string {
  const ev = (Array.isArray(item?.event) ? item!.event : []) as { listen?: string; script?: { exec?: string[] | string } }[];
  const exec = ev.find((e) => e?.listen === kind)?.script?.exec;
  return Array.isArray(exec) ? exec.join('\n') : typeof exec === 'string' ? exec : '';
}

export function setScript(item: PmItem, kind: ScriptKind, code: string): void {
  const ev = ((Array.isArray(item.event) ? item.event : []) as { listen?: string; script?: unknown }[]).filter((e) => e?.listen !== kind);
  if (code.trim()) ev.push({ listen: kind, script: { type: 'text/javascript', exec: code.split('\n') } });
  item.event = ev;
}

// The worker's own code. Network, storage and loading other code are taken away before the
// script runs; the script gets a frozen copy of what it may read.
const WORKER = `
for (const k of ['fetch','XMLHttpRequest','WebSocket','EventSource','importScripts','indexedDB','caches','BroadcastChannel','navigator']) { try { Object.defineProperty(self, k, { value: undefined, configurable: false }); } catch {} }
self.onmessage = (e) => {
  const { code, vars, request, response } = e.data;
  const tests = []; const logs = []; const out = { ...vars };
  const str = (v) => { try { return typeof v === 'string' ? v : JSON.stringify(v); } catch { return String(v); } };
  const console = { log: (...a) => logs.push(a.map(str).join(' ')), info: (...a) => logs.push(a.map(str).join(' ')), warn: (...a) => logs.push('warning: ' + a.map(str).join(' ')), error: (...a) => logs.push('error: ' + a.map(str).join(' ')) };
  const deepEq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const expect = (v) => { const fail = (m) => { throw new Error(m); }; const to = {
    equal: (x) => (v === x ? 0 : fail('expected ' + str(v) + ' to equal ' + str(x))),
    eql: (x) => (deepEq(v, x) ? 0 : fail('expected ' + str(v) + ' to deeply equal ' + str(x))),
    include: (x) => ((typeof v === 'string' || Array.isArray(v)) && v.includes(x) ? 0 : fail('expected ' + str(v) + ' to include ' + str(x))),
    exist: () => (v !== undefined && v !== null ? 0 : fail('expected a value')),
    be: { above: (x) => (v > x ? 0 : fail('expected ' + v + ' to be above ' + x)), below: (x) => (v < x ? 0 : fail('expected ' + v + ' to be below ' + x)), ok: () => (v ? 0 : fail('expected a true value')), a: (t) => (typeof v === t ? 0 : fail('expected a ' + t)) },
    have: { property: (p) => (v && typeof v === 'object' && p in v ? 0 : fail('expected the property ' + p)), status: (n) => (v && v.code === n ? 0 : fail('expected status ' + n + ', got ' + (v && v.code))) },
  }; to.not = { equal: (x) => (v !== x ? 0 : fail('expected ' + str(v) + ' not to equal ' + str(x))) }; return { to }; };
  const store = { get: (k) => out[k], set: (k, val) => { out[String(k)] = String(val); }, unset: (k) => { delete out[k]; }, has: (k) => k in out };
  const pm = Object.freeze({
    environment: store, variables: store, collectionVariables: store, globals: store,
    request: Object.freeze(request),
    response: response ? Object.freeze({ code: response.status, status: response.statusText, responseTime: response.ms, headers: Object.freeze({ get: (n) => (response.headers.find(([k]) => k.toLowerCase() === String(n).toLowerCase()) || [])[1] }), text: () => response.body, json: () => JSON.parse(response.body), to: { have: { status: (n) => { if (response.status !== n) throw new Error('expected status ' + n + ', got ' + response.status); } } } }) : undefined,
    test: (name, fn) => { try { fn(); tests.push({ name: String(name), passed: true }); } catch (err) { tests.push({ name: String(name), passed: false, error: String(err && err.message || err) }); } },
    expect,
  });
  try { new Function('pm', 'console', '"use strict";\\n' + code)(pm, console); postMessage({ tests, logs, vars: out }); }
  catch (err) { postMessage({ tests, logs, vars: out, error: String(err && err.message || err) }); }
};`;

let url: string | null = null;

/** Runs one script; it is stopped after `ms` milliseconds. */
export function runScript(code: string, data: { vars: Record<string, string>; request: { method: string; url: string; headers: [string, string][] }; response?: Answer }, ms = 2000): Promise<ScriptResult> {
  if (!code.trim()) return Promise.resolve({ tests: [], logs: [], vars: data.vars });
  url ??= URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
  return new Promise((done) => {
    const w = new Worker(url!);
    const timer = setTimeout(() => { w.terminate(); done({ tests: [], logs: [], vars: data.vars, error: `The script ran longer than ${ms / 1000} seconds and was stopped.` }); }, ms);
    w.onmessage = (e) => { clearTimeout(timer); w.terminate(); done(e.data as ScriptResult); };
    w.onerror = (e) => { clearTimeout(timer); w.terminate(); done({ tests: [], logs: [], vars: data.vars, error: e.message }); };
    w.postMessage({ code, vars: data.vars, request: data.request, response: data.response });
  });
}

// ---------- mocks: answers from saved examples, without sending ----------

export interface Example { name: string; code: number; status: string; header: { key: string; value: string }[]; body: string; originalRequest?: { method: string; url: string } }

export function examplesOf(item: PmItem | undefined): Example[] {
  return (Array.isArray(item?.response) ? item!.response : []).filter((r: any) => r && typeof r === 'object') as Example[];
}

export function saveExample(item: PmItem, a: Answer, method: string, address: string, name = `${a.status} ${a.statusText}`.trim()): void {
  const list = examplesOf(item).filter((e) => e.name !== name);
  list.push({ name, code: a.status, status: a.statusText, header: a.headers.map(([key, value]) => ({ key, value })), body: a.body, originalRequest: { method, url: address } });
  item.response = list.slice(-20);
}

/** The answer a mock gives: the saved example for this method (the newest), or nothing. */
export function mockAnswer(item: PmItem | undefined, method: string): Answer | null {
  const list = examplesOf(item);
  const e = [...list].reverse().find((x) => !x.originalRequest || x.originalRequest.method === method) ?? null;
  if (!e) return null;
  return { status: e.code, statusText: `${e.status} (mock)`.trim(), ms: 0, size: new TextEncoder().encode(e.body ?? '').length, truncated: false, headers: (e.header ?? []).map((h) => [h.key, h.value]), body: e.body ?? '', binary: false, redirects: [] };
}
