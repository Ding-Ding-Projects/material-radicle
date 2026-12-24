// Captures the built web app for the website pictures (site/shots): demo mode for the network
// pages, and the real host server with a sample Git repository for the Git pages.
// Run `npm run build -w ui` first.
//   node scripts/site/capture-app.mjs [name ...]
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, serve, sleep } from '../../design/site/tools/browser.mjs';
import { startSampleHost } from '../../design/site/tools/sample-host.mjs';

const root = new URL('../../', import.meta.url);
const out = new URL('../../site/shots/', import.meta.url);
const repo = '#/repo/' + encodeURIComponent('rad:z3demoGardenWq8mLrT1p3PpL9Zr4L');
const patch = `${repo}/patch/p1a2b3c4d5e6f70818293a4b5c6d7e8f90123456`;
const issue = `${repo}/issue/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678`;
// Three peers: three real settings of the app's own colour and theme options.
const ALICE = { seedColor: '#5b5bd6', theme: 'light' }, BO = { seedColor: '#c2570c', theme: 'dark' }, CHEN = { seedColor: '#0f766e', theme: 'light' };
const NIGHT = { seedColor: '#5b5bd6', theme: 'dark' };
// name: [route, width, height, look, { crop: selector, host: true for the real host server }]
const SHOTS = {
  'patch-alice': [patch, 1280, 860, ALICE], 'patch-bo': [patch, 1280, 860, BO], 'patch-chen': [patch, 390, 800, CHEN],
  'home': ['#/home', 1280, 860, ALICE], 'repos': ['#/repos', 1280, 860, ALICE], 'source': [`${repo}/source`, 1280, 860, ALICE],
  'issue': [issue, 1280, 860, ALICE], 'nodes': ['#/nodes', 1280, 860, ALICE], 'network': [`${repo}/network`, 1280, 860, ALICE], 'settings': ['#/settings', 1280, 860, ALICE],
  'git-changes': ['#/git/demo-garden/changes', 1280, 860, ALICE, { host: true }],
  'git-history': ['#/git/demo-garden/history', 1280, 860, ALICE, { host: true }], 'git-history-dark': ['#/git/demo-garden/history', 1280, 860, NIGHT, { host: true }],
  'crop-revision': [patch, 1280, 2200, ALICE, { crop: '.revisions', until: '.revisions .review' }], 'crop-diff': [`${patch}/changes`, 1280, 2200, ALICE, { crop: '.detail-main details.diff-file', wait: 2500 }],
  'crop-revision-phone': [patch, 390, 3200, ALICE, { crop: '.revisions', until: '.revisions .review' }], 'crop-diff-phone': [`${patch}/changes`, 390, 3200, ALICE, { crop: '.detail-main details.diff-file', wait: 2500 }],
  'crop-review': [patch, 1280, 2200, ALICE, { crop: '.detail-side' }],
};
// A person who closed the page tabs they do not use, so the open repository's tab is in view.
const PAGES = ['home', 'repos', 'inbox', 'git', 'nodes', 'identity', 'confusion', 'history', 'changelog', 'help', 'settings'];
const KEEP = ['home', 'repos', 'inbox'];

mkdirSync(out, { recursive: true });
const site = await serve(fileURLToPath(new URL('ui/dist/', root)));
const host = await startSampleHost(fileURLToPath(root));
const browser = await launch();
try {
  const only = process.argv.slice(2);
  for (const [name, [hash, w, h, look, opts = {}]] of Object.entries(SHOTS)) {
    if (only.length && !only.includes(name)) continue;
    const p = await browser.page();
    const settings = { version: 1, demo: !opts.host, onboarded: true, tourDone: true, sounds: false, reducedMotion: 'on', funnyEn: 1, lastCleanReminder: 4102444800000, openTabs: KEEP, everOffered: PAGES, closedTabs: PAGES.filter((x) => !KEEP.includes(x)), ...look };
    // No random dim sum surprise in the pictures.
    await p.before(`Math.random = () => 0.5; localStorage.setItem('material-radicle.settings.v1', ${JSON.stringify(JSON.stringify(settings))});`);
    await p.size(w, h, 2, w < 600);
    await p.go(`${(opts.host ? host : site).url}/${hash}`);
    if (opts.host) {
      // The host shows its Git pages to the signed in owner only, so this throwaway host gets one.
      await p.eval(`fetch('/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'alice', password: 'sample-password-only' }) }).then((r) => r.status)`);
      await p.eval('location.reload()');
      await sleep(1500);
    }
    await p.eval('document.fonts.ready.then(() => 1)');
    await sleep(opts.wait ?? 1000);
    const clip = opts.crop ? await p.eval(`(() => { const r = document.querySelector(${JSON.stringify(opts.crop)}).getBoundingClientRect(); const end = ${opts.until ? `document.querySelector(${JSON.stringify(opts.until)}).getBoundingClientRect().bottom + 16` : 'r.bottom'}; return { x: r.x, y: r.y, width: r.width, height: end - r.y }; })()`) : undefined;
    writeFileSync(new URL(`${name}.webp`, out), await p.shot({ format: 'webp', quality: 86, clip }));
    console.log(name, clip ? `${Math.round(clip.width)}x${Math.round(clip.height)}` : '', p.problems.length ? p.problems.slice(0, 2) : 'ok');
    await p.close();
  }
} finally { await browser.close(); await host.close(); site.close(); }
