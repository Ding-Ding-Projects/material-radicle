// The design canvas: a rendered picture of every board in design/**/frames, from the hand-written
// list in ../canvas-boards.json. The build stops when a board has no picture or a picture is not listed.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { REPO, esc, icon, t } from '../lib/html.mjs';
import { imageSize } from '../lib/images.mjs';
import { zip } from '../lib/zip.mjs';

export function readBoards(root) {
  const sets = JSON.parse(readFileSync(join(root, 'scripts', 'site', 'canvas-boards.json'), 'utf8'));
  const faults = [];
  for (const set of sets) {
    const dir = join(root, set.dir, 'frames');
    const files = new Map(readdirSync(dir).filter((f) => /\.(png|webp)$/.test(f)).map((f) => [f.slice(0, -extname(f).length), f]));
    const listed = new Set(set.boards.map(([name]) => name));
    const drawn = Object.keys(JSON.parse(readFileSync(join(root, set.dir, 'canvas', 'canvas.json'), 'utf8')).boards).map((f) => f.replace('.dc.html', ''));
    for (const name of drawn) if (!listed.has(name)) faults.push(`${set.dir}: the board "${name}" is not in canvas-boards.json`);
    for (const name of files.keys()) if (!listed.has(name)) faults.push(`${set.dir}: the frame "${name}" is not in canvas-boards.json`);
    set.boards = set.boards.map(([name, title]) => {
      const file = files.get(name);
      if (!file) { faults.push(`${set.dir}: the board "${name}" has no frame`); return null; }
      return { name, title, from: join(dir, file), to: `boards/${set.id}/${file}` };
    }).filter(Boolean);
  }
  const folders = readdirSync(join(root, 'design'), { recursive: true }).map((f) => f.replace(/\\/g, '/')).filter((f) => /(^|\/)frames$/.test(f)).map((f) => `design/${f}`);
  for (const f of folders) if (!sets.some((s) => `${s.dir}/frames` === f)) faults.push(`${f}: this folder of frames is not in canvas-boards.json`);
  if (faults.length) throw new Error(`The canvas page is incomplete:\n${faults.join('\n')}`);
  return sets;
}

const FONT_CSS = [['Google Sans Flex', 'google-sans-flex', '1 1000'], ['Google Sans', 'google-sans-flex', '1 1000'], ['Google Sans Code', 'google-sans-code', '300 800'], ['Material Symbols Rounded', 'icons', '100 700']]
  .map(([family, file, weight]) => `@font-face { font-family: '${family}'; src: url(./fonts/${file}.woff2) format('woff2'); font-weight: ${weight}; font-display: block; }\n`).join('');

/** The host of the site refuses any file above this size, and then puts nothing online at all. */
const LARGEST = 25 * 1024 * 1024;

/** The pictures of a set, in as many archives as it takes to stay under that size. */
function pictureParts(set) {
  const parts = [[]];
  let size = 0;
  for (const b of set.boards) {
    const bytes = statSync(b.from).size + 400;
    if (size + bytes > LARGEST * 0.9) { parts.push([]); size = 0; }
    parts.at(-1).push(b);
    size += bytes;
  }
  return parts.map((boards, n) => ({ boards, name: `${set.id}-pictures${parts.length > 1 ? `-${n + 1}` : ''}`, part: parts.length > 1 ? ` ${n + 1}` : '' }));
}

