// Sign-in against the web host that serves the app. The session is an HttpOnly cookie the page
// cannot read; the page only keeps the CSRF token, in memory.
import { apiBase } from './api';

export interface HostStatus {
  hasOwner: boolean;
  signedIn: boolean;
  user?: string;
  requireSignInToRead: boolean;
}
export interface AuthResult { ok: boolean; error?: string }

let csrf = '';
export function csrfToken(): string { return csrf; }

/** The host's sign-in state, or null when this server has no sign-in (a static site, or no server). */
export async function hostStatus(): Promise<HostStatus | null> {
  const res = await fetch(`${apiBase()}/auth/status`, { headers: { accept: 'application/json' } });
  let body: any = null;
  try { body = await res.json(); } catch { /* a static page answered */ }
  if (res.status >= 500) throw new Error(body?.error ?? `The host answered ${res.status}.`);
  if (!res.ok || body?.auth !== true) return null;
  csrf = String(body.csrf ?? '');
  return { hasOwner: Boolean(body.hasOwner), signedIn: Boolean(body.signedIn), user: body.user, requireSignInToRead: Boolean(body.requireSignInToRead) };
}

async function post(path: string, payload: unknown): Promise<AuthResult> {
  try {
    const res = await fetch(`${apiBase()}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(csrf ? { 'x-csrf-token': csrf } : {}) }, body: JSON.stringify(payload) });
    let body: any = null;
    try { body = await res.json(); } catch { /* not the host */ }
    if (!res.ok || !body?.ok) return { ok: false, error: body?.error ?? `The host answered ${res.status}.` };
    if (typeof body.csrf === 'string') csrf = body.csrf;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `The host could not be reached. ${e instanceof Error ? e.message : ''}`.trim() };
  }
}

export const register = (username: string, password: string) => post('/auth/register', { username, password });
export const signIn = (username: string, password: string) => post('/auth/login', { username, password });
export async function signOut(): Promise<AuthResult> {
  const r = await post('/auth/logout', {});
  if (r.ok) csrf = '';
  return r;
}
export const changePassword = (current: string, next: string) => post('/auth/password', { current, next });
export const setRequireSignInToRead = (on: boolean) => post('/auth/settings', { requireSignInToRead: on });
