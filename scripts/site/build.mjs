// Builds the website into out/site: plain static files, every asset local.
//   npm run build -w ui && node scripts/site/build.mjs
// The web app is copied under app/ when ui/dist exists.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGE_PATHS, linker, shell } from './lib/html.mjs';
import { imageSize } from './lib/images.mjs';
import { readFeatures } from './lib/features.mjs';
import { home } from './pages/home.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const at = (...p) => join(root, ...p);
export const OUT = at('out', 'site');
const put = (file, text) => { mkdirSync(dirname(join(OUT, file)), { recursive: true }); writeFileSync(join(OUT, file), text); };

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'assets', 'fonts'), { recursive: true });

// Fonts, with their licences and unicode ranges. Chinese uses the fonts already on the reader's
// device, limited to the Chinese ranges, so no large font file is shipped.
let fonts = '';
for (const [pkg, family, axis, extra] of [['roboto-flex', 'Roboto Flex', 'standard', 'font-stretch: 25% 151%; font-weight: 100 1000;'], ['roboto-mono', 'Roboto Mono', 'wght', 'font-weight: 100 700;']]) {
  const dir = at('node_modules', '@fontsource-variable', pkg);
  const ranges = JSON.parse(readFileSync(join(dir, 'unicode.json'), 'utf8'));
  for (const subset of ['latin', 'latin-ext']) {
    cpSync(join(dir, 'files', `${pkg}-${subset}-${axis}-normal.woff2`), join(OUT, 'assets', 'fonts', `${pkg}-${subset}.woff2`));
    fonts += `@font-face { font-family: '${family}'; src: url(fonts/${pkg}-${subset}.woff2) format('woff2'); ${extra} font-style: normal; font-display: swap; unicode-range: ${ranges[subset]}; }\n`;
  }
  cpSync(join(dir, 'LICENSE'), join(OUT, 'assets', 'fonts', `${pkg}-LICENSE.txt`));
}
fonts += `@font-face { font-family: 'TC Fallback'; src: local('Noto Sans HK'), local('Noto Sans CJK HK'), local('PingFang HK'), local('Microsoft JhengHei'), local('Noto Sans CJK TC'); unicode-range: U+2E80-2FFF, U+3000-303F, U+31C0-31EF, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FE30-FE4F, U+FF00-FFEF, U+20000-2FA1F; }\n`;

// The stylesheet of the design, with its state classes turned into attributes on <html>.
const design = readFileSync(at('design', 'site', 'canvas', 'site.css'), 'utf8')
  .replace(/\.mr\.dark/g, ':root[data-theme="dark"] .mr')
  .replace(/\.mr\.plain/g, ':root[data-plain] .mr')
  .replace(/\.mr\.still/g, ':root[data-still] .mr');
put('assets/site.css', fonts + design + readFileSync(at('site', 'extra.css'), 'utf8'));
for (const f of ['site.js', 'icon.svg']) cpSync(at('site', f), join(OUT, 'assets', f));
// The pictures of the real app, taken by scripts/site/capture-app.mjs.
cpSync(at('site', 'shots'), join(OUT, 'assets', 'shots'), { recursive: true });
const size = (name) => imageSize(at('site', 'shots', `${name}.webp`));
put('.nojekyll', '');

const data = readFeatures(at('docs', 'FEATURES.md'));
const built = new Set(['home']);
const pages = [];
const add = (key, meta, render, file = PAGE_PATHS[key]) => pages.push({ key, meta, render, file });

add('home', { title: 'Material Radicle: every peer keeps the whole repository', description: 'An app for Radicle, the peer-to-peer network for Git. Web app, Docker host, appliance and Windows app.', current: '' }, home);

for (const page of pages) {
  const depth = page.file.split('/').length - 1;
  const link = linker(built, depth);
  const base = '../'.repeat(depth) + 'assets/';
  const made = await page.render({ link, data, base, depth, size });
  const { body, scripts } = typeof made === 'string' ? { body: made } : made;
  put(page.file, shell({ ...page.meta, depth, link, body, scripts }));
}

// The web app. The hosted copy has no node behind it, so it starts in demo mode.
if (existsSync(at('ui', 'dist', 'index.html'))) {
  cpSync(at('ui', 'dist'), join(OUT, 'app'), { recursive: true });
  const demo = `<script>try{var k="material-radicle.settings.v1",s=JSON.parse(localStorage.getItem(k)||"{}");if(!s.apiBase&&s.demo===undefined){s.demo=true;localStorage.setItem(k,JSON.stringify(s));}}catch(e){}</script>`;
  const index = join(OUT, 'app', 'index.html');
  const html = readFileSync(index, 'utf8');
  if (!html.includes('<head>')) throw new Error('The app page has no <head> to add the demo setting to.');
  writeFileSync(index, html.replace('<head>', () => `<head>${demo}`));
} else if (process.env.CI) throw new Error('ui/dist is missing: run "npm run build -w ui" first.');
else console.warn('ui/dist is missing, so /app/ was left out.');

console.log(`Built ${pages.length} pages into ${OUT} (${readdirSync(OUT).length} entries at the top).`);
