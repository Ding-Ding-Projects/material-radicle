// Sends one request for the signed-in owner. The host only reaches addresses the owner allowed, looks
// each name up once and connects to that very address, checks every redirect again, and never reaches
// link-local or cloud metadata addresses. Secrets are kept here and are never sent back to the page.
import http from 'node:http';
import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defaultDataDir } from './auth-store.mjs';
import { buildRequest, mask } from './api-build.mjs';

export const LIMITS = { timeout: 30_000, response: 2 * 1024 * 1024, redirects: 5, allowed: 100, secrets: 100 };
const NAME = /^[\w.-]{1,64}$/;

/** Addresses nothing may reach, whatever the allow list says. */
export function blockedAddress(address) {
  const ip = String(address).toLowerCase().split('%')[0];
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || (a === 169 && b === 254) || a >= 224 || ip === '100.100.100.200' || ip === '192.0.0.192';
  }
  // Every spelling of an IPv6 address is brought to one form first.
  let v6;
  try { v6 = new URL(`http://[${ip}]`).hostname.slice(1, -1); } catch { return true; }
  const mapped = /^::(?:ffff:(?:0:)?)?([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(v6) ?? /^64:ff9b::([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(v6);
  if (mapped) {
    const n = parseInt(mapped[1], 16) * 65536 + parseInt(mapped[2], 16);
    return blockedAddress([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'));
  }
  // 6to4 carries an IPv4 address in its second and third groups.
  const six = /^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4})?:/.exec(v6);
  if (six) {
    const n = parseInt(six[1], 16) * 65536 + parseInt(six[2] ?? '0', 16);
    if (blockedAddress([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'))) return true;
  }
  return v6 === '::' || /^fe[89ab]/.test(v6) || v6.startsWith('ff') || v6 === 'fd00:ec2::254' || v6 === 'fd20:ce::254';
}

/** "https://api.example.org:8443" for a web address, or null. */
export function originOf(text) {
  let url;
  try { url = new URL(String(text)); } catch { return null; }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) return null;
  return url.origin;
}

function createStore(dir = defaultDataDir()) {
  const file = join(dir, 'api-client.json');
  const keyFile = join(dir, 'api-client.key');
  async function read() {
    try {
      const v = JSON.parse(await readFile(file, 'utf8'));
      return { allowed: Array.isArray(v.allowed) ? v.allowed : [], secrets: v.secrets ?? {} };
    } catch (e) {
      if (e.code === 'ENOENT') return { allowed: [], secrets: {} };
      throw new Error('The saved API client settings cannot be read.');
    }
  }
  async function write(value) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(`${file}.new`, JSON.stringify(value), { mode: 0o600 });
    await rename(`${file}.new`, file);
  }
  async function key() {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    try { await writeFile(keyFile, randomBytes(32), { mode: 0o600, flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
    return readFile(keyFile);
  }
  const seal = async (text) => {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', await key(), iv);
    const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
    return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
  };
  const open = async (sealed) => {
    const [iv, tag, data] = String(sealed).split('.').map((p) => Buffer.from(p, 'base64'));
    const d = createDecipheriv('aes-256-gcm', await key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString('utf8');
  };
  return { read, write, seal, open };
}

/** One hop: the name is looked up here, checked, and that address is the one connected to. */
async function hop(built, url, headers, body, deadline, resolve) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const found = isIP(host) ? [{ address: host, family: isIP(host) }] : await resolve(host);
  if (!found.length) throw new Error(`No address was found for ${host}.`);
  const bad = found.find((f) => blockedAddress(f.address));
  if (bad) throw new Error(`${host} points at ${bad.address}, an address that is always refused.`);
  const pinned = found[0];
  return new Promise((ok, no) => {
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request(url, {
      method: built.method,
      headers: { ...headers, ...(body === undefined ? {} : { 'Content-Length': Buffer.byteLength(body) }) },
      agent: false,
      lookup: (_name, options, done) => (options?.all ? done(null, [pinned]) : done(null, pinned.address, pinned.family)),
    });
    const timer = setTimeout(() => req.destroy(new Error('The server did not answer in time.')), Math.max(1, deadline - Date.now()));
    const fail = (e) => { clearTimeout(timer); no(e); };
    req.on('error', fail);
    req.on('response', (res) => {
      const chunks = [];
      let size = 0;
      let truncated = false;
      const finish = () => { clearTimeout(timer); ok({ status: res.statusCode, statusText: res.statusMessage, headers: res.headers, data: Buffer.concat(chunks), size, truncated }); };
      res.on('data', (d) => {
        size += d.length;
        if (size <= LIMITS.response) { chunks.push(d); return; }
        chunks.push(d.subarray(0, d.length - (size - LIMITS.response)));
        size = LIMITS.response;
        truncated = true;
        finish();
        req.destroy();
      });
      res.on('end', () => { if (!truncated) finish(); });
      res.on('error', fail);
    });
    req.end(body);
  });
}

const refused = (origin) => Object.assign(new Error(`${origin} is not on the allowed addresses list.`), { origin });

export function createSender({ dir, resolve = (host) => lookup(host, { all: true }), timeout = LIMITS.timeout } = {}) {
  const store = createStore(dir);

  async function secretValues(saved) {
    const out = {};
    for (const [name, sealed] of Object.entries(saved.secrets)) out[name] = await store.open(sealed);
    return out;
  }

  async function send(spec, vars) {
    const saved = await store.read();
    const secrets = await secretValues(saved);
    const built = buildRequest(spec, { ...vars, ...secrets });
    if (built.missing.length) throw new Error(`These variables have no value: ${built.missing.join(', ')}.`);
    let origin = originOf(built.url);
    if (!origin) throw new Error('Use a full http or https address, with no name or password inside it.');
    const started = Date.now();
    let url = new URL(built.url);
    let headers = built.headers;
    let body = built.body;
    const redirects = [];
    const shown = (t) => mask(t, secrets);
    try {
      for (let n = 0; ; n++) {
        if (!saved.allowed.includes(origin)) throw refused(origin);
        const res = await hop(built, url, headers, body, started + timeout, resolve);
        const location = res.headers.location;
        if (location && [301, 302, 303, 307, 308].includes(res.status)) {
          if (n >= LIMITS.redirects) throw new Error('The server redirected too many times.');
          const next = new URL(location, url);
          const nextOrigin = originOf(next.href);
          if (!nextOrigin) throw new Error('The server redirected to an address that cannot be used.');
          redirects.push({ status: res.status, to: shown(next.href) });
          // Nothing that signs the owner in goes on to a different address.
          if (nextOrigin !== origin) {
            const keep = ['accept', 'accept-language', 'content-type', 'user-agent'];
            headers = Object.fromEntries(Object.entries(headers).filter(([k]) => keep.includes(k.toLowerCase())));
            body = undefined;
          }
          if (res.status === 303 || ((res.status === 301 || res.status === 302) && built.method === 'POST')) {
            built.method = 'GET';
            body = undefined;
          }
          url = next;
          origin = nextOrigin;
          continue;
        }
        const text = res.data.toString('utf8');
        const binary = res.data.includes(0);
        return {
          status: res.status,
          statusText: shown(res.statusText),
          ms: Date.now() - started,
          size: res.size,
          truncated: res.truncated,
          headers: Object.entries(res.headers).map(([k, v]) => [k, shown(Array.isArray(v) ? v.join(', ') : v)]),
          body: binary ? '' : shown(text),
          binary,
          redirects,
        };
      }
    } catch (e) {
      throw Object.assign(new Error(shown(e.message)), { origin: e.origin && shown(e.origin) });
    }
  }

  // Changes to the saved file happen one after another, so none is lost.
  let queue = Promise.resolve();
  const change = (work) => {
    const next = queue.then(async () => {
      const saved = await store.read();
      await work(saved);
      await store.write(saved);
      return { allowed: saved.allowed, secrets: Object.keys(saved.secrets).sort() };
    });
    queue = next.catch(() => {});
    return next;
  };

  async function run(op) {
    const ok = (value) => ({ ok: true, output: JSON.stringify(value) });
    try {
      switch (op.op) {
        case 'api-send': {
          const vars = Object.fromEntries(Object.entries(op.vars ?? {}).filter(([k, v]) => NAME.test(k) && typeof v === 'string'));
          return ok(await send(op.request, vars));
        }
        case 'api-settings': {
          const saved = await store.read();
          return ok({ allowed: saved.allowed, secrets: Object.keys(saved.secrets).sort() });
        }
        case 'api-allow':
          return ok(await change((s) => {
            const origin = originOf(op.address);
            if (!origin) throw new Error('Use a full http or https address, with no name or password inside it.');
            if (blockedAddress(new URL(origin).hostname.replace(/^\[|\]$/g, '')) && isIP(new URL(origin).hostname.replace(/^\[|\]$/g, ''))) throw new Error('That address is always refused.');
            if (!s.allowed.includes(origin)) s.allowed.push(origin);
            if (s.allowed.length > LIMITS.allowed) throw new Error('The allowed addresses list is full.');
          }));
        case 'api-disallow':
          return ok(await change((s) => { s.allowed = s.allowed.filter((o) => o !== op.address); }));
        case 'api-secret-set': {
          if (!NAME.test(op.name ?? '') || typeof op.value !== 'string' || !op.value || op.value.length > 8192) throw new Error('Give the secret a short name and a value.');
          const sealed = await store.seal(op.value);
          return ok(await change((s) => {
            if (!Object.hasOwn(s.secrets, op.name) && Object.keys(s.secrets).length >= LIMITS.secrets) throw new Error('The secret list is full.');
            s.secrets[op.name] = sealed;
          }));
        }
        case 'api-secret-delete':
          return ok(await change((s) => { delete s.secrets[op.name]; }));
        default:
          return { ok: false, output: '', error: 'That action is not allowed.' };
      }
    } catch (e) {
      return { ok: false, output: e.origin ? JSON.stringify({ refused: e.origin }) : '', error: e.message };
    }
  }

  return { run, send };
}

let shared;
export const runApi = (op) => (shared ??= createSender()).run(op);
