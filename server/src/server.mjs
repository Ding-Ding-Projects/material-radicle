// Material Radicle host server: serves the web app, forwards /api to radicle-httpd, and runs a
// small allow-listed set of `rad` commands for actions that need the node's identity.
import { runningJobs } from './actions.mjs';
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { join, normalize, extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { runAction, startCopies, startGithubSync, startStorage, lockStorage, startGameSchedules } from './actions.mjs';
import { receivePiece, MAX_PIECE } from './uploads.mjs';
import { takeTicket } from './storage-actions.mjs';
import { backupPath, receiveBackupPiece } from './backup.mjs';
import { takeBackupTicket } from './backup-actions.mjs';
import { run as runTool } from './git.mjs';
import { createAuth } from './auth.mjs';
import { hostCi } from './ci.mjs';
import { hostMinecraft } from './minecraft/manager.mjs';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const HTTPD = process.env.RADICLE_HTTPD ?? 'http://127.0.0.1:8081';
const STATIC = resolve(process.env.STATIC_DIR ?? fileURLToPath(new URL('../../ui/dist', import.meta.url)));
const RAD = process.env.RAD_BIN ?? 'rad';
const BRIDGE = process.env.BRIDGE !== 'off';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.map': 'application/json' };
const SECURITY = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' };

function send(res, code, body, type = 'application/json', headers = {}) {
  res.writeHead(code, { 'content-type': type, ...SECURITY, ...headers });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function run(args, timeoutMs = 60_000) {
  return new Promise((resolve) => {
    let out = '';
    let err = '';
    let child;
    try { child = spawn(RAD, args, { env: { ...process.env, NO_COLOR: '1' } }); }
    catch (e) { resolve({ ok: false, output: '', error: String(e) }); return; }
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.on('data', (d) => { out += d; if (out.length > 1e6) child.kill(); });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, output: out, error: e.code === 'ENOENT' ? 'The rad command line tool is not installed on this host.' : e.message }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ ok: code === 0, output: out, error: code === 0 ? undefined : err.trim() || out.trim().split('\n').slice(-3).join(' ') || `rad exited with code ${code}` }); });
  });
}

async function readBody(req, max = 64 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const c of req) { size += c.length; if (size > max) throw new Error('Request too large'); chunks.push(c); }
  return Buffer.concat(chunks).toString('utf8');
}

async function proxy(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'This API is read only.', code: 405 });
  // Only the path and query go on. A request line such as //other-host/api/x would otherwise
  // replace the address of radicle-httpd.
  const target = new URL(HTTPD);
  target.pathname = url.pathname;
  target.search = url.search;
  try {
    const r = await fetch(target, { method: req.method, headers: { accept: 'application/json' } });
    res.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'application/json', ...SECURITY });
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch {
    send(res, 502, { error: `radicle-httpd did not answer at ${HTTPD}`, code: 502 });
  }
}

async function serveStatic(res, url) {
  let decoded;
  try { decoded = decodeURIComponent(url.pathname); } catch { return send(res, 400, { error: 'That address is not valid.' }); }
  let path = normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith(sep) || path.endsWith('/')) path += 'index.html';
  const file = join(STATIC, path);
  if (file !== STATIC && !file.startsWith(STATIC + sep)) return send(res, 403, { error: 'Forbidden' });
  try {
    const s = await stat(file);
    if (!s.isFile()) throw new Error('not a file');
    const cache = /[/\\]assets[/\\]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': cache, ...SECURITY });
    res.end(await readFile(file));
  } catch {
    try { send(res, 200, await readFile(join(STATIC, 'index.html')), TYPES['.html']); }
    catch { send(res, 404, 'Not found', 'text/plain'); }
  }
}