/** Archives for each set: the designs as they run with their canvas index, and a picture of each. */
export function putZips(sets, assets) {
  for (const set of sets) {
    const live = join(assets, 'live', set.id);
    if (!existsSync(live)) continue;
    const files = readdirSync(live, { recursive: true }).map((f) => f.replace(/\\/g, '/')).filter((f) => statSync(join(live, f)).isFile()).sort().map((f) => ({ name: `designs/${f}`, data: readFileSync(join(live, f)) }));
    const pictures = pictureParts(set).map((p) => [p.name, p.boards.map((b) => ({ name: `pictures/${b.to.split('/').pop()}`, data: readFileSync(join(assets, b.to)) }))]);
    files.push({ name: 'READ-ME.txt', data: Buffer.from(`${set.en}: ${set.boards.length} designs of Material Radicle.\n\nOpen any .dc.html file in the designs folder in a browser. It works with no network.\ncanvas.json lists the pages, sizes and notes. Pictures of the designs are a separate archive on the same page.\nLicence: see ${REPO}\n`) });
    for (const [name, list] of [[set.id, files], ...pictures]) {
      const data = zip(list);
      if (data.length > LARGEST) throw new Error(`live/${name}.zip is ${(data.length / 1048576).toFixed(1)} MiB, and the website host takes 25 at most`);
      writeFileSync(join(assets, 'live', `${name}.zip`), data);
    }
  }
}
export function copyBoards(sets, assets, root) {
  for (const set of sets) {
    mkdirSync(join(assets, 'boards', set.id), { recursive: true });
    for (const b of set.boards) if (existsSync(b.from)) cpSync(b.from, join(assets, b.to));
    // The real boards, so the page can run them: each board, the canvas index and the small
    // runtime the boards load as ./support.js. Nothing is fetched from anywhere else.
    if (!root) continue;
    const live = join(assets, 'live', set.id);
    mkdirSync(live, { recursive: true });
    const canvas = join(root, set.dir, 'canvas');
    cpSync(canvas, live, { recursive: true });
    const runtime = [join(root, set.dir, 'tools', 'preview-runtime.js'), join(root, 'design', 'tools', 'preview-runtime.js')].find((f) => existsSync(f));
    cpSync(runtime, join(live, 'support.js'));
    // The boards name their fonts at Google. Here the same fonts come from this site, so opening a
    // design tells nobody, and a downloaded one works with no network.
    const fonts = join(live, 'fonts');
    mkdirSync(fonts, { recursive: true });
    cpSync(join(root, 'node_modules', '@fontsource-variable', 'google-sans-flex', 'files', 'google-sans-flex-latin-rond-normal.woff2'), join(fonts, 'google-sans-flex.woff2'));
    cpSync(join(root, 'node_modules', '@fontsource-variable', 'google-sans-code', 'files', 'google-sans-code-latin-wght-normal.woff2'), join(fonts, 'google-sans-code.woff2'));
    cpSync(join(root, 'site', 'fonts', 'board-icons.woff2'), join(fonts, 'icons.woff2'));
    writeFileSync(join(live, 'fonts.css'), FONT_CSS);
    const icons = new Set(readFileSync(join(root, 'site', 'fonts', 'board-icons.txt'), 'utf8').trim().split('\n')), lacking = new Set();
    for (const f of readdirSync(live).filter((n) => n.endsWith('.html'))) {
      const text = readFileSync(join(live, f), 'utf8');
      for (const m of text.matchAll(/class="ms"[^>]*>\s*([a-z0-9_]+)\s*</g)) if (!icons.has(m[1])) lacking.add(m[1]);
      writeFileSync(join(live, f), text.replace(/https:\/\/fonts\.googleapis\.com\/[^"]+/g, './fonts.css'));
    }
    if (lacking.size) throw new Error(`The boards' icon font lacks: ${[...lacking].join(', ')}. Run python3 scripts/site/cut-icons.py.`);
  }
}

/** The pages, boards and notes of one set, from its canvas.json, in the canvas's own order. */
export function liveSet(root, set) {
  const c = JSON.parse(readFileSync(join(root, set.dir, 'canvas', 'canvas.json'), 'utf8'));
  const pages = c.pages?.length ? c.pages : [{ id: '', name: set.en }];
  const notes = Object.values(c.notes ?? {}).filter((n) => !n.kind && n.text);
  const near = (n, b) => Math.abs(n.x - (b.x + b.w)) + Math.abs(n.y - b.y) * 2;
  const used = new Set();
  return pages.map((p) => {
    let key = p.id || 'all'; while (used.has(key)) key += '-2'; used.add(key);
    const boards = (c.order ?? Object.keys(c.boards)).filter((f) => (c.boards[f].page ?? pages[0].id) === p.id).map((f) => ({ file: f, ...c.boards[f] }));
    const mine = notes.filter((n) => (n.page ?? pages[0].id) === p.id);
    for (const b of boards) b.notes = [];
    for (const n of mine) { const b = boards.reduce((a, x) => (!a || near(n, x) < near(n, a) ? x : a), null); if (b) b.notes.push(n.text); }
    return { id: p.id, key, name: p.name, boards };
  }).filter((p) => p.boards.length);
}

const picture = (set, b) => set.boards.find((x) => `${x.name}.dc.html` === b.file)?.to;
function liveWall(base, set, pages) {
  return `<div class="livepages" role="group" aria-label="Pages of ${esc(set.en)}">${pages.map((p, i) => `<button type="button" class="btn line slim" data-page="${set.id}-${esc(p.key)}" aria-pressed="${i === 0}">${esc(p.name)} <span class="count">${p.boards.length}</span></button>`).join('')}</div>
${pages.map((p, i) => `<div class="livepage" id="page-${set.id}-${esc(p.key)}" data-page-body="${set.id}-${esc(p.key)}"${i ? ' hidden' : ''}>${p.boards.map((b) => `<figure class="liveboard">
<figcaption><span class="t">${esc(b.title ?? b.file.replace('.dc.html', ''))}</span><span class="size">${b.w} × ${b.h}</span><a class="btn line slim" href="${base}live/${set.id}/${b.file}" target="_blank" rel="noopener">${t('Open alone', '單獨開')}</a><button class="btn line slim" type="button" data-save-board="${base}live/${set.id}/${b.file}" aria-label="Download ${esc(b.title ?? b.file)}">${t('Download', '下載')}</button>${picture(set, b) ? `<a class="btn line slim" href="${base}${picture(set, b)}" download aria-label="Download a picture of ${esc(b.title ?? b.file)}">${t('Picture', '圖片')}</a>` : ''}</figcaption>
<div class="frame" style="--w:${b.w};--h:${b.h}"><iframe title="${esc(b.title ?? b.file)}" data-src="${base}live/${set.id}/${b.file}" width="${b.w}" height="${b.h}" loading="lazy" tabindex="-1"></iframe><button type="button" class="use" aria-label="Use this board: ${esc(b.title ?? b.file)}">${t('Click to use the board', '撳一下就可以用')}</button></div>
${b.notes.map((n) => `<div class="sticky">${esc(n).replace(/\n/g, '<br>')}</div>`).join('')}</figure>`).join('')}</div>`).join('\n')}`;
}

export function canvasPage(sets, root) {
  const total = sets.reduce((n, s) => n + s.boards.length, 0);
  const live = root ? sets.map((s) => ({ set: s, pages: liveSet(root, s) })) : [];
  return ({ base }) => ({
    scripts: ['canvas.js'],
    body: `<div class="wrap"><div class="head-page"><h1 class="page">${t('Every screen, as it was designed', '每一版，設計時係咁')}</h1>
<p class="lead">${t(`${total} design boards, live: the real designs run right here on this site, nothing is sent anywhere else. There are pictures too, for the website, the app, the deploy app and the GitHub-style mode. A board is a design, not the shipped program: the app may differ.`, `${total} 張設計板圖，包括網站、程式、部署程式同 GitHub 風格模式。設計板係設計，唔係出咗街嘅程式，實物可能唔同。`)}</p>
<div class="switch" role="group" aria-label="Live designs or pictures"><button type="button" data-view="live" aria-pressed="true">${t('Live designs', '真設計')}</button><button type="button" data-view="pictures" aria-pressed="false">${t('Pictures', '圖片')}</button></div>
<div class="switch pics-only" role="group" aria-label="How much of each board to show" hidden><button type="button" data-whole="false" aria-pressed="true">${t('Top of each board', '每張嘅頂部')}</button><button type="button" data-whole="true" aria-pressed="false">${t('Whole board', '成張')}</button></div>
<p class="jump">${sets.map((s) => `<a class="btn line slim" href="#${s.id}">${t(s.en, s.yue)}</a>`).join('')}</p>
<div class="take"><h2>${t('Take the designs with you', '拎走啲設計')}</h2><p>${t('The designs run in any browser with no network, and come with their notes. The pictures are a separate archive. One design alone: press Download beside it.', '啲設計唔使網絡，任何瀏覽器都行到，連埋筆記。圖片係另一個壓縮檔。淨係要一張：撳佢隔籬嘅「下載」。')}</p><p class="jump">${sets.map((s) => `<a class="btn line slim" href="${base}live/${s.id}.zip" download="material-radicle-designs-${s.id}.zip">${t(`${s.en}: all ${s.boards.length}`, `${s.yue}：全部 ${s.boards.length} 張`)}</a>${pictureParts(s).map((p) => `<a class="btn line slim" href="${base}live/${p.name}.zip" download="material-radicle-${p.name}.zip">${t(`${s.en}: pictures${p.part}`, `${s.yue}：圖片${p.part}`)}</a>`).join('')}`).join('')}</p><p class="small muted" role="status" data-saved></p></div></div>
<div class="view-live">${live.map(({ set, pages }) => `<section class="cat"><h2 id="live-${set.id}">${t(set.en, set.yue)}</h2>${liveWall(base, set, pages)}</section>`).join('\n')}</div>
<div class="view-pictures" hidden>${sets.map((s) => `<section class="cat"><h2 id="${s.id}">${t(s.en, s.yue)}</h2><div class="boards">${s.boards.map((b) => { const { width, height } = imageSize(b.from); return `<figure><a class="sheetimg" href="${base}${b.to}" tabindex="-1" aria-hidden="true"><img src="${base}${b.to}" alt="" width="${width}" height="${height}" loading="lazy"></a><figcaption><a href="${base}${b.to}">${esc(b.title)}</a></figcaption></figure>`; }).join('')}</div></section>`).join('\n')}</div>
<section class="cat" style="padding-bottom: var(--section)"><h2>${t('The source of the boards', '設計板嘅原始檔')}</h2><p><a class="go" href="${REPO}/tree/main/design">${t('Open the design folder', '開設計資料夾')} ${icon.arrow}</a></p></section></div>`,
  });
}
