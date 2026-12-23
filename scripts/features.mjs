// Prints the feature checklist counts from docs/FEATURES.md so reports never guess.
import { readFileSync } from 'node:fs';
const rows = readFileSync(new URL('../docs/FEATURES.md', import.meta.url), 'utf8').split('\n').filter((l) => /^\| `/.test(l));
const count = (col, v) => rows.filter((r) => r.split('|')[col].trim() === v).length;
console.log(`${rows.length} features · app done ${count(3, 'done')}, app partial ${count(3, 'partial')}, app missing ${count(3, 'missing')} · design done ${count(4, 'done')}, design missing ${count(4, 'missing')}`);
