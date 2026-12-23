// A small headless Edge or Chrome driver over the DevTools protocol, plus a static file server.
// Used to capture the app and to render the boards. No dependencies: Node 22 or newer.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const CANDIDATES = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Serves a folder. `extra` maps an exact path to a file elsewhere. */
export async function serve(root, extra = {}) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = extra[path] ?? join(root, normalize(path === '/' ? '/index.html' : path).replace(/^([.][.][/\\])+/, ''));
    if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

export async function launch() {
  const exe = CANDIDATES.find((p) => existsSync(p));
  if (!exe) throw new Error('No Edge or Chrome found. Set BROWSER_PATH.');
  const profile = mkdtempSync(join(tmpdir(), 'mr-boards-'));
  const child = spawn(exe, ['--headless=new', '--disable-sync', '--disable-features=msImplicitSignin', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  const ws = await new Promise((resolve, reject) => {
    let out = '';
    child.stderr.on('data', (d) => { out += d; const m = out.match(/ws:\/\/\S+/); if (m) resolve(m[0]); });
    child.on('exit', () => reject(new Error('The browser closed before it was ready.')));
  });
  const sock = new WebSocket(ws);
  await new Promise((r) => { sock.onopen = r; });
  let id = 0;
  const waiting = new Map();
  const listeners = new Set();
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result); } else for (const l of listeners) l(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { waiting.set(++id, { resolve, reject }); sock.send(JSON.stringify({ id, method, params, sessionId })); });

  async function page() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId);
    const problems = [];
    listeners.add((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 400));
    });
    await s('Page.enable'); await s('Runtime.enable');
    const p = {
      problems,
      size: (width, height, scale = 1, mobile = false) => s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile }),
      media: (features) => s('Emulation.setEmulatedMedia', { features: Object.entries(features).map(([name, value]) => ({ name, value })) }),
      before: (source) => s('Page.addScriptToEvaluateOnNewDocument', { source }),
      go: async (url) => { await s('Page.navigate', { url }); await sleep(150); for (let i = 0; i < 60 && (await p.eval('document.readyState')) !== 'complete'; i++) await sleep(100); },
      eval: async (expression) => { const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
      shot: async ({ format = 'png', quality, clip } = {}) => Buffer.from((await s('Page.captureScreenshot', { format, quality, clip: clip && { scale: 1, ...clip }, captureBeyondViewport: !!clip })).data, 'base64'),
      send: s,
      close: () => send('Target.closeTarget', { targetId }),
    };
    return p;
  }
  return { page, close: async () => { await send('Browser.close').catch(() => {}); await sleep(400); child.kill(); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system clears its temp folder */ } } };
}
