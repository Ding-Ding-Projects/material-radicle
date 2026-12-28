// Pictures and a list of the controls of each screen, from the built app in demo mode.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = createRequire('/tmp/pw/')('playwright-core');
const out = process.argv[2]; const plan = JSON.parse(fs.readFileSync(new URL('./plan.json', import.meta.url)));
const root = 'ui/dist'; const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', T[path.extname(f)] ?? 'application/octet-stream'); r.end(fs.readFileSync(f)); });
await new Promise((r) => srv.listen(0, r)); const base = `http://127.0.0.1:${srv.address().port}`;
const { startSampleHost } = await import('../design/site/tools/sample-host.mjs');
const host = plan.shots.some((s) => s.host) ? await startSampleHost(process.cwd()) : null;
const b = await chromium.launch({ channel: 'chrome' });
fs.mkdirSync(out, { recursive: true }); const log = {}; const queue = [...plan.shots];
const controls = () => { const seen = []; const walk = (n) => { for (const e of n.querySelectorAll('*')) { if (e.matches('a[href],button,input,select,textarea,summary,md-filled-button,md-filled-tonal-button,md-outlined-button,md-text-button,md-icon-button,md-outlined-text-field,md-switch,md-slider,md-filter-chip,md-checkbox,md-radio,mr-select,[role=tab],[role=switch],[role=menuitem]')) seen.push(`${e.tagName.toLowerCase()}|${(e.getAttribute('aria-label') || e.getAttribute('label') || e.textContent || e.getAttribute('name') || '').replace(/\s+/g, ' ').trim().slice(0, 80)}`); } }; walk(document); return seen; };
const one = async (s) => {
  const [w, h] = s.size ?? [1280, 860];
  const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: s.dark ? 'dark' : 'light', reducedMotion: s.motion ? 'no-preference' : 'reduce', timezoneId: 'America/Toronto', isMobile: w < 600, hasTouch: w < 600 });
  const set = { version: 1, demo: !s.host, onboarded: true, tourDone: true, sounds: false, reducedMotion: s.motion ? 'off' : 'on', funnyEn: 1, lastCleanReminder: 4102444800000, theme: s.dark ? 'dark' : 'light', ...(plan.settings ?? {}), ...(s.set ?? {}) };
  await c.addInitScript((v) => { Math.random = () => 0.5; if (!localStorage.getItem('material-radicle.settings.v1')) localStorage.setItem('material-radicle.settings.v1', v); }, JSON.stringify(set));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p.goto(`${s.host ? host.url : base}/#/${s.at}`, { waitUntil: 'load' });
  if (s.host) { await p.evaluate(() => fetch('/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'alice', password: 'sample-password-only' }) }).then((r) => r.status === 200 ? 0 : fetch('/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'alice', password: 'sample-password-only' }) }))).catch(() => {}); await p.reload(); }
  await p.waitForTimeout(s.wait ?? 1300);
  for (const step of s.do ?? []) { try { if (step.click) await p.locator(step.click).first().click({ timeout: 4000 }); if (step.right) await p.locator(step.right).first().click({ button: 'right', timeout: 4000 }); if (step.key) await p.keyboard.press(step.key); if (step.js) await p.evaluate(step.js); } catch (e) { errs.push(`step: ${String(e).slice(0, 160)}`); } await p.waitForTimeout(600); }
  if (s.tall) { const H = await p.evaluate(() => Math.max(...[...document.querySelectorAll('.dock-page')].map((x) => x.scrollHeight - x.clientHeight), 0)); if (H > 0) { await p.setViewportSize({ width: w, height: Math.min(h + H + 4, 4000) }); await p.waitForTimeout(500); } }
  const over = await p.evaluate(() => [...document.querySelectorAll('.dock-page')].filter((x) => x.offsetParent && x.scrollWidth > x.clientWidth + 1).length || document.documentElement.scrollWidth > innerWidth);
  if (s.motion) await p.evaluate(() => { for (const a of document.getAnimations()) { const n = a.animationName; if (n === 'sheen' || n === 'glow') { a.pause(); a.currentTime = a.effect.getTiming().duration * (n === 'sheen' ? .27 : .5); } } });
  const lit = await p.evaluate(() => { const seen = []; const walk = (n) => { for (const e of n.querySelectorAll('*')) { if (e.shadowRoot && !e.localName.startsWith('md-')) walk(e.shadowRoot); if (e.matches('.shine, md-filled-button, .primary-btn, .hub-green') && e.getClientRects().length) seen.push(`${e.matches('.shine') ? 'LIT' : 'dull'}${e.hasAttribute('disabled') || e.disabled ? ' off' : ''}|${e.textContent.replace(/\s+/g, ' ').trim().slice(0, 50)}`); } }; walk(document); return seen; });
  await p.screenshot({ path: path.join(out, `${s.name}.png`) });
  log[s.name] = { errs, over, lit, controls: await p.evaluate(controls) };
  console.log(s.name, errs.length ? errs : 'ok', over ? 'OVERFLOW' : ''); await c.close();
};
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) { const s = queue.shift(); await one(s).catch((e) => { log[s.name] = { errs: [String(e)] }; console.log(s.name, String(e)); }); } }));
fs.writeFileSync(path.join(out, 'log.json'), JSON.stringify(log, null, 1)); await b.close(); srv.close(); await host?.close(); process.exit(0);
