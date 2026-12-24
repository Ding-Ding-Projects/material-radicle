// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from 'lit';
import { PAGES } from '../src/pages';
import { buildCommands } from '../src/commands';
import { TOOLS } from '../src/views/tools/registry';
import { view } from '../src/views/tools/api/view';
import { view as models, recent } from '../src/views/tools/models/view';
import { HOST_COLLECTION, toSpec, fromSpec, variables, itemAt } from '../src/views/tools/api/store';
import { importCollection, exportCollection, secretsIn } from '../src/views/tools/api/exchange';
import { LANGUAGES } from '../src/views/tools/api/snippets';
import { runCheck } from '../src/views/tools/api/send';
import { buildRequest } from '../../server/src/api-build.mjs';

const page = (params: string[]) => {
  const el = document.createElement('div');
  render(view(params, () => {}), el);
  return el;
};

describe('the Tools page', () => {
  it('is reachable from the page list and the search, with both tools', () => {
    expect(PAGES.map((p) => p.id)).toContain('tools');
    expect(TOOLS.map((x) => x.id)).toEqual(expect.arrayContaining(['api', 'models']));
    const ids = buildCommands().map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['page:tools', 'action:tool-api', 'action:tool-models']));
    expect(typeof models).toBe('function');
  });
  it('draws every section of the API client with the host collection', () => {
    for (const s of ['requests', 'variables', 'runs', 'share', 'docs', 'history', 'allowed']) expect(page([s]).querySelector('.sub-tabs a.active')).toBeTruthy();
    expect(page(['requests']).textContent).toContain('List repositories');
  });
});

