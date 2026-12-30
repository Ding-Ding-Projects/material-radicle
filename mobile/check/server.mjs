// A host for the check: says what arrived, sends one cookie, a redirect, or nothing at all.
import { createServer } from 'node:http';
createServer((q, r) => {
  const parts = [];
  q.on('data', (d) => parts.push(d)).on('end', () => {
    const body = Buffer.concat(parts);
    if (q.url === '/silent') return;
    if (q.url === '/away') { r.writeHead(302, { location: '/echo' }).end(); return; }
    // Enough of a Material Radicle host to be added and signed in to.
    const json = (v, more = {}) => r.writeHead(200, { 'content-type': 'application/json', ...more }).end(JSON.stringify(v));
    const signedIn = q.headers.cookie === 'session=42';
    if (q.url === '/auth/status') return json({ auth: true, hasOwner: true, signedIn, user: 'swift', level: 5, hostId: 'check' });
    if (q.url === '/auth/login') { const v = JSON.parse(body); return v.password === 'a long host password' ? json({ ok: true, csrf: 'c', user: v.username }, { 'set-cookie': 'session=42; HttpOnly; Path=/' }) : json({ ok: false, error: 'Wrong name or password.' }); }
    if (q.url === '/bridge/status') return json({ git: signedIn, rad: signedIn, version: 'check' });
    if (q.url.startsWith('/api/v1/repos')) return json([]);
    if (q.url !== '/echo' && !q.url.startsWith('/echo?')) return r.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"Not in this check."}');
    r.writeHead(q.method === 'POST' ? 201 : 200, { 'content-type': 'application/json', 'set-cookie': 'mr=2; Path=/; HttpOnly' });
    r.end(JSON.stringify({ method: q.method, url: q.url, headers: q.headers, length: body.length, body: body.length < 1000 ? body.toString() : '' }));
  });
}).listen(8099, () => console.log('The check server listens on 8099.'));