export function createServer(options = {}) {
  const auth = createAuth({ send, readBody, busy: () => runningJobs().length > 0, ...options });
  return http.createServer(async (req, res) => {
    // A request that cannot be read is answered, never thrown: an unhandled error stops the server.
    let url;
    try { url = new URL(req.url, 'http://x'); } catch { return send(res, 400, { error: 'That address is not valid.' }); }
    if (url.pathname === '/healthz') return send(res, 200, { ok: true });
    if (url.pathname.startsWith('/auth/')) return auth.handle(req, res, url.pathname);
    if (url.pathname.startsWith('/api/')) {
      let allowed = false;
      try { allowed = await auth.mayRead(req); } catch (e) { console.error(e.message); }
      return allowed ? proxy(req, res, url) : send(res, 401, { error: 'Sign in to read from this host.', code: 401 });
    }
    // Run logs of the native CI adapter, at the address the broker writes into job records.
    const ciLog = /^\/ci-logs\/([A-Za-z0-9-]{1,80})\/log\.html$/.exec(url.pathname);
    if (ciLog) {
      let allowed = false;
      try { allowed = await auth.mayRead(req); } catch (e) { console.error(e.message); }
      if (!allowed) return send(res, 401, { error: 'Sign in to read from this host.', code: 401 });
      const page = await hostCi().logFile(ciLog[1]);
      return page ? send(res, 200, page, TYPES['.html'], { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" }) : send(res, 404, 'Not found', 'text/plain');
    }
    if (url.pathname === '/bridge/status') {
      if (!BRIDGE) return send(res, 404, { ok: false });
      if (req.method !== 'GET') return send(res, 405, { ok: false });
      if (!auth.guard(req, res)) return;
      // rad and Git are reported separately: Git actions work on a host without rad.
      const [r, git] = await Promise.all([run(['--version'], 10_000), runTool('git', ['--version'], undefined, undefined, 10_000)]);
      return send(res, 200, { ok: r.ok, rad: r.ok, git: git.ok, docker: false, version: r.output.trim(), error: r.error });
    }
    // One piece of a resumable upload, as raw bytes: PUT /bridge/upload/<id>?offset=<n>.
    const piece = /^\/bridge\/upload\/([0-9a-f]{24})$/.exec(url.pathname);
    if (piece && req.method === 'PUT') {
      if (!BRIDGE) return send(res, 404, { ok: false, output: '', error: 'Actions are turned off on this host.' });
      if (!auth.guard(req, res, { binary: true })) return;
      const offset = Number(url.searchParams.get('offset'));
      const length = Number(req.headers['content-length']);
      if (!Number.isSafeInteger(offset) || offset < 0) return send(res, 400, { ok: false, error: 'Say where this piece starts.' });
      if (Number.isFinite(length) && length > MAX_PIECE) return send(res, 413, { ok: false, error: `Send pieces of at most ${MAX_PIECE} bytes.` });
      try {
        const r = await receivePiece(piece[1], offset, req);
        return send(res, r.ok ? 200 : 409, r);
      } catch (e) {
        return send(res, 400, { ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }
    // A file from an unlocked storage disk, decrypted as it is sent, by a one-use ticket.
    const ticket = /^\/bridge\/storage\/download\/([A-Za-z0-9_-]{32})$/.exec(url.pathname);
    if (ticket && req.method === 'GET') {
      if (!BRIDGE) return send(res, 404, { ok: false });
      const t = takeTicket(ticket[1]);
      if (!t) return send(res, 404, { ok: false, error: 'That download address was used or has run out. Press Download again.' });
      const safe = t.name.replace(/[^A-Za-z0-9._ -]/g, '_') || 'file';
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(t.name)}`, 'cache-control': 'no-store', ...SECURITY });
      try { for await (const chunk of t.read()) if (!res.write(chunk)) await new Promise((r) => res.once('drain', r)); res.end(); }
      // A damaged file stops the download part way, so it is never saved as if it were whole.
      catch { res.destroy(); }
      return;
    }
    // A world ZIP for a game server, in pieces, and a packed world on its way out by a one-use ticket.
    const world = /^\/bridge\/minecraft-world\/([0-9a-f]{12})$/.exec(url.pathname);
    if (world && req.method === 'PUT') {
      if (!BRIDGE) return send(res, 404, { ok: false, output: '', error: 'Actions are turned off on this host.' });
      if (!auth.guard(req, res, { binary: true })) return;
      try {
        const offset = Number(url.searchParams.get('offset'));
        if (!url.searchParams.has('offset') || !Number.isSafeInteger(offset) || offset < 0) return send(res, 400, { ok: false, error: 'Say where this piece starts.' });
        return send(res, 200, { ok: true, ...(await hostMinecraft().piece(world[1], offset, req)) });
      } catch (e) {
        return send(res, 409, { ok: false, error: e.message, errorZh: e.zh });
      }
    }
    const packed = /^\/bridge\/minecraft-download\/([A-Za-z0-9_-]{32})$/.exec(url.pathname);
    if (packed && req.method === 'GET') {
      if (!BRIDGE) return send(res, 404, { ok: false });
      const t = hostMinecraft().takeDownload(packed[1]);
      if (!t) return send(res, 404, { ok: false, error: 'That download address was used or has run out. Press Download again.' });
      const safe = t.name.replace(/[^A-Za-z0-9._ -]/g, '_');
      res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(t.name)}`, 'cache-control': 'no-store', ...SECURITY });
      try { await pipeline(createReadStream(t.path), res); } catch { res.destroy(); }
      return;
    }
    // A working copy packed as a Git bundle, by a one-use ticket.
    const bundleTicket = /^\/bridge\/bundle\/([A-Za-z0-9_-]{32})$/.exec(url.pathname);
    if (bundleTicket && req.method === 'GET') {
      if (!BRIDGE) return send(res, 404, { ok: false });
      const { takeBundle } = await import('./work-files.mjs');
      const b = takeBundle(bundleTicket[1]);
      if (!b) return send(res, 404, { ok: false, error: 'That download address was used or has run out. Press the button again.' });
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${b.name}"`, 'cache-control': 'no-store', ...SECURITY });
      try { await pipeline(createReadStream(b.path), res); } catch { res.destroy(); }
      return;
    }
    // A piece of a file being added to a working copy from the user's computer.
    const workFile = /^\/bridge\/workfile\/([0-9a-f]{24})$/.exec(url.pathname);
    if (workFile && req.method === 'PUT') {
      if (!BRIDGE) return send(res, 404, { ok: false });
      if (!auth.guard(req, res, { binary: true })) return;
      try {
        const { workFilePiece } = await import('./work-files.mjs');
        const r = await workFilePiece(workFile[1], Number(url.searchParams.get('offset')), req);
        return send(res, r.ok ? 200 : 409, r.ok ? { ok: true, ...JSON.parse(r.output) } : { ok: false, error: r.error, ...(r.output ? JSON.parse(r.output) : {}) });
      } catch (e) { return send(res, 400, { ok: false, error: e.message }); }
    }
    // Backups: download a finished backup file, or send one in pieces to restore it here. The file
    // is encrypted with its own password; signing in to the host is needed as well.
    const backupFile = /^\/bridge\/backup\/([A-Za-z0-9][A-Za-z0-9._-]{0,120}\.mrbackup)$/.exec(url.pathname);
    const backupTicket = /^\/bridge\/backup-download\/([A-Za-z0-9_-]{32})$/.exec(url.pathname);
    if (backupTicket && req.method === 'GET') {
      if (!BRIDGE) return send(res, 404, { ok: false });
      const name = takeBackupTicket(backupTicket[1]);
      const path = name && backupPath(name);
      if (!path || !(await stat(path).catch(() => null))) return send(res, 404, { ok: false, error: 'There is no such backup on this host.' });
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'no-store', ...SECURITY });
      try { await pipeline(createReadStream(path), res); } catch { res.destroy(); }
      return;
    }
    if (backupFile && req.method === 'PUT') {
      if (!BRIDGE) return send(res, 404, { ok: false });
      if (!auth.guard(req, res, { binary: true })) return;
      try {
        const r = await receiveBackupPiece(backupFile[1], Number(url.searchParams.get('offset')), req);
        return send(res, r.conflict ? 409 : 200, { ok: !r.conflict, ...r });
      } catch (e) { return send(res, 400, { ok: false, error: e.message }); }
    }
    if (url.pathname === '/bridge/run' && req.method === 'POST') {
      if (!BRIDGE) return send(res, 404, { ok: false, output: '', error: 'Actions are turned off on this host.' });
      if (!auth.guard(req, res)) return;
      try {
        const op = JSON.parse(await readBody(req, 128 * 1024));
        // The session may have been ended while the body was still arriving.
        if (!auth.guard(req, res)) return;
        const r = await runAction(op, (args) => run(args));
        return send(res, r.error === 'That action is not allowed.' ? 400 : 200, r);
      } catch (e) {
        return send(res, 400, { ok: false, output: '', error: e instanceof Error ? e.message : String(e) });
      }
    }
    return serveStatic(res, url);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createServer().listen(PORT, HOST, () => console.log(`Material Radicle on http://${HOST}:${server.address().port} (radicle-httpd at ${HTTPD})`));
  // Copies are watched and retried by the host, also when nobody has the app open.
  if (BRIDGE) startCopies();
  // Radicle CI starts again when it was on before the host stopped.
  if (BRIDGE) hostCi().resume().catch((e) => console.error(`Radicle CI did not start: ${e.message}`));
  const quit = () => { lockStorage(); return Promise.allSettled([hostCi().stop(), hostMinecraft().shutdown()]).finally(() => process.exit(0)); };
  process.once('SIGTERM', quit);
  process.once('SIGINT', quit);
  // A GitHub sync that was cut off by a restart carries on by itself.
  if (BRIDGE) startGithubSync();
  // Storage disks sync when idle; uploads cut off by a restart continue from their journals.
  if (BRIDGE) startStorage();
  if (BRIDGE) startGameSchedules();
}
