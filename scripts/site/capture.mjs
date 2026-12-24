// Opens the built site in headless Edge or Chrome, saves captures and measures layout: sideways
// scrolling, headlines that split badly, missing pictures, script errors, text contrast.
//   node scripts/site/capture.mjs <folder for captures> [page.html ...]
// ALL=1 measures every width from 320 to 1920 instead of the five capture widths.
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, serve, sleep } from '../../design/site/tools/browser.mjs';

const out = resolve(fileURLToPath(new URL('../../out/site/', import.meta.url)));
const shots = resolve(process.argv[2] ?? 'out/captures');
mkdirSync(shots, { recursive: true });
let pages = process.argv.slice(3);
if (!pages.length) {
  const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (['app', 'assets'].includes(n) ? [] : walk(p)) : p.endsWith('.html') ? [relative(out, p).replace(/\\/g, '/')] : []; });
  pages = walk(out);
}
const WIDTHS = process.env.ALL ? [320, 340, 360, 390, 430, 600, 768, 860, 960, 1020, 1100, 1180, 1280, 1440, 1680, 1920] : [320, 390, 768, 1440, 1920];
const LOOKS = [['light', 'en'], ['dark', 'en'], ['light', 'both'], ['dark', 'yue']];

const MEASURE = `(() => {
  const bad = [];
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 0) {
    const worst = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.stage,.show,.git,.shot,.shotbox,.net')).slice(0, 3).map((e) => e.tagName + '.' + e.className);
    bad.push('scrolls sideways by ' + wide + ' ' + worst.join(' '));
  }
  for (const h of document.querySelectorAll('h1, h2')) {
    for (const part of h.querySelectorAll(':scope > .l-en, :scope > .l-yue').length ? h.querySelectorAll(':scope > .l-en, :scope > .l-yue') : [h]) {
      if (!part.getClientRects().length) continue;
      const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT), lines = [];
      let n, last = -1e9;
      const cjk = part.lang === 'yue-Hant-HK';
      while ((n = walker.nextNode())) for (const m of n.data.matchAll(cjk ? /\\S/g : /\\S+/g)) {
        const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        const rects = r.getClientRects(); if (!rects.length) continue;
        if (rects.length > 1) bad.push('a word is split in "' + part.textContent + '"');
        if (rects[0].top > last + 4) { lines.push([]); last = rects[0].top; }
        lines[lines.length - 1].push(m[0]);
      }
      const end = lines[lines.length - 1];
      if (lines.length > 1 && end.length === 1 && (!cjk || end.join('').length < 2)) bad.push('lone "' + end[0] + '" at the end of "' + part.textContent + '"');
    }
  }
  for (const img of document.images) if (img.getClientRects().length && img.complete && !img.naturalWidth) bad.push('missing picture ' + img.src);
  // Contrast of every visible piece of text against the first solid background behind it.
  const rgb = (c) => { const m = c.match(/[\\d.]+/g).map(Number); if (c.startsWith('color(') || c.startsWith('oklab')) { const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; } return [m[0], m[1], m[2], m[3] ?? 1]; };
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const el = node.parentElement;
    if (!node.data.trim() || !el.getClientRects().length || el.closest('.sr, .skip, :disabled, script, style, option, [hidden]')) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || +style.opacity === 0) continue;
    let back = el, bg = null;
    while (back && !bg) { const c = rgb(getComputedStyle(back).backgroundColor); if (c[3] > .9) bg = c; back = back.parentElement; }
    bg ??= rgb(getComputedStyle(document.documentElement).backgroundColor);
    const fg = rgb(style.color);
    const [a, b] = [lum(fg.slice(0, 3)), lum(bg.slice(0, 3))].sort((x, y) => y - x);
    const ratio = (a + .05) / (b + .05);
    const key = el.tagName + el.className + ratio.toFixed(1);
    if (ratio < 4.5 && !seen.has(key)) { seen.add(key); bad.push('contrast ' + ratio.toFixed(2) + ' for "' + node.data.trim().slice(0, 40) + '"'); }
  }
  return bad;
})()`;

const site = await serve(out);
const browser = await launch();
let failures = 0;
try {
  for (const file of pages) {
    for (const [theme, lang] of LOOKS) {
      const p = await browser.page();
      await p.before(`localStorage.setItem('material-radicle-site', ${JSON.stringify(JSON.stringify({ theme, lang }))}); Math.random = () => 0.5;`);
      await p.media({ 'prefers-reduced-motion': 'reduce' });
      for (const width of WIDTHS) {
        await p.size(width, 900, 1, width < 600);
        await p.go(`${site.url}/${file}`);
        await p.eval('document.fonts.ready.then(() => 1)');
        const height = await p.eval('(() => { for (const i of document.images) i.loading = "eager"; return Math.ceil(document.documentElement.scrollHeight); })()');
        await p.eval('Promise.all([...document.images].map((i) => i.decode().catch(() => {}))).then(() => 1)');
        const bad = [...(await p.eval(MEASURE)), ...p.problems.splice(0).filter((x) => !/favicon|intermediateBody|Receiving end does not exist|message channel closed/.test(x))];
        if (bad.length) { failures += bad.length; console.log(`${file} ${width} ${theme} ${lang}: ${[...new Set(bad)].join('; ')}`); }
        if (!process.env.ALL) writeFileSync(join(shots, `${file.replace(/[/.]/g, '-')}-${width}-${theme}-${lang}.jpg`), await p.shot({ format: 'jpeg', quality: 70, clip: { x: 0, y: 0, width, height: Math.min(height, 12000) } }));
      }
      await p.close();
    }
  }
} finally { await browser.close(); site.close(); }
console.log(failures ? `${failures} problem(s).` : `Measured ${pages.length} page(s) at ${WIDTHS.length} widths in ${LOOKS.length} looks: no problems.`);
process.exitCode = failures ? 1 : 0;
