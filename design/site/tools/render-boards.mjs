// Renders boards to design/site/frames/ and checks their layout. Needs the design canvas
// runtime: set DC_RUNTIME to a copy of support.js (it is supplied by the canvas, not stored here).
//   node design/site/tools/render-boards.mjs [--measure] [--check] [--out folder] [Board ...]
//   --measure  write each page's real height to tools/sizes.json (run build-boards.mjs again after)
//   --check    also lay every board out at 320 to 1920 and report overflow and lone headline words
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, serve, sleep } from './browser.mjs';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const outAt = args.indexOf('--out');
const out = outAt >= 0 ? pathToFileURL(args[outAt + 1] + '/') : new URL('../frames/', import.meta.url);
const only = args.filter((a, i) => !a.startsWith('--') && i !== outAt + (outAt >= 0 ? 1 : 0) || false).filter((a) => outAt < 0 || a !== args[outAt + 1]);
if (!process.env.DC_RUNTIME) throw new Error('Set DC_RUNTIME to a copy of the canvas runtime, support.js.');
mkdirSync(out, { recursive: true });
const canvas = new URL('../canvas/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('canvas.json', canvas), 'utf8'));
const site = await serve(fileURLToPath(canvas), { '/support.js': process.env.DC_RUNTIME });
const browser = await launch();
const sizesFile = new URL('sizes.json', import.meta.url);
const sizes = existsSync(sizesFile) ? JSON.parse(readFileSync(sizesFile, 'utf8')) : {};
let faults = 0;
// Headless Edge sometimes reports these about scripts of its own, on any page. They are not ours.
const FOREIGN = /intermediateBody|message channel closed before a response/;

const AUDIT = `(() => {
  const root = document.querySelector('.mr'), W = root.clientWidth, bad = [];
  const clips = (el) => { for (let p = el.parentElement; p && p !== root.parentElement; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true; return false; };
  for (const el of root.querySelectorAll('*')) { const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1) && !clips(el) && !el.closest('.sr')) bad.push('past the edge: ' + el.tagName + '.' + el.className + ' ' + Math.round(r.left) + '..' + Math.round(r.right)); }
  for (const h of root.querySelectorAll('h1, h2')) {
    const range = document.createRange(), lines = {}; const walk = document.createTreeWalker(h, 4);
    for (let n; (n = walk.nextNode());) for (const m of n.data.matchAll(/\\S+/g)) { range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length); const r = range.getBoundingClientRect(); (lines[Math.round(r.top)] ??= []).push([m[0], r.right]); if (range.getClientRects().length > 1) bad.push('word split: ' + m[0]); }
    const L = Object.values(lines); const last = L.at(-1); if (L.length > 1 && last.length === 1 && last[0][0].length < 6) bad.push('lone word "' + last[0][0] + '" in "' + h.textContent.slice(0, 40) + '"');
    if (h.scrollWidth > h.clientWidth + 1) bad.push('heading too wide: ' + h.textContent.slice(0, 40));
  }
  for (const i of root.querySelectorAll('img')) if (!i.naturalWidth) bad.push('missing image ' + i.src);
  if (/\\{\\{/.test(root.textContent)) bad.push('unfilled hole');
  return bad.slice(0, 8);
})()`;

async function open(file, w, h) {
  const p = await browser.page();
  await p.size(w, h, 1);
  await p.go(`${site.url}/${file}`);
  for (let i = 0; i < 80 && !(await p.eval("!!document.querySelector('.mr main')")); i++) await sleep(100);
  await p.eval('Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => 0))]).then(() => 1)');
  await sleep(500);
  return p;
}
try {
  for (const file of index.order) {
    const name = file.replace('.dc.html', '');
    if (only.length && !only.includes(name)) continue;
    const { w, h } = index.boards[file];
    const p = await open(file, w, 900);
    const real = Math.ceil(await p.eval("document.querySelector('.mr').getBoundingClientRect().height"));
    if (flag('--measure')) sizes[file] = real;
    const found = await p.eval(AUDIT);
    await p.size(w, real, 1); await sleep(300);
    writeFileSync(new URL(`${name}.webp`, out), await p.shot({ format: 'webp', quality: 84 }));
    if (outAt < 0) { mkdirSync(new URL('boards/', canvas), { recursive: true }); writeFileSync(new URL(`boards/${name}.webp`, canvas), await p.shot({ format: 'webp', quality: 80, clip: { x: 0, y: 0, width: w, height: real, scale: w < 600 ? 1 : 0.6 } })); } // for the canvas page
    if (!flag('--measure') && Math.abs(real - h) > 4) found.push(`frame is ${h} high, the page is ${real}`);
    if (flag('--check') && !index.boards[file].checked) for (const width of [320, 360, 390, 480, 600, 768, 859, 860, 959, 1019, 1020, 1280, 1440, 1680, 1920]) { await p.size(width, 900, 1); await sleep(120); for (const f of await p.eval(AUDIT)) found.push(`${width}: ${f}`); }
    const ours = p.problems.filter((m) => !FOREIGN.test(m));
    console.log(name, `${w}x${real}`, [...ours, ...found].join('\n   ') || 'ok');
    faults += ours.length + found.length;
    await p.close();
  }
  if (flag('--measure')) writeFileSync(sizesFile, JSON.stringify(sizes, null, 2) + '\n');
} finally { await browser.close(); site.close(); }
process.exitCode = faults ? 1 : 0;
