// A host for the check: says what arrived, sends one cookie, a redirect, or nothing at all.
import { createServer } from 'node:http';
createServer((q, r) => {
  const parts = [];
  q.on('data', (d) => parts.push(d)).on('end', () => {
    const body = Buffer.concat(parts);
    if (q.url === '/silent') return;
    if (q.url === '/away') { r.writeHead(302, { location: '/echo' }).end(); return; }
    r.writeHead(q.method === 'POST' ? 201 : 200, { 'content-type': 'application/json', 'set-cookie': 'mr=2; Path=/; HttpOnly' });
    r.end(JSON.stringify({ method: q.method, url: q.url, headers: q.headers, length: body.length, body: body.length < 1000 ? body.toString() : '' }));
  });
}).listen(8099, () => console.log('The check server listens on 8099.'));
