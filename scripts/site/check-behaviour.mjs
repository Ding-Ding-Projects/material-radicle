// Drives the built site in a headless browser and checks what the controls actually do.
//   node scripts/site/check-behaviour.mjs
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, serve, sleep } from '../../design/site/tools/browser.mjs';

const out = resolve(fileURLToPath(new URL('../../out/site/', import.meta.url)));
const has = (file) => existsSync(join(out, file));
const site = await serve(out);
const browser = await launch();
let passed = 0, failed = 0;
const check = (name, ok) => { if (ok) passed++; else { failed++; console.log(`FAILED: ${name}`); } };

async function open(file, { width = 1280, reduced = false } = {}) {
  const p = await browser.page();
  await p.before('Math.random = () => 0.5;');
  await p.media({ 'prefers-reduced-motion': reduced ? 'reduce' : 'no-preference', 'prefers-color-scheme': 'light' });
  await p.size(width, 900, 1, width < 600);
  await p.go(`${site.url}/${file}`);
  await p.eval('localStorage.clear(); location.reload()').catch(() => {});
  await sleep(500);
  return p;
}
const click = (p, selector) => p.eval(`(() => { document.querySelector(${JSON.stringify(selector)}).click(); return 1; })()`);
const visible = (p, selector) => p.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; })()`);
const small = `[...document.querySelectorAll('button, select, input:not([type=hidden]), .btn')].filter((e) => e.getClientRects().length && (e.closest('label') ?? e).getBoundingClientRect().height < 40).map((e) => e.outerHTML.slice(0, 80))`;
const unnamed = `[...document.querySelectorAll('button, select, input, a[href]')].filter((e) => !(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.length || e.getAttribute('title') || e.querySelector('img[alt]:not([alt=""])'))).map((e) => e.outerHTML.slice(0, 80))`;

try {
  // Home
  let p = await open('index.html');
  check('home: the patch travels', await p.eval(`document.getElementById('stage').classList.contains('live')`));
  await click(p, '#motion');
  check('home: the pause button stops it', !(await p.eval(`document.getElementById('stage').classList.contains('live')`)));
  await click(p, '[data-story]:nth-of-type(2)');
  check('home: choosing a step changes the picture', await p.eval(`document.querySelectorAll('[data-story][aria-pressed="true"]').length === 1 && document.querySelectorAll('[data-fig].on').length === 1`));
  await p.eval(`(() => { const s = document.querySelector('[data-set="lang"]'); s.value = 'yue'; s.dispatchEvent(new Event('change')); return 1; })()`);
  check('home: Cantonese can be chosen', await p.eval(`document.documentElement.lang === 'yue-Hant-HK' && !document.querySelector('h1 .l-en').getClientRects().length`));
  await click(p, '.plainpick input');
  check('home: the plain look can be chosen', await p.eval(`'plain' in document.documentElement.dataset`));
  await p.eval('location.reload()').catch(() => {});
  await sleep(500);
  check('home: choices are kept', await p.eval(`document.documentElement.dataset.lang === 'yue' && 'plain' in document.documentElement.dataset`));
  check('home: controls are tall enough', (await p.eval(small)).length === 0);
  check('home: controls have names', (await p.eval(unnamed)).length === 0);
  await p.close();

  p = await open('index.html', { reduced: true });
  check('home: reduced motion stops the patch', !(await p.eval(`document.getElementById('stage').classList.contains('live')`)) && !(await visible(p, '#motion')));
  await p.close();

  p = await open('index.html', { width: 390 });
  await click(p, '.menu');
  await sleep(200);
  check('phone: the menu opens and can be seen', await visible(p, '#sheet a'));
  await p.eval(`(() => { dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return 1; })()`);
  check('phone: Escape closes the menu', !(await visible(p, '#sheet a')));
  await p.close();
} finally { await browser.close(); site.close(); }
console.log(`${passed} checks passed, ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
