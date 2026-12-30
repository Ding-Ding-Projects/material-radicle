// Checks every local link, asset and anchor in the built site. Exits 1 on the first run with a
// broken one.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = resolve(process.argv[2] ?? fileURLToPath(new URL('../../out/site/', import.meta.url)));
const files = [];
const walk = (dir) => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) { const r = relative(out, p).replace(/\\/g, '/'); if (r !== 'app' && r !== 'assets/live') walk(p); } else files.push(p); } };
walk(out);

// Pages that site/personal.mjs draws on the settings page.
const SHARED = new Set(['settings', 'appearance', 'locks', 'tickets', 'changelog', 'questions', 'meter', 'history']);
const ids = new Map();
const idsOf = (file) => {
  if (!ids.has(file)) ids.set(file, new Set([...readFileSync(file, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  return ids.get(file);
};
let checked = 0;
const bad = [];
for (const file of files.filter((f) => /\.(html|css)$/.test(f))) {
  const text = readFileSync(file, 'utf8').replace(/<script>[\s\S]*?<\/script>/g, '').replace(/<pre[\s\S]*?<\/pre>/g, '');
  const found = file.endsWith('.css') ? [...text.matchAll(/url\(([^)"']+)\)/g)] : [...text.matchAll(/\s(?:href|src)="([^"]*)"/g)];
  const own = new Set();
  for (const id of text.matchAll(/\sid="([^"]+)"/g)) { if (own.has(id[1])) bad.push(`${relative(out, file)}: id "${id[1]}" is used twice`); own.add(id[1]); }
  for (const [, raw] of found) {
    if (/^(https?:|mailto:|data:)/.test(raw)) { if (/^http:/.test(raw) && !raw.startsWith('http://localhost')) bad.push(`${relative(out, file)}: not https: ${raw}`); continue; }
    checked++;
    const [path, hash] = raw.split('#');
    let target = path ? resolve(dirname(file), decodeURIComponent(path.split('?')[0])) : file;
    if (path && path.endsWith('/')) target = join(target, 'index.html');
    const inApp = relative(out, target).split(sep)[0] === 'app';
    if (inApp && !existsSync(join(out, 'app'))) continue;
    if (!existsSync(target)) bad.push(`${relative(out, file)}: missing ${raw}`);
    else if (hash?.startsWith('/')) { if (!SHARED.has(hash.split('/')[1]) || !target.endsWith('settings.html')) bad.push(`${relative(out, file)}: no such page ${raw}`); }
    else if (hash && target.endsWith('.html') && !inApp && !idsOf(target).has(hash)) bad.push(`${relative(out, file)}: no anchor ${raw}`);
  }
}
if (bad.length) { console.error(bad.join('\n')); console.error(`${bad.length} broken link(s) of ${checked}.`); process.exit(1); }
console.log(`Checked ${checked} local links and anchors in ${files.length} files: all found.`);
