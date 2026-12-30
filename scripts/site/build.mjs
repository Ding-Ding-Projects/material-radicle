// Builds the website into out/site: plain static files, every asset local.
//   npm run build -w ui && node scripts/site/build.mjs
// The web app is copied under app/ when ui/dist exists.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGE_PATHS, linker, shell } from './lib/html.mjs';
import { imageSize } from './lib/images.mjs';
import { readFeatures } from './lib/features.mjs';
import { readArticles, readWiki } from './lib/content.mjs';
import { readReleases } from './lib/releases.mjs';
import { searchIndex } from './lib/search-index.mjs';
import { pdfPage, printPdf } from './lib/pdf.mjs';
import { buildSync } from 'esbuild';
import { build as bundle } from 'vite';
import { home } from './pages/home.mjs';
import { guide } from './pages/guide.mjs';
import { docsHome, article, wikiPage } from './pages/docs.mjs';
import { featuresPage } from './pages/features.mjs';
import { download } from './pages/download.mjs';
import { host } from './pages/host.mjs';
import { canvasPage, copyBoards, putZips, readBoards } from './pages/canvas.mjs';
import { settingsPage } from './pages/settings.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const at = (...p) => join(root, ...p);
export const OUT = at('out', 'site');
const put = (file, text) => { mkdirSync(dirname(join(OUT, file)), { recursive: true }); writeFileSync(join(OUT, file), text); };

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'assets', 'fonts'), { recursive: true });

// Fonts, with their licences and unicode ranges. Chinese uses the fonts already on the reader's
// device, limited to the Chinese ranges, so no large font file is shipped.
let fonts = '';
for (const [pkg, family, axis, extra] of [['google-sans-flex', 'Google Sans Flex', 'rond', 'font-weight: 1 1000;'], ['google-sans-code', 'Google Sans Code', 'wght', 'font-weight: 300 800;']]) {
  const dir = at('node_modules', '@fontsource-variable', pkg);
  const css = readFileSync(join(dir, axis === 'wght' ? 'index.css' : `${axis}.css`), 'utf8');
  const rangeOf = (subset) => css.split('@font-face').find((b) => b.includes(`-${subset}-${axis}-normal.woff2`)).match(/unicode-range: ([^;]+)/)[1];
  for (const subset of ['latin', 'latin-ext']) {
    cpSync(join(dir, 'files', `${pkg}-${subset}-${axis}-normal.woff2`), join(OUT, 'assets', 'fonts', `${pkg}-${subset}.woff2`));
    fonts += `@font-face { font-family: '${family}'; src: url(fonts/${pkg}-${subset}.woff2) format('woff2'); ${extra} font-style: normal; font-display: swap; unicode-range: ${rangeOf(subset)}; }\n`;
    // The shared features know the same file by the name the app uses.
    fonts += `@font-face { font-family: '${family} Variable'; src: url(fonts/${pkg}-${subset}.woff2) format('woff2'); ${extra} font-style: normal; font-display: swap; unicode-range: ${rangeOf(subset)}; }\n`;
  }
  cpSync(join(dir, 'LICENSE'), join(OUT, 'assets', 'fonts', `${pkg}-LICENSE.txt`));
}
fonts += `@font-face { font-family: 'TC Fallback'; src: local('Noto Sans HK'), local('Noto Sans CJK HK'), local('PingFang HK'), local('Microsoft JhengHei'), local('Noto Sans CJK TC'); unicode-range: U+2E80-2FFF, U+3000-303F, U+31C0-31EF, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FE30-FE4F, U+FF00-FFEF, U+20000-2FA1F; }\n`;

// The stylesheet of the design, with its state classes turned into attributes on <html>.
const design = (readFileSync(at('design', 'site', 'canvas', 'site.css'), 'utf8') + readFileSync(at('design', 'site', 'canvas', 'material.css'), 'utf8'))
  .replace(/\.mr\.dark:not\(\.plain\)/g, ':root[data-theme="dark"]:not([data-plain]) .mr')
  .replace(/\.mr:not\(\.plain\)/g, ':root:not([data-plain]) .mr')
  .replace(/\.mr\.dark/g, ':root[data-theme="dark"] .mr')
  .replace(/\.mr\.plain/g, ':root[data-plain] .mr')
  .replace(/\.mr\.still/g, ':root[data-still] .mr')
  // Class names the shared features use too: the site's rules for them stop at those parts.
  .replace(/\.(group|field|marks|sheet|steps|row|qa|why|count|fill|line|big|dot|bad|on)(?![\w-])/g, '$&:not(:where(.companion, .modal-host, .context-menu, .float-panel, .tour-card, .explainer, .toast-host) *)');
