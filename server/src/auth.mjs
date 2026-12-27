// Sign-in for the web host: one owner account, cookie sessions, CSRF and Origin checks.
// The first account that registers becomes the owner; there is no setup code.
import { createStore, hashPassword, passwordProblem, USERNAME, verifyPassword } from './auth-store.mjs';
import { createLadder } from './ladder.mjs';
import { createLimiter, createSessions, sameSecret, SESSION_LIFETIME } from './auth-sessions.mjs';

const COOKIE = 'mr_session';
const WINDOW = 15 * 60_000;

function cookieToken(req) {
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === COOKIE) return part.slice(at + 1).trim();
  }
  return '';
}

const secureRequest = (req) => Boolean(req.socket.encrypted) || String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https';

function cookie(req, value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secureRequest(req) ? '; Secure' : ''}`;
}

/**
 * Raised when the desktop app needs something older hosts cannot do. 2: a new repository gets a
 * first commit. 3: encrypted storage, uploads, game servers, Radicle CI, GitHub sync and announcing
 * a new repository as its own step. 5: a working copy can be packed and brought to this computer;
 * level 4 announced that too, but refused it.
 */
export const LEVEL = 5;

export function createAuth({ dataDir, send, readBody, allowedOrigins = process.env.ALLOWED_ORIGINS ?? '', now = Date.now, busy = () => false } = {}) {
  const store = createStore(dataDir);
  const sessions = createSessions(now);
  const perClient = createLimiter({ limit: 10, windowMs: WINDOW, now });
  const everyone = createLimiter({ limit: 100, windowMs: WINDOW, now });
  const allowed = new Set(String(allowedOrigins).split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean));
  const ladder = createLadder({ now });
  let dummy;

  const json = (res, code, body, headers) => send(res, code, body, 'application/json', { 'cache-control': 'no-store', ...headers });
  const refuse = (res, code, error, headers) => { json(res, code, { ok: false, output: '', error }, headers); return null; };

  function originOk(req, required) {
    const origin = req.headers.origin;
    if (req.headers['sec-fetch-site'] === 'cross-site') return false;
    if (!origin) return !required;
    if (allowed.has(origin)) return true;
    try { return new URL(origin).host === req.headers.host; } catch { return false; }
  }

  /** Checks a request that needs the owner. Sends the refusal itself and returns null. */
  // `binary` lets an upload piece arrive as raw bytes. That is safe only because a write still
  // needs the CSRF token header, which another site's page cannot send.
  function guard(req, res, { binary = false } = {}) {
    const write = req.method !== 'GET' && req.method !== 'HEAD';
    if (!originOk(req, write)) return refuse(res, 403, 'This request came from a different web address and was refused.');
    const type = req.headers['content-type'] ?? '';
    if (!/^application\/json\b/i.test(type) && !(binary && write && /^application\/octet-stream\b/i.test(type))) return refuse(res, 415, 'Send the request as application/json.');
    const token = cookieToken(req);
    const session = sessions.get(token);
    if (!session) return refuse(res, 401, 'Sign in to do this.');
    if (write && !sameSecret(req.headers['x-csrf-token'], session.csrf)) return refuse(res, 403, 'This page is out of date. Reload it and try again.');
    return { ...session, token };
  }

  /** Checks again after waiting: the session may have been ended in the meantime. */
  const stillSignedIn = (res, session) => Boolean(sessions.get(session.token)) || Boolean(refuse(res, 401, 'Sign in to do this.'));

  /** Reading node data is public unless the owner turned that off. */
  async function mayRead(req) {
    if (!(await store.readSettings()).requireSignInToRead) return true;
    return originOk(req, false) && Boolean(sessions.get(cookieToken(req)));
  }

  function limited(req, res) {
    const client = req.socket.remoteAddress ?? 'unknown';
    const wait = perClient.take(client) || everyone.take('all');
    if (wait) { ladder.newLockout(client); refuse(res, 429, `Too many attempts. Try again in ${Math.ceil(wait / 60)} minutes.`, { 'retry-after': String(wait) }); return null; }
    return client;
  }
  const succeeded = (client) => { perClient.clear(client); everyone.refund('all'); };

  function signedIn(req, res, username, code = 200) {
    const session = sessions.create(username);
    json(res, code, { ok: true, user: username, csrf: session.csrf }, { 'set-cookie': cookie(req, session.token, SESSION_LIFETIME / 1000) });
  }

  async function status(req, res) {
    if (!originOk(req, false)) return refuse(res, 403, 'This request came from a different web address and was refused.');
    const session = sessions.get(cookieToken(req));
    const [owner, settings, hostId] = await Promise.all([store.readOwner(), store.readSettings(), store.hostId().catch(() => null)]);
    json(res, 200, {
      auth: true,
      level: LEVEL,
      // Whether work is running, so an updater can wait for a quiet moment. Nothing more is said.
      busy: Boolean(busy()),
      ...(hostId ? { hostId } : {}),
      hasOwner: Boolean(owner),
      signedIn: Boolean(session),
      requireSignInToRead: settings.requireSignInToRead,
      ...(session ? { user: session.username, csrf: session.csrf } : {}),
    });
  }

  /** The JSON body of an anonymous POST, after the Origin and content type checks. */
  async function anonymousBody(req, res) {
    if (!originOk(req, true)) return refuse(res, 403, 'This request came from a different web address and was refused.');
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return refuse(res, 415, 'Send the request as application/json.');
    return parse(req, res);
  }

  async function parse(req, res) {
    try {
      const body = JSON.parse(await readBody(req, 8 * 1024));
      if (body && typeof body === 'object') return body;
    } catch { /* answered below */ }
    return refuse(res, 400, 'The request could not be read.');
  }

  async function register(req, res) {
    const body = await anonymousBody(req, res);
    if (!body) return;
    const client = limited(req, res);
    if (client === null) return;
    if (await store.readOwner()) return refuse(res, 409, 'This host already has an owner. Sign in instead.');
    if (typeof body.username !== 'string' || !USERNAME.test(body.username)) return refuse(res, 400, 'Use a name of up to 64 letters, digits, dots, dashes or underscores.');
    const problem = passwordProblem(body.password);
    if (problem) return refuse(res, 400, problem);
    const owner = { username: body.username, password: await hashPassword(body.password), created: new Date(now()).toISOString() };
    if (!(await store.createOwner(owner))) return refuse(res, 409, 'This host already has an owner. Sign in instead.');
    succeeded(client);
    signedIn(req, res, owner.username, 201);
  }

  async function login(req, res) {
    const body = await anonymousBody(req, res);
    if (!body) return;
    const client = limited(req, res);
    if (client === null) return;
    const revision = sessions.revision();
    const owner = await store.readOwner();
    // Always spend the same work, so the answer does not show whether the name exists.
    dummy ??= await hashPassword('not a real password');
    const nameOk = Boolean(owner) && sameSecret(body.username, owner.username);
    const passwordOk = await verifyPassword(body.password, nameOk ? owner.password : dummy);
    // A password change that finished while this one was being checked also refuses it.
    if (!nameOk || !passwordOk || revision !== sessions.revision()) return refuse(res, 401, 'The name or password is not right.');
    succeeded(client);
    signedIn(req, res, owner.username);
  }

  function logout(req, res) {
    const session = guard(req, res);
    if (!session) return;
    sessions.end(session.token);
    json(res, 200, { ok: true }, { 'set-cookie': cookie(req, '', 0) });
  }

  async function password(req, res) {
    const session = guard(req, res);
    if (!session) return;
    const body = await parse(req, res);
    if (!body) return;
    const client = limited(req, res);
    if (client === null) return;
    const owner = await store.readOwner();
    if (!owner || !(await verifyPassword(body.current, owner.password))) return refuse(res, 403, 'The current password is not right.');
    const problem = passwordProblem(body.next);
    if (problem) return refuse(res, 400, problem);
    const next = await hashPassword(body.next);
    if (!stillSignedIn(res, session)) return;
    await store.replaceOwner({ ...owner, password: next });
    succeeded(client);
    sessions.endAll(); // every other browser and app has to sign in again
    signedIn(req, res, owner.username);
  }

  async function settings(req, res) {
    const session = guard(req, res);
    if (!session) return;
    const body = await parse(req, res);
    if (!body || !stillSignedIn(res, session)) return;
    if (typeof body.requireSignInToRead !== 'boolean') return refuse(res, 400, 'requireSignInToRead must be true or false.');
    await store.writeSettings({ requireSignInToRead: body.requireSignInToRead });
    json(res, 200, { ok: true, requireSignInToRead: body.requireSignInToRead });
  }

  /** A game instead of waiting. Ends this address's sign-in wait by borrowing from the next one. */
  async function game(req, res) {
    const body = await anonymousBody(req, res);
    if (!body) return;
    const client = req.socket.remoteAddress ?? 'unknown';
    if (typeof body.nonce !== 'string') return json(res, 200, { ok: true, challenge: ladder.start(client, { school: body.school === true }) });
    const result = ladder.answer(client, body.nonce, body.answer);
    if (result.cleared && !perClient.borrow(client)) return json(res, 200, { ok: false, cleared: false, error: 'This wait already includes a skipped one, so please wait for the clock.' });
    json(res, 200, result);
  }

  const routes = {
    'POST /auth/game': game,
    'GET /auth/status': status,
    'POST /auth/register': register,
    'POST /auth/login': login,
    'POST /auth/logout': logout,
    'POST /auth/password': password,
    'POST /auth/settings': settings,
  };

  async function handle(req, res, pathname) {
    const route = routes[`${req.method} ${pathname}`];
    if (!route) return void refuse(res, 404, 'No such address.');
    try {
      await route(req, res);
    } catch (error) {
      console.error(`Sign-in failed: ${error.message}`);
      refuse(res, 500, 'The host could not read or write its account data. Check the host log.');
    }
  }

  return { handle, guard, mayRead };
}
