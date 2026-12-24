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
/** "a >>> b" looks for b inside the shadow root of a. */
const click = (p, selector) => p.eval(`(() => { ${JSON.stringify(selector)}.split(' >>> ').reduce((at, s) => (at.shadowRoot ?? at).querySelector(s), document).click(); return 1; })()`);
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
  await click(p, '#lang-top >>> button');
  await sleep(300);
  check('home: the language list opens below its button', await p.eval(`(() => { const pop = [...document.body.children].find((e) => e.shadowRoot?.querySelector('[role="listbox"]')); const box = pop.shadowRoot.querySelector('.pop').getBoundingClientRect(); const b = document.getElementById('lang-top').getBoundingClientRect(); return box.height > 100 && Math.abs(box.top - b.bottom - 6) < 2 && box.right <= innerWidth; })()`));
  await p.eval(`(() => { const pop = [...document.body.children].find((e) => e.shadowRoot?.querySelector('[role="listbox"]')); pop.shadowRoot.querySelectorAll('[role="option"]')[1].click(); return 1; })()`);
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

  // Documentation search, plain and with a pattern
  const type = (p, text) => p.eval(`(() => { const i = document.querySelector('[data-search] input[type=search]'); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input')); return 1; })()`);
  const status = (p) => p.eval(`document.querySelector('[data-search] .status').textContent`);
  p = await open('docs/index.html');
  await type(p, 'seed'); await sleep(500);
  check('docs: plain search finds results', await p.eval(`document.querySelectorAll('#results a').length > 0`));
  await click(p, '[data-regex]');
  await type(p, 'se+d\\b'); await sleep(900);
  check('docs: a pattern finds results', await p.eval(`document.querySelectorAll('#results a').length > 0`));
  await type(p, '('); await sleep(500);
  check('docs: a broken pattern says so', /not finished/.test(await status(p)));
  await type(p, '(\\w+\\s?)+$!'); await sleep(2000);
  check('docs: a slow pattern is stopped', /too long|match/.test(await status(p)));
  await type(p, 'zzzz'); await click(p, '[data-regex]'); await sleep(300);
  check('docs: the answer is also in Cantonese', await p.eval(`document.querySelector('[data-search] .status .l-yue').textContent.startsWith('搵唔到')`));
  await click(p, '[data-regex]');
  check('docs: the page still answers', (await p.eval('1 + 1')) === 2);
  const link = await p.eval(`document.querySelector('a[href$="material-radicle-docs.pdf"]').href`);
  check('docs: the PDF is offered and exists', has('material-radicle-docs.pdf') && !!link);
  await p.close();

  p = await open('features.html');
  await click(p, '[data-state="part"].chip');
  await sleep(300);
  check('features: only partial ones are shown', await p.eval(`[...document.querySelectorAll('li[data-state]')].filter((l) => l.getClientRects().length).every((l) => l.dataset.state === 'part') && document.querySelectorAll('li[data-state="part"]:not([hidden])').length > 0`));
  await type(p, 'zzzz'); await sleep(300);
  check('features: nothing matches is said', /Nothing matches/.test(await status(p)));
  await p.close();

  p = await open('guide.html', { reduced: true });
  await click(p, '[data-next]');
  check('guide: a row keeps its name when the step changes', await p.eval(`document.querySelector('[data-row="0"] strong').textContent.startsWith('Main branch')`));
  check('guide: next moves a step', await p.eval(`document.querySelector('[data-count]').textContent.startsWith('Step 2')`));
  await click(p, '[data-away="true"]');
  check('guide: reduced motion draws no dots', await p.eval(`!document.querySelector('.net .dot')`));
  await p.eval(`(() => { document.querySelector('.dots').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); return 1; })()`);
  check('guide: the arrow keys move', await p.eval(`document.querySelector('[data-count]').textContent.startsWith('Step 3')`));
  await p.close();

  p = await open('settings.html');
  await click(p, '[data-pick="theme"][data-value="dark"]');
  await click(p, '[data-pick="size"][data-value="115"]');
  await click(p, '[data-pick="accent"][data-value="#b0460a"]');
  await click(p, '[data-switch="motion"]');
  check('settings: choices apply at once', await p.eval(`document.documentElement.dataset.theme === 'dark' && 'still' in document.documentElement.dataset && document.documentElement.style.getPropertyValue('--scale') === '1.15'`));
  const file = (data) => p.eval(`(async () => { const i = document.querySelector('[data-import]'); const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(data)}], 's.json')); i.files = dt.files; i.dispatchEvent(new Event('change')); await new Promise((r) => setTimeout(r, 200)); return document.querySelector('[data-said]').textContent; })()`);
  check('settings: a good file is imported', /imported/.test(await file(JSON.stringify({ format: 'material-radicle-site', version: 1, settings: { theme: 'light' } }))) && (await p.eval(`document.documentElement.dataset.theme`)) === 'light');
  check('settings: a bad file changes nothing', /nothing changed/.test(await file(JSON.stringify({ format: 'material-radicle-site', version: 1, settings: { accent: 'red' } }))));
  await click(p, '[data-wipe]');
  check('settings: reset returns the defaults', await p.eval(`!('still' in document.documentElement.dataset) && window.site.get().size === 100`));
  await type(p, 'colour'); await sleep(300);
  check('settings: search narrows the rows', await p.eval(`[...document.querySelectorAll('li[data-text]')].filter((l) => l.getClientRects().length).length === 1`));
  check('settings: controls are tall enough', (await p.eval(small)).length === 0);
  check('settings: controls have names', (await p.eval(unnamed)).length === 0);
  await p.close();

  p = await open('canvas.html');
  await click(p, '[data-whole="true"]');
  check('canvas: whole boards can be shown', await p.eval(`document.querySelector('.boards').classList.contains('whole')`));
  check('canvas: every picture loads', await p.eval(`(async () => { const all = [...document.querySelectorAll('.boards img')]; for (const i of all) i.loading = 'eager'; await Promise.all(all.map((i) => i.decode())); return all.length > 90; })()`));
  await p.close();

  p = await open('download.html');
  await click(p, '[data-choose="usb"]');
  check('download: one answer at a time', await p.eval(`[...document.querySelectorAll('[data-answer]')].filter((a) => a.getClientRects().length).map((a) => a.dataset.answer).join() === 'usb'`));
  await p.close();

  p = await open('host.html');
  await click(p, '[data-host="open"][data-value="network"]');
  check('host: opening to the network warns and changes the command', await p.eval(`!document.querySelector('[data-when="network"]').hidden && document.getElementById('host-cmd').dataset.copyText.includes('-p 8080:8080')`));
  await p.close();
} finally { await browser.close(); site.close(); }
console.log(`${passed} checks passed, ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
