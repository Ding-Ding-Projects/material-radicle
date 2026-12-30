// Writes the boards of the phone apps and their canvas index.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { file } from '../../tools/lib.mjs';
import connect from './boards/connect.mjs';
import storage from './boards/storage.mjs';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'canvas');
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) rmSync(join(out, f));
const names = { start: 'Start and hosts', daily: 'Every day', storage: 'Storage' };
const index = { v: 3, createdOnFiles: { v: 1, at: '2026-12-30T23:30:00Z' }, title: 'Material Radicle for phones', launch: { view: 'canvas', page: 'start' }, pages: Object.entries(names).map(([id, name]) => ({ id, name })), boards: {}, order: [], notes: {}, designSystems: [] };
const at = {};
for (const b of [...connect, ...storage]) {
  const n = (at[b.page] = (at[b.page] ?? -1) + 1);
  const x = (n % 3) * (b.w + 500), y = Math.floor(n / 3) * (b.h + 160);
  writeFileSync(join(out, `${b.name}.dc.html`), file(b, b.h));
  index.boards[`${b.name}.dc.html`] = { x, y, w: b.w, h: b.h, title: b.title, page: b.page, is_interactive: true };
  index.order.push(`${b.name}.dc.html`);
  index.notes[`note-${b.name.toLowerCase()}`] = { x: x + b.w + 40, y, w: 340, page: b.page, fill: 'blue', text: `${b.title}\n\nShows: ${b.note.shows}\n\nTry: ${b.note.try}\n\nStill unbuilt: ${b.note.unbuilt}` };
}
writeFileSync(join(out, 'canvas.json'), JSON.stringify(index, null, 1) + '\n');
console.log(`${index.order.length} boards.`);
