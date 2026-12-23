// Sign-in state, host capabilities and the desktop forwarding of reads.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { hostStatus, signIn, csrfToken } from '../src/auth';
import { bridgeCapabilities, canAct, canGit, resetBridgeCache, runBridge, WHY_NO_BRIDGE } from '../src/bridge';
import { api, apiBase, ApiError } from '../src/api';

const reply = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

/** Fakes a host; records each request as "METHOD path csrf". */
function fakeHost(routes: Record<string, () => Response>) {
  const seen: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    seen.push(`${init.method ?? 'GET'} ${url} ${(init.headers as any)?.['x-csrf-token'] ?? ''}`.trim());
    const route = routes[url];
    return route ? route() : reply(404, 'nothing');
  });
  return seen;
}

afterEach(async () => { vi.unstubAllGlobals(); });

describe('web host sign-in', () => {
  it('treats a static site as a host without sign-in', async () => {
    fakeHost({ '/auth/status': () => reply(200, '<!doctype html>') });
    expect(await hostStatus()).toBeNull();
  });

  it('keeps the CSRF token and sends it with actions', async () => {
    const seen = fakeHost({
      '/auth/login': () => reply(200, { ok: true, csrf: 'token-1' }),
      '/bridge/run': () => reply(200, { ok: true, output: 'done' }),
    });
    expect((await signIn('owner', 'correct horse battery')).ok).toBe(true);
    expect(csrfToken()).toBe('token-1');
    expect((await runBridge({ op: 'status' })).output).toBe('done');
    expect(seen).toContain('POST /bridge/run token-1');
  });

  it('greys actions out with a sign-in reason while signed out', async () => {
    fakeHost({ '/auth/status': () => reply(200, { auth: true, hasOwner: true, signedIn: false }) });
    resetBridgeCache();
    await bridgeCapabilities();
    expect(canAct()).toBe(false);
    expect(canGit()).toBe(false);
    expect(WHY_NO_BRIDGE).toMatch(/Sign in/);
  });

  it('allows Git without rad', async () => {
    fakeHost({
      '/auth/status': () => reply(200, { auth: true, hasOwner: true, signedIn: true, csrf: 'x' }),
      '/bridge/status': () => reply(200, { ok: false, rad: false, git: true }),
    });
    resetBridgeCache();
    await bridgeCapabilities();
    expect(canGit()).toBe(true);
    expect(canAct()).toBe(false);
    expect(WHY_NO_BRIDGE).not.toMatch(/Sign in/);
  });
});

describe('desktop remote host', () => {
  it('reads through the desktop app and reports its refusals', async () => {
    const asked: string[] = [];
    vi.stubGlobal('materialRadicle', {
      hosts: { api: async (path: string) => { asked.push(path); return path.endsWith('/node') ? { status: 200, body: { id: 'z6Mk' }, url: 'u' } : { status: 401, body: { error: 'Sign in to read from this host.' }, url: 'u' }; } },
      bridge: { capabilities: async () => ({ git: true, rad: true, docker: false, hostUrl: 'https://radicle.example' }) },
    });
    expect((await api.node()).id).toBe('z6Mk');
    await expect(api.stats()).rejects.toMatchObject({ status: 401, message: 'Sign in to read from this host.' } satisfies Partial<ApiError>);
    expect(asked).toEqual(['/api/v1/node', '/api/v1/stats']);
    resetBridgeCache();
    await bridgeCapabilities();
    expect(apiBase()).toBe('https://radicle.example');
  });

  it('fetches directly when this computer is selected', async () => {
    fakeHost({ '/api/v1/stats': () => reply(200, { repos: { total: 3 } }) });
    vi.stubGlobal('materialRadicle', { hosts: { api: async () => null }, bridge: { capabilities: async () => ({ git: true, rad: false, docker: false }) } });
    resetBridgeCache();
    await bridgeCapabilities();
    expect((await api.stats()).repos).toBe(3);
    expect(apiBase()).toBe('');
  });
});
