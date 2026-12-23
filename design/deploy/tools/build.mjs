// Writes every board and canvas/canvas.json from tools/boards/*.mjs.
import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { file } from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'canvas');
const PAGES = [['start', 'Start a deployment'], ['deploy', 'Progress and result'], ['instances', 'Instances'], ['vm', 'Virtual machines'], ['flash', 'USB drive and Raspberry Pi'], ['aws', 'Amazon Web Services'], ['app', 'Settings and source'], ['states', 'Empty, offline and missing tools'], ['small', 'Small window, 900 x 640']];
const NOTE = 300;

const boards = [];
for (const f of readdirSync(join(here, 'boards')).sort()) boards.push(...(await import(pathToFileURL(join(here, 'boards', f)).href)).default);
for (const f of readdirSync(out)) if (f.endsWith('.dc.html') && !boards.some((b) => `${b.name}.dc.html` === f)) rmSync(join(out, f));

const names = new Set(boards.map((b) => `${b.name}.dc.html`));
const index = { v: 3, createdOnFiles: { v: 1, at: '2026-12-23T12:00:00Z' }, title: 'Material Radicle Deploy', launch: { view: 'canvas', page: 'start' }, pages: PAGES.filter(([id]) => boards.some((b) => b.page === id)).map(([id, name]) => ({ id, name })), boards: {}, order: [], notes: {}, designSystems: [] };
const cursor = {};
for (const b of boards) {
  if (!PAGES.some(([id]) => id === b.page)) throw new Error(`${b.name}: unknown page ${b.page}`);
  if (!b.note?.shows || !b.note?.try || !b.note?.unbuilt) throw new Error(`${b.name}: the note needs shows, try and unbuilt`);
  const html = file(b);
  // Links may name a board that a later pass adds; the build says so instead of failing.
  for (const [, to] of html.matchAll(/href="([\w-]+\.dc\.html)"/g)) if (!names.has(to)) console.warn(`${b.name}: no board ${to}`);
  const path = `${b.name}.dc.html`;
  writeFileSync(join(out, path), html);
  const c = (cursor[b.page] ??= { x: 0, y: 0, n: 0, tall: 0 });
  if (c.n && c.n % 2 === 0) { c.x = 0; c.y += c.tall + 120; c.tall = 0; }
  index.boards[path] = { x: c.x, y: c.y, w: b.w, h: b.h, title: b.title, page: b.page, expand: 'fill', is_interactive: true };
  index.order.push(path);
  index.notes[`note-${b.name.toLowerCase()}`] = { x: c.x + b.w + 40, y: c.y, w: NOTE, page: b.page, fill: 'blue', text: `${b.title}\n\nShows: ${b.note.shows}\n\nTry: ${b.note.try}\n\nStill unbuilt: ${b.note.unbuilt}` };
  c.x += b.w + 40 + NOTE + 80; c.n++; c.tall = Math.max(c.tall, b.h);
}
writeFileSync(join(out, 'canvas.json'), `${JSON.stringify(index, null, 1)}\n`);
console.log(`${boards.length} boards on ${index.pages.length} pages.`);
