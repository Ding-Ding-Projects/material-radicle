// Saved hosts and their sessions, kept in the main process. The page asks by host id; it never
// sees a session cookie or a CSRF token, and no password passes through it. Requests are made
// here, so the host needs no cross-origin access for the desktop app.
import { networkInterfaces } from 'node:os';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const LOCAL = 'local';
export const LEVEL = 5; // the host level this app needs, see server/src/auth.mjs
const REPOS_LEVEL = 2; // below this a host cannot make new repositories at all
const LOOPBACK = /^(localhost|127(\.\d{1,3}){3}|\[::1\])$/;
/** Whether a host name means this computer: loopback, or an address one of its networks gave it. */
export const isHere = (name, networks = networkInterfaces()) => LOOPBACK.test(name) || Object.values(networks).flat().some((a) => a?.address === name.replace(/^\[|\]$/g, ''));
const SHORT = 8000;
const LONG = 6 * 60_000; // cloning a large repository takes a while

/** The origin of a typed host address. Throws with a message the person can act on. */
export function hostOrigin(input) {
  const typed = String(input ?? '').trim();
  let url;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`); }
  catch { throw new Error('That is not a web address. Use the form https://host:port.'); }
  if (!typed || (url.protocol !== 'http:' && url.protocol !== 'https:')) throw new Error('Use an http or https address.');
  if (url.username || url.password) throw new Error('Leave the name and password out of the address; you are asked for them separately.');
  if (url.pathname !== '/' || url.search || url.hash) throw new Error('Give only the address and port, without a path.');
  return url.origin;
}

export function isInsecure(origin) {
  const url = new URL(origin);
  return url.protocol === 'http:' && !LOOPBACK.test(url.hostname);
}

const NOTHING_SAVED = { get: () => null, set: async () => false, delete: async () => {} };

export async function createHosts({ file, fetchImpl = fetch, credentials = NOTHING_SAVED }) {
  const sessions = new Map();
  const signingIn = new Map();
  let state = { active: LOCAL, hosts: [] };
  try {
    const saved = JSON.parse(await readFile(file, 'utf8'));
    const hosts = (saved.hosts ?? []).filter((h) => typeof h.id === 'string' && typeof h.name === 'string' && typeof h.url === 'string');
    state = { hosts, active: hosts.some((h) => h.id === saved.active) ? saved.active : LOCAL };
  } catch { /* first run, or an unreadable file: start with this computer only */ }

  async function save() {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(state, null, 2), { mode: 0o600 });
  }

  const find = (id) => state.hosts.find((h) => h.id === id);
  const need = (id) => {
    const host = find(id);
    if (!host) throw new Error('That host is no longer saved.');
    return host;
  };

  /** The upload address for a piece of a file, or null for any other action. */
  function pieceAddress(op) {
    if (!(op?.data instanceof Uint8Array) || !Number.isSafeInteger(op.offset) || op.offset < 0) return null;
    const id = String(op.id ?? '');
    if (op.op === 'upload-piece' && /^[A-Za-z0-9_-]{6,64}$/.test(id)) return `/bridge/upload/${id}?offset=${op.offset}`;
    if (op.op === 'mc-world-piece' && /^[0-9a-f]{12}$/.test(id)) return `/bridge/minecraft-world/${id}?offset=${op.offset}`;
    if (op.op === 'work-file-piece' && /^[0-9a-f]{24}$/.test(id)) return `/bridge/workfile/${id}?offset=${op.offset}`;
    if (op.op === 'backup-piece' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.mrbackup$/.test(String(op.name ?? ''))) return `/bridge/backup/${op.name}?offset=${op.offset}`;
    return null;
  }

  async function request(host, method, path, body, timeout = SHORT) {
    const session = sessions.get(host.id);
    const response = await fetchImpl(`${host.url}${path}`, {
      method,
      redirect: 'error', // never carry the session or a password to another address
      signal: AbortSignal.timeout(timeout),
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        origin: host.url,
        ...(session ? { cookie: session.cookie, 'x-csrf-token': session.csrf } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let json = null;
    try { json = await response.json(); } catch { /* not this kind of host */ }
    if (response.status === 401 && path !== '/auth/login') sessions.delete(host.id);
    return { status: response.status, body: json, response };
  }

  const reason = (error) => (error?.name === 'TimeoutError' ? 'The host did not answer in time.' : `The host could not be reached: ${error?.cause?.message ?? error?.message ?? error}`);

  /** The host's sign-in state, or an error that says what is at that address. */
  async function statusOf(host) {
    let r;
    try { r = await request(host, 'GET', '/auth/status'); }
    catch (error) { return { ok: false, error: reason(error) }; }
    if (r.body?.auth !== true) return { ok: false, error: r.body?.error ?? 'That address did not answer as a Material Radicle host with sign-in. It may run an older version.' };
    if (!r.body.signedIn) sessions.delete(host.id);
    return { ok: true, ...r.body };
  }

  /** Takes the session out of a sign-in answer and keeps it here. */
  function keep(host, r) {
    if (r.status >= 300 || !r.body?.ok) return { ok: false, error: r.body?.error ?? `The host answered ${r.status}.` };
    const cookie = r.response.headers.getSetCookie()[0]?.split(';')[0];
    if (!cookie) return { ok: false, error: 'The host did not start a session.' };
    sessions.set(host.id, { cookie, csrf: r.body.csrf, user: r.body.user });
    return { ok: true };
  }

  async function send(host, path, body) {
    try { return keep(host, await request(host, 'POST', path, body)); }
    catch (error) { return { ok: false, error: reason(error) }; }
  }

  /** Like statusOf, and signs in again with the details saved for this host, if there are any. */
  async function currentStatus(host) {
    const status = await statusOf(host);
    if (!status.ok || !status.hasOwner || (status.signedIn && sessions.has(host.id))) return status;
    const account = credentials.get(host.id);
    if (!account) return status;
    // Another host can turn up at a saved address. The password is never offered to it.
    if (host.hostId && status.hostId !== host.hostId) return status;
    if (!signingIn.has(host.id)) {
      signingIn.set(host.id, (async () => {
        const r = await request(host, 'POST', '/auth/login', account);
        if (r.status === 401) await credentials.delete(host.id); // the password was changed elsewhere
        return keep(host, r);
      })().catch(() => ({ ok: false })).finally(() => signingIn.delete(host.id)));
    }
    return (await signingIn.get(host.id)).ok ? { ...status, signedIn: true } : status;
  }

  async function change(host, path, body) {
    if (!sessions.has(host.id)) return { ok: false, error: 'Sign in to this host first.' };
    try {
      const r = await request(host, 'POST', path, body);
      return r.body?.ok ? { ok: true } : { ok: false, error: r.body?.error ?? `The host answered ${r.status}.` };
    } catch (error) { return { ok: false, error: reason(error) }; }
  }

  return {
    activeHost: () => find(state.active) ?? null,
    /** For the phone apps, which save a file from the host themselves. The desktop app never hands this to its page. */
    sessionHeaders: () => { const s = sessions.get(state.active); return s ? { cookie: s.cookie, 'x-csrf-token': s.csrf } : {}; },
    addressOf: (id) => need(id).url,
    isLocal: (id) => LOOPBACK.test(new URL(need(id).url).hostname),
    /** Also true when the host is reached by this computer's own network address. */
    isHere: (id) => isHere(new URL(need(id).url).hostname),

    async list() {
      let learned = false;
      const hosts = await Promise.all(state.hosts.map(async (h) => {
        const status = await currentStatus(h);
        // Learn the id of a host saved before hosts had one, so a later address change can be checked.
        if (status.ok && typeof status.hostId === 'string' && !h.hostId) { h.hostId = status.hostId; learned = true; }
        const session = sessions.get(h.id);
        return { id: h.id, name: h.name, url: h.url, insecure: isInsecure(h.url), signedIn: Boolean(status.signedIn && session), user: session?.user, savedSignIn: Boolean(credentials.get(h.id)), requireSignInToRead: Boolean(status.requireSignInToRead) };
      }));
      if (learned) await save();
      return { active: state.active, hosts };
    },

    async add({ name, url } = {}) {
      let origin;
      try { origin = hostOrigin(url); } catch (error) { return { ok: false, error: error.message }; }
      const label = String(name ?? '').trim().slice(0, 60) || new URL(origin).host;
      if (state.hosts.some((h) => h.url === origin)) return { ok: false, error: 'That address is already saved.' };
      if (state.hosts.length >= 50) return { ok: false, error: 'Remove a host before adding another.' };
      const host = { id: randomUUID(), name: label, url: origin };
      const status = await statusOf(host);
      if (!status.ok) return status;
      if (typeof status.hostId === 'string') host.hostId = status.hostId;
      state.hosts.push(host);
      await save();
      return { ok: true, message: status.hasOwner ? `Added ${label}. Sign in to use its actions.` : `Added ${label}. It has no owner yet: sign in to create the owner account.` };
    },

    /** Saves a host the app started itself, without asking it anything. Returns its id. */
    async remember(name, url) {
      const origin = hostOrigin(url);
      const known = state.hosts.find((h) => h.url === origin);
      if (known) return known.id;
      const id = randomUUID();
      state.hosts.push({ id, name, url: origin });
      await save();
      return id;
    },

    /**
     * Changes a host's name or address. A new address is tested first. The saved sign-in goes on
     * being used there only when the host at the new address has the same host id; otherwise it
     * is dropped and never sent to the new address.
     */
    async edit(id, { name, url } = {}) {
      const host = find(id);
      if (!host) return { ok: false, error: 'That host is no longer saved.' };
      const label = String(name ?? '').trim().slice(0, 60) || host.name;
      let origin = host.url;
      if (url !== undefined && String(url).trim()) {
        try { origin = hostOrigin(url); } catch (error) { return { ok: false, error: error.message }; }
      }
      if (origin !== host.url && state.hosts.some((h) => h.id !== id && h.url === origin)) return { ok: false, error: 'Another saved host already has that address.' };
      if (origin === host.url) { host.name = label; await save(); return { ok: true, message: `Renamed to ${label}.` }; }
      const trial = { id: `trial-${id}`, name: label, url: origin };
      const status = await statusOf(trial);
      if (!status.ok) return { ok: false, error: `Nothing was changed: the new address did not answer as a Material Radicle host. ${status.error ?? ''}`.trim() };
      sessions.delete(trial.id);
      const same = typeof host.hostId === 'string' && host.hostId === status.hostId;
      if (!same) {
        sessions.delete(id);
        await credentials.delete(id);
      }
      host.name = label;
      host.url = origin;
      if (typeof status.hostId === 'string') host.hostId = status.hostId;
      await save();
      return { ok: true, message: same ? `Saved. ${label} is the same host at its new address, and you stay signed in.` : `Saved. The app could not tell that this is the same host, so sign in to ${label} again.` };
    },

    async remove(id) {
      const host = find(id);
      if (!host) return { ok: false, error: 'That host is no longer saved.' };
      if (sessions.has(id)) await change(host, '/auth/logout', {});
      sessions.delete(id);
      await credentials.delete(id);
      state.hosts = state.hosts.filter((h) => h.id !== id);
      if (state.active === id) state.active = LOCAL;
      await save();
      return { ok: true };
    },

    async select(id) {
      if (id !== LOCAL && !find(id)) return { ok: false, error: 'That host is no longer saved.' };
      state.active = id;
      await save();
      return { ok: true };
    },

    async test(id) {
      const host = find(id);
      if (!host) return { ok: false, error: 'That host is no longer saved.' };
      const started = Date.now();
      const status = await statusOf(host);
      if (!status.ok) return status;
      return { ok: true, message: `The host answered in ${Date.now() - started} ms. ${!status.hasOwner ? 'It has no owner yet.' : status.signedIn ? 'You are signed in.' : 'You are not signed in.'}` };
    },

    /** What the sign-in window has to ask for. */
    async prepareSignIn(id) {
      const host = need(id);
      const status = await statusOf(host);
      if (!status.ok) return status;
      return { ok: true, mode: status.hasOwner ? 'signin' : 'register', name: host.name, url: host.url, insecure: isInsecure(host.url), canStay: Boolean(credentials.canSave?.()) };
    },
    /** `stay` keeps the details, encrypted, so the app signs in again by itself; false forgets them. */
    async signIn(id, { username, password, register, stay } = {}) {
      const r = await send(need(id), register ? '/auth/register' : '/auth/login', { username, password });
      if (r.ok && stay === true) await credentials.set(id, { username, password });
      if (r.ok && stay === false) await credentials.delete(id);
      return r;
    },
    async changePassword(id, { current, next } = {}) {
      if (!sessions.has(id)) return { ok: false, error: 'Sign in to this host first.' };
      const r = await send(need(id), '/auth/password', { current, next });
      const account = credentials.get(id);
      if (r.ok && account) await credentials.set(id, { ...account, password: next });
      return r;
    },
    async signOut(id) {
      await credentials.delete(id); // otherwise the app would sign straight back in
      const r = await change(need(id), '/auth/logout', {});
      sessions.delete(id);
      return r;
    },
    setRequireSignIn: (id, on) => change(need(id), '/auth/settings', { requireSignInToRead: Boolean(on) }),

    /** Reads node data through the selected host. Null when this computer is selected. */
    async api(path) {
      const host = find(state.active);
      if (!host) return null;
      const target = new URL(String(path), host.url);
      if (target.origin !== host.url || !target.pathname.startsWith('/api/')) return { status: 400, body: { error: 'That address is not allowed.' }, url: host.url };
      try {
        const r = await request(host, 'GET', `${target.pathname}${target.search}`, undefined, 30_000);
        return { status: r.status, body: r.body, url: target.href };
      } catch (error) { return { status: 0, body: { error: reason(error) }, url: target.href }; }
    },

    /** True for a host too old to make a new repository. */
    async outdated(id) {
      const status = await statusOf(need(id));
      return status.ok && !(status.level >= LEVEL);
    },

    async capabilities() {
      const host = need(state.active);
      const none = { git: false, rad: false, docker: false, hostUrl: host.url };
      const status = await currentStatus(host);
      none.outdated = status.ok && !(status.level >= LEVEL);
      none.level = status.ok ? (status.level ?? 1) : undefined;
      none.noRepos = status.ok && !(status.level >= REPOS_LEVEL);
      if (!status.ok) return { ...none, state: 'no-host' };
      if (!status.signedIn || !sessions.has(host.id)) return { ...none, state: 'signed-out' };
      try {
        const r = await request(host, 'GET', '/bridge/status', undefined, 30_000);
        if (r.status !== 200) return { ...none, state: r.status === 401 ? 'signed-out' : 'no-host' };
        return { ...none, git: Boolean(r.body?.git), rad: Boolean(r.body?.rad), version: r.body?.version, state: 'ready' };
      } catch { return { ...none, state: 'no-host' }; }
    },

    /** A few actions on another saved host, for handing a repository over to it. */
    async runOn(id, op) {
      if (!['self', 'handover-ready', 'seeds-eat', 'seeds-eat-status', 'seeds-eat-stop'].includes(op?.op)) return { ok: false, output: '', error: 'That action is not allowed on another host.' };
      const host = state.hosts.find((h) => h.id === id);
      if (!host) return { ok: false, output: '', error: 'That host is not saved.' };
      if (!sessions.has(host.id)) await currentStatus(host);
      if (!sessions.has(host.id)) return { ok: false, output: '', error: `Sign in to ${host.name} first, on the Hosts page.` };
      try {
        const r = await request(host, 'POST', '/bridge/run', op, LONG);
        return r.body && typeof r.body.ok === 'boolean' ? { ...r.body, hostName: new URL(host.url).hostname } : { ok: false, output: '', error: `The host answered ${r.status}.` };
      } catch (error) { return { ok: false, output: '', error: reason(error) }; }
    },

    async run(op) {
      const host = need(state.active);
      if (!sessions.has(host.id)) await currentStatus(host);
      const r = await runOnce(host, op);
      // The host forgot the session (it restarted, or a day passed) and did nothing. Sign in again
      // with the saved details and ask once more.
      if (r.ok || sessions.has(host.id) || !credentials.get(host.id)) return r;
      await currentStatus(host);
      return sessions.has(host.id) ? runOnce(host, op) : r;
    },
  };

  async function runOnce(host, op) {
    if (!sessions.has(host.id)) return { ok: false, output: '', error: `Sign in to ${host.name} first, on the Hosts page.` };
    // A piece of a file goes to the host's own upload address as raw bytes: the action address
    // takes only small JSON. Only these upload addresses are reached this way.
    const piece = pieceAddress(op);
    if (piece) {
      try {
        const session = sessions.get(host.id);
        const response = await fetchImpl(`${host.url}${piece}`, { method: 'PUT', redirect: 'error', signal: AbortSignal.timeout(LONG), headers: { accept: 'application/json', 'content-type': 'application/octet-stream', origin: host.url, cookie: session.cookie, 'x-csrf-token': session.csrf }, body: op.data });
        const body = await response.json().catch(() => ({}));
        if (response.status === 401) sessions.delete(host.id);
        return { ok: response.ok && body.ok !== false, output: JSON.stringify(body), error: response.ok ? undefined : body.error ?? `The host answered ${response.status}.` };
      } catch (error) { return { ok: false, output: '', error: reason(error) }; }
    }
    try {
      const r = await request(host, 'POST', '/bridge/run', op, LONG);
      return r.body && typeof r.body.ok === 'boolean' ? r.body : { ok: false, output: '', error: `The host answered ${r.status}.` };
    } catch (error) { return { ok: false, output: '', error: reason(error) }; }
  }
}
