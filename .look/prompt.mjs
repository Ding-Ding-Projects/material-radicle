import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = createRequire('/tmp/pw/')('playwright-core'); const out = process.argv[2];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join('desktop/src/prompt', new URL(q.url, 'http://x').pathname); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-security-policy', "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'"); r.setHeader('content-type', T[path.extname(f)]); r.end(fs.readFileSync(f)); });
await new Promise((r) => srv.listen(0, r)); const b = await chromium.launch({ channel: 'chrome' });
const sets = { light: ['signin', { plain: false, dark: false, primary: '#006b5f', onPrimary: '#ffffff' }], dark: ['register', { plain: false, dark: true, primary: '#53dbc9', onPrimary: '#003731' }], plain: ['signin', { plain: true, dark: false }], password: ['password', { plain: false, dark: false, solid: true }] };
for (const [n, [mode, look]] of Object.entries(sets)) { const p = await b.newPage({ viewport: { width: 424, height: 660 } }); p.on('console', (m) => m.type() === 'error' && console.log(n, m.text()));
  await p.addInitScript(([mode, look]) => { window.signInPrompt = { config: async () => ({ mode, name: 'Sample host', url: 'http://192.0.2.10:8080', insecure: mode !== 'password', canStay: true, look }), submit: async () => ({ ok: false, error: 'That name and password do not match.' }), cancel() {} }; }, [mode, look]);
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.waitForTimeout(400); if (n === 'light') { await p.fill('[name=username]', 'alice'); await p.fill('[name=password]', 'sample'); await p.click('#submit'); await p.waitForTimeout(200); }
  await p.screenshot({ path: `${out}/prompt-${n}.png` }); }
await b.close(); srv.close(); process.exit(0);
