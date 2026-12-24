// Checks what the boards do, not how they are laid out: motion, menu, controls, contrast and
// touch targets. Needs DC_RUNTIME, like render-boards.mjs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, serve, sleep } from './browser.mjs';

if (!process.env.DC_RUNTIME) throw new Error('Set DC_RUNTIME to a copy of the canvas runtime, support.js.');
const canvas = new URL('../canvas/', import.meta.url);
const boards = Object.keys(JSON.parse(readFileSync(new URL('canvas.json', canvas), 'utf8')).boards);
const site = await serve(fileURLToPath(canvas), { '/support.js': process.env.DC_RUNTIME });
const browser = await launch();
let faults = 0;
const say = (ok, what, detail = '') => { if (!ok) faults++; console.log(ok ? 'pass' : 'FAIL', what, ok ? '' : detail); };
const open = async (board, width = 1440, media = {}) => {
  const p = await browser.page(); await p.size(width, 900, 1); await p.media(media); await p.go(`${site.url}/${board}`);
  for (let i = 0; i < 80 && !(await p.eval("!!document.querySelector('.mr main')")); i++) await sleep(100);
  await sleep(400); return p;
};
const click = async (p, selector, n = 0) => { await p.eval(`document.querySelectorAll(${JSON.stringify(selector)})[${n}].click()`); await sleep(250); };
const running = (p) => p.eval("document.getAnimations().filter((a) => a.playState === 'running').length");
const type = (p, text) => p.eval(`(() => { const i = document.querySelector('#find'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(text)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`).then(() => sleep(250));

// Text contrast against the nearest solid background, and the size of standalone controls.
const LOOK = `(() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data]; };
  const lum = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
  const bad = new Set();
  for (const el of document.querySelectorAll('.mr *')) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()); const r = el.getBoundingClientRect(); const st = getComputedStyle(el);
    if (own && r.width > 2 && st.visibility !== 'hidden' && !el.closest('.sr, :disabled')) {
      let b = el, bg; while (b && (bg = rgb(getComputedStyle(b).backgroundColor))[3] < 250) b = b.parentElement;
      const f = rgb(st.color), x = lum(f), y = lum(b ? bg : [255, 255, 255]), k = (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
      const need = parseFloat(st.fontSize) >= 24 ? 3 : 4.5; if (k < need) bad.add('contrast ' + k.toFixed(2) + ': ' + el.textContent.trim().slice(0, 40));
    }
    if (el.matches('button, input, a.btn, a.go, .chip') && r.width && r.height < 43.5) bad.add('only ' + Math.round(r.height) + ' high: ' + (el.textContent.trim() || el.id).slice(0, 40));
  }
  return [...bad];
})()`;

try {
  for (const b of boards) {
    const p = await open(b, 1440);
    const light = await p.eval(LOOK);
    await p.eval("document.querySelector('.mr').classList.toggle('dark')"); await sleep(300);
    const dark = await p.eval(LOOK);
    say(!light.length && !dark.length, `${b}: contrast in both themes, control height`, [...light, ...dark.map((d) => 'other theme: ' + d)].join('\n     '));
    const names = await p.eval("[...document.querySelectorAll('.mr button, .mr a, .mr input')].filter((e) => !e.closest('[aria-hidden=true]') && !(e.getAttribute('aria-label') || e.textContent.trim() || (e.id && document.querySelector('label[for=' + e.id + ']')))).length");
    say(names === 0, `${b}: every control has a name`, `${names} without`);
    await p.close();
  }
  let p = await open('Main.dc.html');
  say(await running(p) > 0, 'home: the patch travels'); await click(p, '.note button'); say(await running(p) === 0, 'home: Pause motion stops everything', `${await running(p)} still run`); await click(p, '.note button'); say(await running(p) > 0, 'home: Play motion starts it again'); await p.close();
  for (const b of ['Main.dc.html', 'Guide.dc.html']) { p = await open(b, 1440, { 'prefers-reduced-motion': 'reduce' }); if (b[0] === 'G') await click(p, 'main .btn.fill'); say(await running(p) === 0, `${b}: nothing moves with reduced motion`); await p.close(); }
  p = await open('Main.dc.html', 390); await click(p, '.menu');
  say(await p.eval("(() => { const s = document.querySelector('.sheet'), r = s?.getBoundingClientRect(); return !!r && r.left >= 0 && r.right <= 390 && s.querySelectorAll('a').length === 6 && document.querySelector('.menu').getAttribute('aria-expanded') === 'true' && [...s.querySelectorAll('a')].every((a) => a.getBoundingClientRect().height >= 43.5); })()"), 'phone: the menu opens with every link'); await click(p, '.menu'); say(await p.eval("!document.querySelector('.sheet')"), 'phone: the menu closes'); await p.close();
  p = await open('Features.dc.html'); await type(p, 'rad patch'); const n = await p.eval("document.querySelectorAll('.feats li').length"); say(n > 0 && n < 83, 'features: search narrows the list', String(n));
  await type(p, 'zzzz'); say(await p.eval("document.querySelectorAll('.feats li').length === 0 && !!document.querySelector('.none button')"), 'features: no result offers a way back'); await click(p, '.none button'); say(await p.eval("document.querySelectorAll('.feats li').length === 83"), 'features: the way back shows all 83'); await click(p, '.rowline .chip', 2); say(await p.eval("document.querySelectorAll('.feats li').length === 2"), 'features: In part shows two'); await p.close();
  p = await open('Host.dc.html'); const cmd = () => p.eval("document.querySelector('.paper pre').innerText");
  say((await cmd()).includes('127.0.0.1:8080:8080'), 'host: closed to other computers by default'); await click(p, '.switch button', 1); say(!(await cmd()).includes('127.0.0.1') && await p.eval("!!document.querySelector('.warn')"), 'host: My network opens the port and warns'); await click(p, '.switch button', 3); say(!(await cmd()).includes('8776'), 'host: No removes the peer port'); await p.close();
  p = await open('Download.dc.html'); await click(p, '.opts button', 2); say(await p.eval("document.querySelector('.answer .btn').href.endsWith('.qcow2') && document.querySelector('.check code').textContent.includes('.qcow2')"), 'download: the choice sets the file and its check'); await p.close();
  p = await open('Settings.dc.html'); say(await p.eval("document.querySelector('.wrap > div > .btn.line').disabled"), 'settings: reset is off when nothing changed'); await click(p, '.switch', 0); await p.eval("document.querySelectorAll('.switch')[0].children[1].click()"); await sleep(250); say(await p.eval("document.querySelector('h1').textContent.trim() === '網站設定'"), 'settings: language changes the page'); await click(p, '.onoff', 1); say(await p.eval("document.querySelector('.mr').classList.contains('still')"), 'settings: motion off'); await click(p, '.wrap > div > .btn.line'); say(await p.eval("document.querySelector('h1').textContent.trim() === 'Site settings' && !document.querySelector('.mr').classList.contains('still')"), 'settings: reset restores everything'); await p.close();
} finally { await browser.close(); site.close(); }
console.log(faults ? `${faults} failed` : 'All behaviour checks passed.');
process.exitCode = faults ? 1 : 0;
