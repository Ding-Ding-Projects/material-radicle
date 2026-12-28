// Renders boards in a headless browser, checks them, and writes one frame per board.
//   node design/tools/render.mjs [Board ...] [--phone-dir <folder>] [--film-dir <folder>] [--play-dir <folder>]
// --phone-dir also saves each board at 360px. --film-dir saves the dark theme and five moments of the entrance.
// --play-dir presses Replay on a Motion board, slowed down, and saves sheets of moments after every press.
// Needs Edge or Chrome (or BROWSER=<path>). No packages. Starts its own browser and stops only that.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const canvas = join(here, '..', 'canvas');
const frames = join(here, '..', 'frames');
const args = process.argv.slice(2);
const at = args.indexOf('--phone-dir');
const phoneDir = at >= 0 ? args.splice(at, 2)[1] : null;
const fi = args.indexOf('--film-dir');
const filmDir = fi >= 0 ? args.splice(fi, 2)[1] : null;
const pi = args.indexOf('--play-dir');
const playDir = pi >= 0 ? args.splice(pi, 2)[1] : null;
const index = JSON.parse(readFileSync(join(canvas, 'canvas.json'), 'utf8'));
const names = args.length ? args : index.order.map((f) => f.replace('.dc.html', ''));
const heightsFile = join(here, 'heights.json');
const heights = existsSync(heightsFile) ? JSON.parse(readFileSync(heightsFile, 'utf8')) : {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = createServer((q, r) => {
  const f = decodeURIComponent(new URL(q.url, 'http://x').pathname.slice(1));
  if (f === 'support.js') { r.setHeader('content-type', 'text/javascript'); return r.end(readFileSync(join(here, 'preview-runtime.js'))); }
  if (!/^[\w.-]+\.dc\.html$/.test(f) || !existsSync(join(canvas, f))) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(readFileSync(join(canvas, f)));
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;

const exe = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((x) => x && existsSync(x));
if (!exe) { console.error('No Edge or Chrome found. Set BROWSER to one.'); process.exit(2); }
const profile = mkdtempSync(join(tmpdir(), 'mr-boards-'));
const child = spawn(exe, [...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), '--headless=new', '--disable-sync', '--disable-features=msImplicitSignin', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const portFile = join(profile, 'DevToolsActivePort');
for (let i = 0; i < 100 && !existsSync(portFile); i++) await wait(100);
process.on('exit', () => { if (child.exitCode == null) child.kill(); });
await wait(200);
const port = readFileSync(portFile, 'utf8').split('\n')[0];
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); let errors = []; let loaded;
ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data);
  if (d.id) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.no(new Error(d.error.message)) : p.ok(d.result); }
  else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
  else if (d.method === 'Page.loadEventFired') loaded?.();
});
const send = (method, params = {}) => new Promise((ok, no) => { pending.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
const size = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
const open = async (name, q = '') => { errors = []; const l = new Promise((r) => { loaded = r; }); await send('Page.navigate', { url: `${base}/${name}.dc.html${q}` }); await l; await run('document.fonts.ready.then(() => 1)'); };
// Frames show the finished state: motion is switched off just before the picture.
const settle = () => run('(async () => { document.querySelector(".mr").dataset.motion = "off"; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); })()');
const shot = async (file, width, height) => { await settle(); await wait(250); const kind = file.endsWith('.webp') ? { format: 'webp', quality: 88 } : { format: 'png' }; const { data } = await send('Page.captureScreenshot', { ...kind, captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } }); writeFileSync(file, Buffer.from(data, 'base64')); };
await send('Page.enable'); await send('Runtime.enable');

/** Runs in the page. Returns the faults a picture can hide. */
const inspect = (targetSize) => {
  const out = [];
  const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
  const W = document.documentElement.clientWidth;
  const inScroller = (el) => { for (let p = el.parentElement; p && !p.classList.contains('mr'); p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false; };
  if (document.documentElement.scrollWidth > W) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${W}`);
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data]; };
  const lum = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const back = (el) => { for (let p = el; p; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.backgroundImage !== 'none') return null; const c = rgb(cs.backgroundColor); if (c[3] > 250) return c; if (c[3] > 5) return null; } return [255, 255, 255, 255]; };
  const seen = new Set();
  for (const el of document.querySelectorAll('.mr *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if ((r.right > W + 1 || r.left < -1) && !inScroller(el) && !el.closest('svg') && getComputedStyle(el).position !== 'absolute') out.push(`runs off the side: ${name(el)}`);
    if (el.matches('button,a,select,input:not([type=checkbox]),textarea')) {
      if (!name(el) && !el.id) out.push(`control without a name: ${el.outerHTML.slice(0, 60)}`);
      if (targetSize && r.height < targetSize - 0.5 && !el.closest('p,li p,dd,td,.inline')) out.push(`target ${Math.round(r.height)}px high: ${name(el)}`);
    }
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    if (own && !el.closest(':disabled,.sr,.sample')) {
      const cs = getComputedStyle(el); const b = back(el);
      if (el.scrollWidth > el.clientWidth + 1 && /hidden|clip/.test(cs.overflowX) && !el.matches('.ms,.shine')) out.push(`text cut: ${name(el)}`);
      if (b) { const a = lum(rgb(cs.color)), c = lum(b); const k = (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05); if (k < (el.classList.contains('ms') ? 3 : 4.5)) out.push(`contrast ${k.toFixed(2)}: ${name(el)}`); }
      if (parseFloat(cs.fontSize) < 11) out.push(`type ${cs.fontSize}: ${name(el)}`);
    }
  }
  return out.filter((x) => !seen.has(x) && seen.add(x)).slice(0, 8);
};
const clickAll = async () => { for (const b of [...document.querySelectorAll('.mr button:not(:disabled)')]) if (b.isConnected) { b.click(); await 0; } return window.__problems.slice(0, 5); };
const heading = () => { const out = []; if (document.querySelectorAll('h1').length !== 1) out.push(`${document.querySelectorAll('h1').length} h1 headings`); const n = document.querySelectorAll('.shine').length; if (n > 1) out.push(`${n} filled actions`); return out; };

/** More pictures of one board: views/*.json maps a board to { picture name: board state }. _click presses one part after that. */
const viewDir = join(here, 'views');
const views = Object.assign({}, ...(existsSync(viewDir) ? readdirSync(viewDir).map((f) => JSON.parse(readFileSync(join(viewDir, f), 'utf8'))) : []));
/** One row of moments for every step of Replay. The board runs slowly so each moment can be caught; times are the real ones. */
async function playSheets(name, b, h, phone) {
  mkdirSync(playDir, { recursive: true });
  await send('Emulation.setEmulatedMedia', { features: [] });
  await size(b.w, h, phone);
  await open(name);
  const slow = 8, early = [30, 90, 160, 240, 340, 600], later = [850, 1150, 1400, 2000, 2600, 3200];
  const steps = await run(`(() => { const c = window.__board, go = c.run.bind(c); c.film = ${slow}; c.run = (x) => { c.__t = performance.now(); c.__steps = x.map((y) => [y[0], typeof y[1] === 'string' ? y[1] : 'script']); go(x); }; c.find('Replay').click(); return c.__steps; })()`);
  const rows = []; let at = 0;
  for (const [n, [ms, what]] of steps.entries()) {
    at += ms; const cells = [], gap = steps[n + 1]?.[0] ?? 3400;
    for (const m of [...early, ...later].filter((x) => x < gap)) {
      const left = await run(`${(at + m) * slow} - (performance.now() - window.__board.__t)`);
      if (left > 0) await wait(left);
      const real = await run('performance.now() - window.__board.__t');
      const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80, clip: { x: 0, y: 0, width: b.w, height: h, scale: phone ? 0.9 : 0.44 } });
      cells.push(`<figure><img src="data:image/jpeg;base64,${data}"><figcaption>${Math.round(real / slow - at)} ms</figcaption></figure>`);
    }
    rows.push(`<h2>${what}</h2><div>${cells.join('')}</div>`);
  }
  for (let i = 0; i < rows.length; i += 3) {
    const { frameTree } = await send('Page.getFrameTree');
    await size(phone ? 2000 : 1950, 1200);
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<style>body{margin:8px;font:14px system-ui}h2{margin:6px 0;font-size:15px}div{display:grid;grid-template-columns:repeat(${phone ? 6 : 3},auto);justify-content:start;gap:6px}figure{margin:0}img{display:block;border:1px solid #999}</style>${rows.slice(i, i + 3).join('')}` });
    await wait(300);
    const tall = await run('document.documentElement.scrollHeight');
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: phone ? 2000 : 1950, height: tall, scale: 1 } });
    writeFileSync(join(playDir, `${name}-${i / 3 + 1}.png`), Buffer.from(data, 'base64'));
  }
}

