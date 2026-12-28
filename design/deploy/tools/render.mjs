// Opens each board in a headless browser, checks it, and writes one picture per board to frames/.
//   node design/deploy/tools/render.mjs [names...] [--out folder] [--size 900x640] [--set dark=true]
//        [--reduced] [--click "text"] [--support path/to/support.js]
// Without --support it uses preview-runtime.js, a small stand-in for the canvas runtime.
// BROWSER names another Chromium based browser. No window is opened.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const canvas = join(here, '..', 'canvas');
const modules = join(here, '..', '..', '..', 'node_modules');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(`--${k}`); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const flag = (k) => { const i = args.indexOf(`--${k}`); if (i < 0) return false; args.splice(i, 1); return true; };
const out = resolve(opt('out') ?? join(here, '..', 'frames'));
const size = opt('size')?.split('x').map(Number);
const set = opt('set');
const click = opt('click');
const support = opt('support');
const reduced = flag('reduced');

const index = JSON.parse(readFileSync(join(canvas, 'canvas.json'), 'utf8'));
const names = args.length ? args : index.order.map((f) => f.replace('.dc.html', ''));
const FONTS = [['Google Sans Flex', '@fontsource-variable/google-sans-flex/files/google-sans-flex-latin-full-normal.woff2', '1 1000'], ['Google Sans Code', '@fontsource-variable/google-sans-code/files/google-sans-code-latin-wght-normal.woff2', '300 800'], ['Material Symbols Rounded', 'material-symbols/material-symbols-rounded.woff2', '100 700']];
const css = FONTS.map(([f, , w], i) => `@font-face{font-family:'${f}';src:url(/font/${i}) format('woff2');font-weight:${w}}`).join('');

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const send = (type, body) => { res.writeHead(200, { 'content-type': type }); res.end(body); };
  if (path === '/support.js') return send('text/javascript', readFileSync(support ?? join(here, 'preview-runtime.js')));
  if (path.startsWith('/font/')) return send('font/woff2', readFileSync(join(modules, FONTS[Number(path.slice(6))][1])));
  const file = join(canvas, path.slice(1));
  if (!/^\/[\w-]+\.dc\.html$/.test(path) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  let html = readFileSync(file, 'utf8');
  // A browser moves unknown tags out of a table while parsing. Templates may stay, so the preview uses those.
  if (!support) html = html.replace(/<sc-for /g, '<template data-loop ').replace(/<\/sc-for>/g, '</template>');
  send('text/html; charset=utf-8', html.replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, `<style>${css}</style>`));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = process.env.BROWSER ?? ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!browser) throw new Error('No Chromium based browser found. Set BROWSER.');
const profile = mkdtempSync(join(tmpdir(), 'deploy-boards-'));
const child = spawn(browser, ['--headless=new', '--disable-sync', '--disable-features=msImplicitSignin', '--disable-extensions', '--disable-component-extensions-with-background-pages', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
const wsUrl = await new Promise((ok, no) => { let t = ''; child.stderr.on('data', (d) => { t += d; const m = /ws:\/\/\S+/.exec(t); if (m) ok(m[0]); }); child.on('exit', () => no(new Error('The browser closed early.'))); });
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let n = 0; const waits = new Map(); const errors = [];
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id) { const w = waits.get(m.id); waits.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); } else if (m.method === 'Runtime.exceptionThrown' && JSON.stringify(m.params).includes(base)
    // Edge's own built-in extensions report this one inside every page now and then. The boards have no listeners of that kind.
    && !/message channel closed|Receiving end does not exist/.test(JSON.stringify(m.params))) errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); });