describe('requests', () => {
  const item = () => ({ name: 'x', event: [{ listen: 'test' }], request: { method: 'POST', url: { raw: 'https://api.example.org/a?q=1', query: [{ key: 'q', value: '1' }, { key: 'off', value: '2', disabled: true }] }, header: [{ key: 'X-A', value: '{{v}}' }], auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}' }] }, body: { mode: 'raw', raw: '{"a":"{{v}}"}', options: { raw: { language: 'json' } } }, description: 'kept' } });

  it('survive a round trip through the Postman shape', () => {
    const it0 = item();
    const spec = toSpec(it0);
    fromSpec(it0, spec);
    expect(toSpec(it0)).toEqual(spec);
    expect((it0.request as any).description).toBe('kept');
    expect(it0.event).toHaveLength(1);
  });
  it('fill variables, with the environment over the collection', () => {
    const vars = variables({ info: { name: 'c' }, item: [], variable: [{ key: 'v', value: 'col' }] }, { name: 'e', vars: [{ key: 'v', value: 'env' }] }, '');
    const b = buildRequest(toSpec(item()), vars);
    expect(b.url).toBe('https://api.example.org/a?q=1');
    expect(b.headers['X-A']).toBe('env');
    expect(b.headers.Authorization).toBe('Bearer {{token}}');
    expect(b.missing).toEqual(['token']);
  });
  it('are written in thirteen or more languages that keep a secret as its name', () => {
    expect(LANGUAGES.length).toBeGreaterThanOrEqual(13);
    const built = buildRequest(toSpec(item()), { v: "it's" });
    for (const [, name, make] of LANGUAGES) expect(make(built), name).toContain('{{token}}');
  });
  it('check an answer', () => {
    const a = { status: 200, statusText: 'OK', ms: 5, size: 1, truncated: false, headers: [], binary: false, redirects: [], body: '{"items":[{"n":"a"}]}' };
    expect(runCheck({ kind: 'status', value: '200' }, a)).toBe(true);
    expect(runCheck({ kind: 'json', path: 'items[0].n', value: 'a' }, a)).toBe(true);
    expect(runCheck({ kind: 'json', path: 'items.constructor', value: 'a' }, a)).toBe(false);
    expect(runCheck({ kind: 'time', value: '1' }, a)).toBe(false);
  });
});

describe('import and export', () => {
  it('will not export a typed-in secret, and allows a variable', () => {
    const col = { info: { name: 'c' }, item: [{ name: 'r', request: { method: 'GET', url: { raw: 'https://u:pw@example.org' }, header: [{ key: 'Authorization', value: 'Bearer abc123' }], body: { mode: 'raw', raw: '{"password":"hunter2"}' } } }] };
    expect(secretsIn(col)).toHaveLength(3);
    expect(secretsIn(HOST_COLLECTION)).toEqual([]);
  });
  it('reads a Postman file, counts scripts and refuses anything else', () => {
    const r = importCollection(exportCollection(HOST_COLLECTION));
    expect(r.requests).toBeGreaterThan(25);
    expect(itemAt(r.collection, [0, 0])?.name).toBe('Health');
    expect(() => importCollection('{"a":1}')).toThrow('format');
    expect(() => importCollection('nope')).toThrow('json');
  });
});

describe('what an imported file cannot do', () => {
  const file = (more: object) => JSON.stringify({ info: { name: 'c', schema: 'https://schema.getpostman.com/json/collection/v2.0.0/collection.json' }, item: [], ...more });

  it('cannot break the page with empty entries', () => {
    const r = importCollection(file({ variable: {}, item: [null, { name: 'r', 'x-checks': [null], request: { url: 'https://example.org', header: [null] } }] }));
    expect(() => toSpec(r.collection.item[0])).not.toThrow();
    expect(() => variables(r.collection, undefined, '')).not.toThrow();
    expect(() => secretsIn(r.collection)).not.toThrow();
  });
  it('cannot carry a typed-in secret out in an older or hidden place', () => {
    const col = (request: any, more: object = {}) => ({ info: { name: 'c' }, item: [{ name: 'r', request, ...more }] });
    expect(secretsIn(col({ url: 'https://example.org', auth: { type: 'bearer', bearer: { token: 'abc123' } } }))).toHaveLength(1);
    expect(secretsIn(col('https://example.org/a?api_key=abc123'))).toHaveLength(1);
    expect(secretsIn(col({ url: 'https://example.org', header: 'Accept: */*\nAuthorization: Bearer abc123' }))).toHaveLength(1);
    expect(secretsIn(col({ url: 'https://example.org', body: { mode: 'formdata', formdata: [{ key: 'password', value: 'abc123' }] } }))).toHaveLength(1);
    expect(secretsIn(col({ url: 'https://example.org', body: { mode: 'raw', raw: 'user=a&password=abc123' } }))).toHaveLength(1);
    expect(secretsIn(col({ url: 'https://example.org' }, { response: [{ originalRequest: { url: 'https://example.org', header: [{ key: 'Cookie', value: 's=1' }] }, header: [{ key: 'Set-Cookie', value: 's=1' }] }] }))).toHaveLength(2);
    expect(secretsIn(col({ url: 'https://example.org?token={{t}}', auth: { type: 'oauth2', oauth2: [{ key: 'tokenType', value: 'Bearer' }, { key: 'accessTokenUrl', value: 'https://example.org/t' }] } }))).toEqual([]);
  });
  it('cannot end a PowerShell string early with a curly quote', () => {
    const made = LANGUAGES.find((l) => l[0] === 'powershell')![2]({ method: 'GET', url: 'https://example.org/\u2019; calc', headers: {}, body: undefined, missing: [] });
    expect(made).toContain('\u2019\u2019; calc');
  });
  it('a long chat keeps the newest turns small enough to send', () => {
    const turns = Array.from({ length: 40 }, (_x, n) => ({ n, content: 'x'.repeat(10_000) }));
    const kept = recent(turns);
    expect(kept.at(-1)!.n).toBe(39);
    expect(JSON.stringify(kept).length).toBeLessThan(110_000);
    expect(recent([{ content: 'x'.repeat(200_000) }])).toHaveLength(1);
  });
});