let bad = 0;
for (const name of names) {
  const b = index.boards[`${name}.dc.html`];
  if (!b) { console.log(`${name}: no such board`); bad++; continue; }
  const faults = [];
  const add = (where, xs) => xs.forEach((x) => faults.push(`${where}: ${x}`));
  const phone = b.expand !== 'fill';
  await send('Emulation.setEmulatedMedia', { features: [] });
  await size(b.w, phone ? b.h : 860, phone);
  await open(name);
  await wait(1100);
  add('motion on', await run('[...document.querySelectorAll(".mr section, .mr [role=dialog]")].filter((e) => getComputedStyle(e).opacity !== "1").length ? ["a panel is still faded after 1.1 s"] : []'));
  const h = phone ? b.h : await run('Math.ceil(document.querySelector(".mr").getBoundingClientRect().height)');
  if (!phone) heights[name] = h;
  await size(b.w, h, phone); await wait(600);
  mkdirSync(frames, { recursive: true });
  await shot(join(frames, `${name}.webp`), b.w, h);
  add(`${b.w}px`, await run(`(${inspect})(${phone ? 44 : 0})`));
  add('page', await run(`(${heading})()`));
  if (phone) add('phone', await run('(() => { const r = document.querySelector(".mr"); return r.scrollHeight > r.clientHeight + 1 ? [`content is ${r.scrollHeight}px in a ${r.clientHeight}px frame`] : []; })()'));
  add('dark', (await open(name, '?dark=true&motion=false'), await run(`(${inspect})(0)`)));
  add('motion off', (await run('document.getAnimations().length')) ? ['something still moves'] : []);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await open(name);
  add('reduced motion', (await run('document.getAnimations().length')) ? ['something still moves'] : []);
  if (!phone) {
    await size(360, 780, true); await open(name);
    add('360px', await run(`(${inspect})(44)`));
    if (phoneDir) { mkdirSync(phoneDir, { recursive: true }); const tall = Math.min(6000, await run('document.documentElement.scrollHeight')); await size(360, tall, true); await shot(join(phoneDir, `${name}.png`), 360, tall); }
  }
  add('clicking', await run(`(${clickAll})()`));
  for (const [view, state] of Object.entries(views[name] ?? {})) {
    const show = async (q, w, tall, touch) => { await size(w, tall, touch); await open(name, q); const { _click, ...rest } = state; await run(`window.__board.setState(${JSON.stringify(rest)})`); await wait(60); if (_click) { await run(`document.querySelector(${JSON.stringify(_click)}).click()`); await wait(260); } };
    const check = async (where, target) => add(where, await run(`(${inspect})(${target})`));
    await show('', b.w, phone ? b.h : 860, phone);
    const tall = phone ? b.h : await run('Math.ceil(document.querySelector(".mr").getBoundingClientRect().height)');
    await size(b.w, tall, phone); await wait(700);
    await shot(join(frames, `${name}-${view}.webp`), b.w, tall);
    await check(view, phone ? 44 : 0); add(view, await run(`(${heading})()`));
    if (phone) add(view, await run('(() => { const r = document.querySelector(".mr"); return r.scrollHeight > r.clientHeight + 1 ? [`content is ${r.scrollHeight}px in a ${r.clientHeight}px frame`] : []; })()'));
    await show('?dark=true&motion=false', b.w, phone ? b.h : 860, phone); await check(`${view} dark`, 0);
    if (!phone) { await show('', 360, 780, true); await check(`${view} 360px`, 44); }
  }
  add('script', errors.map((e) => e.split('\n')[0]));
  if (filmDir) {
    mkdirSync(filmDir, { recursive: true });
    await send('Emulation.setEmulatedMedia', { features: [] });
    await size(b.w, h, phone);
    await open(name, '?dark=true&motion=false');
    await shot(join(filmDir, `${name}-dark.png`), b.w, h);
    for (const t of [0, 100, 250, 450, 900]) {
      await open(name);
      await run(`document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ${t}; })`);
      await wait(150);
      const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: b.w, height: h, scale: 0.5 } });
      writeFileSync(join(filmDir, `${name}-${t}.png`), Buffer.from(data, 'base64'));
    }
  }
  if (playDir && b.page === 'motion') await playSheets(name, b, phone ? b.h : Math.min(h, 780), phone);
  bad += faults.length;
  console.log(`${faults.length ? 'CHECK' : 'ok   '} ${name} ${b.w}x${h}${faults.map((f) => `\n        ${f}`).join('')}`);
}
writeFileSync(heightsFile, JSON.stringify(Object.fromEntries(Object.entries(heights).filter(([n]) => index.boards[`${n}.dc.html`]).sort()), null, 1) + '\n');
await send('Browser.close').catch(() => {});
await new Promise((r) => (child.exitCode != null ? r() : child.once('exit', r)));
server.close();
for (let i = 0; i < 10; i++) { try { rmSync(profile, { recursive: true, force: true }); break; } catch { await wait(300); } }
console.log(bad ? `${bad} things to look at.` : 'No faults found.');
process.exitCode = bad ? 1 : 0;
