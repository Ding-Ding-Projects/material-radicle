// The live folder: a small WebDAV server on this computer only (127.0.0.1, a random port and a
// random secret path), which Windows' own WebDAV client can show as a drive letter or a network
// location in File Explorer, with no extra driver. Every request becomes a file action on the
// host's working copies (work-list, work-read, work-file-start and pieces, work-mkdir, work-delete,
// work-move), so the host keeps checking every path. The kept-in-step copy in Documents stays the
// default; this is the option that is always live while the app and the host run.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';

const PIECE = 4 * 1024 * 1024;
const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

/** `run(op)` runs one action on the host in use and answers { ok, output, error }. */
export function createLiveFolder({ run, log = () => {} }) {
  const token = randomBytes(16).toString('hex');
  let server = null;
  let port = 0;
  const parsed = (r) => { try { return r.ok ? JSON.parse(r.output) : null; } catch { return null; } };

  /** /<token>/<working copy>/<path> -> { copy, path } or null; '' copy is the list of copies. */
  function locate(url) {
    let p;
    try { p = decodeURIComponent(new URL(url, 'http://x').pathname); } catch { return null; }
    const parts = p.split('/').filter(Boolean);
    if (parts.shift() !== token) return null;
    const copy = parts.shift() ?? '';
    if (copy && !NAME.test(copy)) return null;
    return { copy, path: parts.join('/') };
  }

  function propEntry(href, e) {
    const when = new Date(e.modified || Date.now()).toUTCString();
    return `<D:response><D:href>${esc(href)}</D:href><D:propstat><D:prop><D:displayname>${esc(e.name)}</D:displayname>`
      + (e.folder ? '<D:resourcetype><D:collection/></D:resourcetype>' : `<D:resourcetype/><D:getcontentlength>${e.size}</D:getcontentlength><D:getcontenttype>application/octet-stream</D:getcontenttype>`)
      + `<D:getlastmodified>${when}</D:getlastmodified><D:creationdate>${new Date(e.modified || Date.now()).toISOString()}</D:creationdate></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`;
  }

  async function statOf(copy, path) {
    if (!copy) return { name: '', folder: true, size: 0, modified: Date.now() };
    if (!path) return { name: copy, folder: true, size: 0, modified: Date.now() };
    return parsed(await run({ op: 'work-stat', dir: copy, path }));
  }

  async function children(copy, path) {
    if (!copy) {
      const list = parsed(await run({ op: 'git-workspaces' })) ?? [];
      return list.map((w) => ({ name: w.name, folder: true, size: 0, modified: Date.now() }));
    }
    return parsed(await run({ op: 'work-list', dir: copy, path })) ?? [];
  }

  async function body(req) {
    const parts = [];
    for await (const c of req) parts.push(c);
    return Buffer.concat(parts);
  }

  async function handle(req, res) {
    const at = locate(req.url);
    const send = (code, text = '', headers = {}) => { res.writeHead(code, { 'content-length': Buffer.byteLength(text), ...headers }); res.end(text); };
    if (!at) return send(404);
    const { copy, path } = at;
    const base = `/${token}/${copy ? `${enc(copy)}/` : ''}${path ? enc(path) : ''}`;
    switch (req.method) {
      case 'OPTIONS':
        return send(200, '', { DAV: '1,2', 'MS-Author-Via': 'DAV', Allow: 'OPTIONS, PROPFIND, PROPPATCH, GET, HEAD, PUT, DELETE, MKCOL, MOVE, LOCK, UNLOCK' });
      case 'PROPFIND': {
        await body(req);
        const self = await statOf(copy, path);
        if (!self) return send(404);
        let xml = propEntry(self.folder && !base.endsWith('/') ? `${base}/` : base, self);
        if (self.folder && req.headers.depth !== '0') {
          for (const e of await children(copy, path)) {
            const href = copy ? `${base.replace(/\/$/, '')}/${enc(e.name)}${e.folder ? '/' : ''}` : `/${token}/${enc(e.name)}/`;
            xml += propEntry(href, e);
          }
        }
        return send(207, `<?xml version="1.0" encoding="utf-8"?><D:multistatus xmlns:D="DAV:">${xml}</D:multistatus>`, { 'content-type': 'application/xml; charset=utf-8' });
      }
      case 'PROPPATCH':
        await body(req);
        return send(207, `<?xml version="1.0" encoding="utf-8"?><D:multistatus xmlns:D="DAV:"><D:response><D:href>${esc(base)}</D:href><D:propstat><D:prop/><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`, { 'content-type': 'application/xml; charset=utf-8' });
      case 'HEAD':
      case 'GET': {
        const s = await statOf(copy, path);
        if (!s) return send(404);
        if (s.folder) return send(200, '', { 'content-type': 'text/html' });
        let start = 0; let end = s.size - 1;
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
        if (range) { if (range[1]) start = Number(range[1]); if (range[2]) end = Math.min(end, Number(range[2])); }
        const headers = { 'content-type': 'application/octet-stream', 'accept-ranges': 'bytes', 'last-modified': new Date(s.modified).toUTCString(), 'content-length': Math.max(0, end - start + 1) };
        if (range) headers['content-range'] = `bytes ${start}-${end}/${s.size}`;
        res.writeHead(range ? 206 : 200, headers);
        if (req.method === 'HEAD') return res.end();
        for (let at2 = start; at2 <= end; at2 += PIECE) {
          const got = parsed(await run({ op: 'work-read', dir: copy, path, offset: at2, length: Math.min(PIECE, end - at2 + 1) }));
          if (!got) break;
          res.write(Buffer.from(got.data, 'base64'));
        }
        return res.end();
      }
      case 'PUT': {
        if (!copy || !path) return send(403);
        const data = await body(req);
        const start = await run({ op: 'work-file-start', dir: copy, path, size: data.length, conflict: 'replace' });
        const j = parsed(start);
        if (!j) return send(409, start.error ?? '');
        if (j.id) {
          for (let off = 0; off < data.length; off += PIECE) {
            const r = await run({ op: 'work-file-piece', id: j.id, offset: off, data: data.subarray(off, off + PIECE) });
            if (!r.ok) return send(500, r.error ?? '');
          }
        }
        return send(201);
      }
      case 'MKCOL': {
        if (!copy || !path) return send(405);
        const r = await run({ op: 'work-mkdir', dir: copy, path });
        return send(r.ok ? 201 : 409);
      }
      case 'DELETE': {
        if (!copy || !path) return send(403);
        const r = await run({ op: 'work-delete', dir: copy, path });
        return send(r.ok ? 204 : 409);
      }
      case 'MOVE': {
        const to = req.headers.destination ? locate(req.headers.destination) : null;
        if (!copy || !path || !to || to.copy !== copy || !to.path) return send(502);
        const r = await run({ op: 'work-move', dir: copy, path, to: to.path, replace: req.headers.overwrite !== 'F' });
        return send(r.ok ? 201 : 412);
      }
      case 'LOCK': {
        await body(req);
        const lock = `opaquelocktoken:${randomBytes(16).toString('hex')}`;
        return send(200, `<?xml version="1.0" encoding="utf-8"?><D:prop xmlns:D="DAV:"><D:lockdiscovery><D:activelock><D:locktype><D:write/></D:locktype><D:lockscope><D:exclusive/></D:lockscope><D:depth>0</D:depth><D:timeout>Second-3600</D:timeout><D:locktoken><D:href>${lock}</D:href></D:locktoken></D:activelock></D:lockdiscovery></D:prop>`, { 'content-type': 'application/xml; charset=utf-8', 'lock-token': `<${lock}>` });
      }
      case 'UNLOCK':
        return send(204);
      default:
        return send(405);
    }
  }

  return {
    async start() {
      if (server) return this.address();
      server = createServer((req, res) => {
        // Only this computer, and only with the secret path.
        if (req.socket.remoteAddress !== '127.0.0.1' && req.socket.remoteAddress !== '::ffff:127.0.0.1') { res.writeHead(403).end(); return; }
        handle(req, res).catch((e) => { log(`Live folder: ${e.message}`); if (!res.headersSent) res.writeHead(500); res.end(); });
      });
      await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
      port = server.address().port;
      return this.address();
    },
    address: () => (server ? `http://127.0.0.1:${port}/${token}` : null),
    /** The same place in the form Windows Explorer and `net use` accept. */
    unc: () => (server ? `\\\\127.0.0.1@${port}\\DavWWWRoot\\${token}` : null),
    stop: () => new Promise((ok) => { if (!server) return ok(); server.close(() => ok()); server = null; }),
  };
}
