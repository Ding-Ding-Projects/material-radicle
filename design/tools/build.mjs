// Writes every board and the canvas index. Heights come from heights.json, which render.mjs measures.
import { readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { file } from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'canvas');
const heightsFile = join(here, 'heights.json');
const heights = existsSync(heightsFile) ? JSON.parse(readFileSync(heightsFile, 'utf8')) : {};
const pages = [['home', 'Home'], ['access', 'Setup and sign in'], ['hosting', 'Hosting and install'], ['navigation', 'Navigation and search'], ['notifications', 'Notifications'], ['repositories', 'Repositories'], ['issues', 'Issues'], ['patches', 'Patches'], ['git', 'Git'], ['network', 'Radicle network'], ['identity', 'Identity and people'], ['copies', 'Who holds a copy'], ['records', 'History and records'], ['work', 'Work in progress'], ['updates', 'Updates'], ['help', 'Help and guidance'], ['settings', 'Settings'], ['access-tools', 'Accessibility and motion'], ['look', 'Shared look'], ['phone', 'Phone, 360px'], ['website', 'Website'], ['motion', 'Motion']];

const boards = [];
for (const f of readdirSync(join(here, 'boards')).filter((x) => x.endsWith('.mjs')).sort()) {
  const m = await import(pathToFileURL(join(here, 'boards', f)).href);
  boards.push(...m.default);
  // A board file may bring its own canvas pages. They sit before the phone and website pages.
  if (m.pages) pages.splice(pages.findIndex((p) => p[0] === 'phone'), 0, ...m.pages);
}
boards.sort((a, b) => pages.findIndex((p) => p[0] === a.page) - pages.findIndex((p) => p[0] === b.page));
const main = boards.findIndex((b) => b.name === 'Main');
if (main > 0) boards.unshift(...boards.splice(main, 1));

for (const f of readdirSync(out)) if (f.endsWith('.dc.html') && !boards.some((b) => `${b.name}.dc.html` === f)) rmSync(join(out, f));
const index = { v: 3, createdOnFiles: { v: 1, at: '2026-12-23T07:09:00Z' }, title: 'Material Radicle', launch: { view: 'canvas', page: 'home' }, pages: [], boards: {}, order: [], notes: {}, designSystems: [] };
const NOTE_W = 340;
const at = {};
for (const b of boards) {
  if (!pages.some((p) => p[0] === b.page)) throw new Error(`${b.name}: unknown page ${b.page}`);
  if (!b.note?.shows || !b.note?.try || !b.note?.unbuilt) throw new Error(`${b.name}: the note needs shows, try and unbuilt`);
  const w = b.w ?? 1440;
  const h = b.h ?? heights[b.name] ?? 900;
  const path = `${b.name}.dc.html`;
  writeFileSync(join(out, path), file(b, h));
  const perRow = b.phone ? 3 : 2;
  const s = (at[b.page] ??= { x: 0, y: 0, n: 0, tall: 0 });
  if (s.n && s.n % perRow === 0) { s.x = 0; s.y += s.tall + 160; s.tall = 0; }
  index.boards[path] = { x: s.x, y: s.y, w, h, title: b.title, page: b.page, ...(b.phone ? {} : { expand: 'fill' }), is_interactive: true };
  index.order.push(path);
  index.notes[`note-${b.name.toLowerCase()}`] = { x: s.x + w + 40, y: s.y, w: NOTE_W, page: b.page, fill: 'blue', text: `${b.title}\n\nShows: ${b.note.shows}\n\nTry: ${b.note.try}\n\nStill unbuilt: ${b.note.unbuilt}` };
  s.x += w + 40 + NOTE_W + 120; s.n++; s.tall = Math.max(s.tall, h);
}
index.pages = pages.filter((p) => at[p[0]]).map(([id, name]) => ({ id, name }));
writeFileSync(join(out, 'canvas.json'), JSON.stringify(index, null, 1) + '\n');
console.log(`${boards.length} boards on ${index.pages.length} pages.`);
