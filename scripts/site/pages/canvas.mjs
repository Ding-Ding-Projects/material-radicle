// The design canvas: a rendered picture of every board in design/**/frames, from the hand-written
// list in ../canvas-boards.json. The build stops when a board has no picture or a picture is not listed.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { REPO, esc, icon, t } from '../lib/html.mjs';
import { imageSize } from '../lib/images.mjs';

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

export function copyBoards(sets, assets) {
  for (const set of sets) {
    mkdirSync(join(assets, 'boards', set.id), { recursive: true });
    for (const b of set.boards) if (existsSync(b.from)) cpSync(b.from, join(assets, b.to));
  }
}

export function canvasPage(sets) {
  const total = sets.reduce((n, s) => n + s.boards.length, 0);
  return ({ base }) => ({
    scripts: ['canvas.js'],
    body: `<div class="wrap"><div class="head-page"><h1 class="page">${t('Every screen, as it was designed', '每一版，設計時係咁')}</h1>
<p class="lead">${t(`${total} pictures of the design boards, for the website, the app, the deploy app and the GitHub-style mode. A board is a design, not the shipped program: the app may differ.`, `${total} 張設計板圖，包括網站、程式、部署程式同 GitHub 風格模式。設計板係設計，唔係出咗街嘅程式，實物可能唔同。`)}</p>
<div class="switch" role="group" aria-label="How much of each board to show"><button type="button" data-whole="false" aria-pressed="true">${t('Top of each board', '每張嘅頂部')}</button><button type="button" data-whole="true" aria-pressed="false">${t('Whole board', '成張')}</button></div>
<p class="jump">${sets.map((s) => `<a class="btn line slim" href="#${s.id}">${t(s.en, s.yue)}</a>`).join('')}</p></div>
${sets.map((s) => `<section class="cat"><h2 id="${s.id}">${t(s.en, s.yue)}</h2><div class="boards">${s.boards.map((b) => { const { width, height } = imageSize(b.from); return `<figure><a class="sheetimg" href="${base}${b.to}" tabindex="-1" aria-hidden="true"><img src="${base}${b.to}" alt="" width="${width}" height="${height}" loading="lazy"></a><figcaption><a href="${base}${b.to}">${esc(b.title)}</a></figcaption></figure>`; }).join('')}</div></section>`).join('\n')}
<section class="cat" style="padding-bottom: var(--section)"><h2>${t('The source of the boards', '設計板嘅原始檔')}</h2><p><a class="go" href="${REPO}/tree/main/design">${t('Open the design folder', '開設計資料夾')} ${icon.arrow}</a></p></section></div>`,
  });
}