const send = (method, params = {}, sessionId) => new Promise((a, b) => { waits.set(++n, [a, b]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });

// Runs inside the page: text cut off, controls outside the window, holes left as text, low contrast.
const CHECK = `(() => {
  const found = [...(window.__problems ?? [])]; const W = innerWidth, H = innerHeight;
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/\\s+/g, ' ').slice(0, 50);
  const root = document.querySelector('.mr'); if (!root) return ['the board did not render'];
  if (/\\{\\{/.test(root.innerHTML)) found.push('a hole was left as text');
  if (document.documentElement.scrollWidth > W) found.push('the page is wider than the window by ' + (document.documentElement.scrollWidth - W));
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
  const lum = (c) => { const f = c.slice(0, 3).map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const ground = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3] > 250) return c; } return [255, 255, 255, 255]; };
  for (const e of root.querySelectorAll('*')) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !/auto|scroll/.test(s.overflowX) && s.display !== 'inline' && !e.matches('.ms,.shine,.sw,input,select,.mr') && s.overflowX !== 'visible' && !s.clipPath.includes('inset')) found.push('cut off: ' + name(e));
    if (s.overflowY === 'hidden' && e.scrollHeight > e.clientHeight + 2 && e.clientHeight && !e.matches('.ms,.shine,.sw,.mr,input,select') && !s.clipPath.includes('inset')) found.push('cut off below: ' + name(e));
    const page = document.documentElement.scrollHeight > H + 1;
    const scroller = e.parentElement?.closest('.box,.scroll,.side,.nav,pre,[role=dialog],.work');
    if (e.matches('button,a,input,select') && !s.clipPath.includes('inset') && !scroller && (r.right > W + 1 || r.left < -1 || (!page && r.bottom > H + 1))) found.push('outside the window: ' + name(e));
    if (e.matches('button,select,a[href],label.opt') && r.height < 24) { if (!e.closest('td,p,span')) found.push('small target: ' + name(e) + ' ' + Math.round(r.height)); }
    if (scroller && e.matches('button,label,p,h1,h2,dl,input:not([type=radio]):not([type=checkbox])') && scroller.matches('.scroll,.side') && r.right > scroller.getBoundingClientRect().right + 1) found.push('past its column: ' + name(e));
    if ([...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && !e.closest('[aria-hidden=true],:disabled') && !e.closest('button:disabled')) {
      const a = lum(rgb(s.color)), b = lum(ground(e)); const k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (k < 4.5 && !(parseFloat(s.fontSize) >= 24 && k >= 3)) found.push('contrast ' + k.toFixed(1) + ': ' + name(e));
      if (parseFloat(s.fontSize) < 12) found.push('small text: ' + name(e));
    }
  }
  const sc = document.querySelector('.scroll'); const over = sc ? sc.scrollHeight - sc.clientHeight : 0; const side = document.querySelector('.side'); const so = side ? side.scrollHeight - side.clientHeight : 0;
  const filled = [...root.querySelectorAll('.shine')].filter((e) => e.getBoundingClientRect().width && !e.closest('[role=dialog]')).length; if (filled > 1) found.push(filled + ' primary actions');
  const ids = [...root.querySelectorAll('[id]')].map((e) => e.id); if (new Set(ids).size !== ids.length) found.push('repeated id');
  return { found: [...new Set(found)], scrolls: over, side: so };
})()`;

mkdirSync(out, { recursive: true });
let bad = 0;
try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, s); await send('Runtime.enable', {}, s);
  if (reduced) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, s);
  for (const name of names) {
    const b = index.boards[`${name}.dc.html`]; if (!b) throw new Error(`No board ${name}`);
    const [w, h] = size ?? [b.w, b.h];
    errors.length = 0;
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, s);
    await send('Page.navigate', { url: `${base}/${name}.dc.html${set ? `?${set}` : ''}` }, s);
    const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, s)).result.value;
    for (let i = 0; i < 100 && !(await js(`!!document.querySelector('.mr')`)); i++) await new Promise((r) => setTimeout(r, 100));
    await js(`document.fonts.ready.then(() => 1)`);
    if (click) { const hit = await js(`(() => { const e = [...document.querySelectorAll('button,label,a,summary')].find((x) => x.textContent.includes(${JSON.stringify(click)})); e?.click(); return !!e; })()`); if (!hit) errors.push(`nothing to click named ${click}`); }
    await new Promise((r) => setTimeout(r, 1900));
    const r = await js(CHECK);
    const found = [...(Array.isArray(r) ? r : r.found), ...errors];
    const { data } = await send('Page.captureScreenshot', { format: 'webp', quality: 88 }, s);
    writeFileSync(join(out, `${name}.webp`), Buffer.from(data, 'base64'));
    if (found.length) bad++;
    console.log(`${found.length ? 'FIX ' : 'ok  '} ${name} ${w}x${h}${r.scrolls > 1 ? ` scrolls ${r.scrolls}` : ''}${r.side > 1 ? ` side scrolls ${r.side}` : ''}${found.map((f) => `\n       ${f}`).join('')}`);
  }
} finally {
  await send('Browser.close').catch(() => {});
  await new Promise((r) => { if (child.exitCode !== null) return r(); child.once('exit', r); setTimeout(r, 4000); });
  server.close();
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { console.warn('The temporary browser profile could not be removed.'); }
}
process.exit(bad ? 1 : 0);
