// Writes canvas/*.dc.html and canvas/canvas.json from source/. Edit source/, not the output.
//   node design/site/tools/build-boards.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { materialCss } from './material-css.mjs';
import { board } from '../source/parts.mjs';
import { BOARDS, PAGES, contentOf } from '../source/pages/index.mjs';

const canvas = new URL('../canvas/', import.meta.url);
const sizes = existsSync(new URL('sizes.json', import.meta.url)) ? JSON.parse(readFileSync(new URL('sizes.json', import.meta.url), 'utf8')) : {};
const index = { v: 3, createdOnFiles: { v: 1, at: '2026-12-23T10:30:00Z' }, title: 'Material Radicle Website', launch: { view: 'canvas', page: 'home' }, pages: PAGES.map(([id, name]) => ({ id, name })), boards: {}, order: [], notes: {}, designSystems: [] };
writeFileSync(new URL('material.css', canvas), materialCss());
const x = {};
for (const [file, [page, name, w, h0, content, note, options = {}]] of Object.entries(BOARDS)) {
  const h = sizes[file] ?? h0; // measured page height, written by render-boards.mjs --measure
  writeFileSync(new URL(file, canvas), board({ ...(content ?? contentOf(file, sizes)), ...options, w, h }));
  const left = x[page] ?? 0;
  index.boards[file] = { x: left, y: 0, w, h, title: name, page, expand: 'fill', is_interactive: true };
  index.order.push(file);
  index.notes[`note-${file.replace('.dc.html', '')}`] = { x: left + w + 40, y: 0, w: 320, text: note, page };
  x[page] = left + w + 40 + 320 + 120;
}
writeFileSync(new URL('canvas.json', canvas), JSON.stringify(index, null, 2) + '\n');
console.log(`${index.order.length} boards`);