put('assets/site.css', fonts + design + readFileSync(at('site', 'extra.css'), 'utf8'));
for (const f of ['site.js', 'menu.js', 'search.js', 'search-worker.js', 'guide.js', 'host.js', 'choose.js', 'settings.js', 'canvas.js', 'icon.svg']) cpSync(at('site', f), join(OUT, 'assets', f));
cpSync(at('site', 'social-preview.png'), join(OUT, 'social-preview.png'));
// The dropdown shared with the app, as a plain script.
buildSync({ entryPoints: [at('ui', 'src', 'select-box.ts')], bundle: true, format: 'iife', target: 'es2020', outfile: join(OUT, 'assets', 'select-box.js'), logLevel: 'warning' });
// The personal features shared with the app: one entry, its parts loaded only when used.
await bundle({ configFile: false, root: at('site'), base: './', logLevel: 'warn', publicDir: false, build: { target: 'es2022', outDir: join(OUT, 'assets', 'personal'), emptyOutDir: true, chunkSizeWarningLimit: 2000, modulePreload: false, rollupOptions: { input: at('site', 'personal.mjs'), preserveEntrySignatures: 'strict', output: { entryFileNames: 'personal.js', chunkFileNames: '[name]-[hash].js', assetFileNames: (a) => ((a.names?.[0] ?? a.name ?? '').endsWith('.css') ? 'personal.css' : '[name]-[hash][extname]') } } } });
const cut = new Set(readFileSync(at('site', 'fonts', 'icons.txt'), 'utf8').trim().split('\n'));
const symbols = new Set([...readFileSync(at('node_modules', 'material-symbols', 'index.d.ts'), 'utf8').matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]).concat(readFileSync(at('site', 'fonts', 'older-names.txt'), 'utf8').trim().split('\n')));
const missing = [...new Set([...readFileSync(join(OUT, 'assets', 'personal', 'personal.js'), 'utf8').matchAll(/(?<=["'`>])[a-z0-9_]+(?=["'`<])/g)].map((m) => m[0]))].filter((n) => symbols.has(n) && !cut.has(n));
if (missing.length) throw new Error(`The website's icon font lacks: ${missing.join(', ')}. Run python3 scripts/site/cut-icons.py.`);
cpSync(at('site', 'fonts', 'icons-LICENSE.txt'), join(OUT, 'assets', 'fonts', 'material-symbols-LICENSE.txt'));
// The pictures of the real app, taken by scripts/site/capture-app.mjs.
cpSync(at('site', 'shots'), join(OUT, 'assets', 'shots'), { recursive: true });
const size = (name) => imageSize(at('site', 'shots', `${name}.webp`));
put('.nojekyll', '');

const data = readFeatures(at('docs', 'FEATURES.md'));
const articles = readArticles(root);
const wiki = readWiki(root);
const releases = await readReleases();
const boards = readBoards(root);
copyBoards(boards, join(OUT, 'assets'), root);
putZips(boards, join(OUT, 'assets'));
put('assets/search-index.json', JSON.stringify(searchIndex(articles, wiki, data)));
const built = new Set(Object.keys(PAGE_PATHS));
const pages = [];
const add = (key, meta, render, file = PAGE_PATHS[key]) => pages.push({ key, meta, render, file });

add('home', { title: 'Material Radicle: every peer keeps the whole repository', description: 'An app for Radicle, the peer-to-peer network for Git. Web app, Docker host, appliance and Windows app.', current: '' }, home(releases));
const named = (name) => `${name} - Material Radicle`;
add('guide', { title: named('How a patch travels'), description: 'Step through one change between three peers: an illustration.', current: 'guide' }, guide);
add('docs', { title: named('Documentation'), description: 'Guides grouped by task, and the wiki.', current: 'docs' }, docsHome(articles, wiki));
add('features', { title: named('Features'), description: `All ${data.features.length} features and whether each works.`, current: 'features' }, featuresPage);
add('host', { title: named('Host it yourself'), description: 'Run a Radicle node and the app with Docker.', current: 'host' }, host);
add('download', { title: named('Download'), description: 'The Windows apps, the appliance images and how to check them.', current: 'download' }, download(releases));
add('canvas', { title: named('Design canvas'), description: 'Every design board, live: the real designs, run on this site.', current: '' }, canvasPage(boards, root));
add('settings', { title: named('Site settings'), description: 'Language, text size, theme, colour and motion for this website.', current: '' }, settingsPage());
articles.forEach((a, i) => add(`a-${a.slug}`, { title: named(a.title), description: a.summary, current: 'docs' }, article(a, articles[i - 1], articles[i + 1]), `docs/${a.slug}.html`));
wiki.forEach((w, i) => add(`w-${w.slug}`, { title: named(`Wiki: ${w.title}`), description: `Wiki page: ${w.title}.`, current: 'docs' }, wikiPage(w, wiki[i - 1], wiki[i + 1]), `docs/wiki/${w.slug}.html`));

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

// The phone PDF needs Edge or Chrome. A build in CI stops without it.
try { await printPdf(pdfPage(articles, wiki), join(OUT, 'material-radicle-docs.pdf')); }
catch (e) { if (process.env.CI || !/No Edge or Chrome/.test(e.message)) throw e; console.warn('No browser was found, so the PDF was left out.'); }

console.log(`Built ${pages.length} pages into ${OUT} (${readdirSync(OUT).length} entries at the top).`);
