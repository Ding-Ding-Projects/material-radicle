// Builds docs/github-mode-words.json: node design/github-mode/tools/words.mjs <folder with src/*.ts> [...]
// Reads every string literal with the TypeScript parser, so nothing on screen is missed by eye.
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TERMS, NEVER, KEEP, PHRASES } from './words-data.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const src = process.argv[2] ?? join(root, 'ui', 'src');
const ts = createRequire(process.env.TS_FROM ?? join(root, 'package.json'))('typescript');
const walk = (d) => readdirSync(d).sort().flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : []; });
const strip = (t) => t.replace(/<code[^>]*>[^<]*<\/code>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const found = [];
for (const f of walk(src)) {
  const file = relative(src, f).replace(/\\/g, '/');
  if (/^(demo|demo-bridge)\.ts$|\/demo(-samples)?\.ts$|^parse\/|\/parse\.ts$|^regex\/engine/.test(file)) continue;
  const text = readFileSync(f, 'utf8');
  const sf = ts.createSourceFile(f, text, 99, true);
  const add = (n, s) => { const t = strip(s); if (/[A-Z\u4e00-\u9fff]|\s|^(accepted|rejected|reviewed|seeded|followed|blocked)$/.test(t) && /[a-z\u4e00-\u9fff]/i.test(t)) found.push({ file, line: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, text: t }); };
  const visit = (n) => {
    if (ts.isImportDeclaration(n)) return;
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) add(n, n.text);
    else if (ts.isTemplateExpression(n)) { add(n, n.head.text + n.templateSpans.map((x) => `{${ts.isIdentifier(x.expression) || ts.isPropertyAccessExpression(x.expression) ? x.expression.getText() : ''}}${x.literal.text}`).join('')); n.templateSpans.forEach((x) => visit(x.expression)); return; }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
const suspicious = /patch|revision|delegate|seed|inbox|\balias|\bDID\b|\bnodes?\b|peer|\bfollow|\bsync|announce|\bfetch|publish|identity|threshold|archiv|canonical|\bRID\b|gossip|radicle|collaborative|\bpolic|\bscope|routing|\brefs?\b|補丁|節點|做種|同伴|身份|收件匣/i;
const where = Object.fromEntries(TERMS.map((t) => [t.id, new Map()]));
const kept = Object.fromEntries(KEEP.map((k) => [k[0], new Map()]));
const uncovered = [];
const put = (m, x) => { if (!m.has(x.file)) m.set(x.file, new Set()); m.get(x.file).add(x.line); };
for (const x of found) {
  if (!suspicious.test(x.text)) { for (const t of TERMS) if (['accept', 'reject', 'redact', 'solved', 'back-to-draft', 'working-copy', 'block', 'allow-list', 'review-comment', 'device-notices'].includes(t.id) && t.re.test(x.text)) put(where[t.id], x); for (const [id, re] of KEEP) if (id.startsWith('git') && re.test(x.text)) put(kept[id], x); continue; }
  const keep = KEEP.find(([, re]) => re.test(x.text));
  const hits = TERMS.filter((t) => t.re.test(x.text) || t.zhRe?.test(x.text));
  if (keep && !(hits.length && !['ids', 'commands', 'colour', 'schedule', 'ordinary', 'git'].includes(keep[0]))) put(kept[keep[0]], x);
  else if (hits.length) hits.forEach((t) => put(where[t.id], x));
  else uncovered.push(`${x.file}:${x.line} ${x.text.slice(0, 90)}`);
}
const flat = (m) => [...m].map(([f, l]) => `${f}:${[...l].join(',')}`);
const keys = new Set(found.map((x) => x.text));
const i18n = ['i18n.ts', 'i18n-shell.ts', 'i18n-settings.ts'].map((f) => readFileSync(join(src, f), 'utf8')).join('\n');
const phrases = PHRASES.map(([from, en, zh]) => {
  const key = /^[a-z]+(\.[a-zA-Z]+)*$/.test(from);
  if (key ? !i18n.includes(`'${from}'`) : ![...keys].some((k) => k.includes(from))) { console.error(`Not found in the app: ${from}`); process.exitCode = 1; };
  return { [key ? 'key' : 'source']: from, en, zh };
});
const bad = [];
const forbidden = /\b([Pp]atch(es)?|[Dd]elegates?|[Uu]n[Ss]eed|[Ss]eed(s|ed|ing)?|[Ii]nbox|[Aa]lias|DIDs?|[Nn]odes?|[Pp]eers?|[Aa]nnounce[sd]?|[Rr]evisions?|[Tt]hreshold|[Cc]anonical|[Nn]amespace|[Gg]ossip(ing)?)\b/;
for (const p of phrases) for (const s of [p.en].flat()) if (forbidden.test(s.replace(/did:key:/g, ''))) bad.push(s);
if (bad.length) throw new Error(`GitHub wording still has a Radicle word: ${bad.join(' | ')}`);
if (uncovered.length) { console.error(`No term covers:\n${uncovered.join('\n')}`); process.exitCode = 1; }
const out = {
  version: 1,
  about: 'Wording for GitHub mode. terms: each Radicle word, what GitHub mode says, where it appears and, where the two really differ, one honest sentence. phrases: whole sentences where swapping one word would read badly. Commands, IDs and setting keys are never changed.',
  readFrom: 'ui/src with the review, git and host branches merged in. Line numbers are from that state.',
  forbiddenInGitHubMode: forbidden.source,
  terms: TERMS.map((t) => ({ id: t.id, radicle: t.radicle, github: { en: t.en, zh: t.zh }, truth: t.note, where: flat(where[t.id]) })),
  neverClaim: NEVER.map(([what, en, zh]) => ({ what, truth: { en, zh } })),
  unchanged: KEEP.map(([id, re, why]) => ({ id, pattern: re.source, why, where: flat(kept[id]) })),
  phrases,
};
writeFileSync(join(root, 'docs', 'github-mode-words.json'), JSON.stringify(out, null, 2).replace(/\[\s+("[^\]]*?")\s+\]/g, (m) => (m.length < 700 ? m.replace(/\s*\n\s*/g, ' ') : m)) + '\n');
console.log(`${found.length} strings read, ${TERMS.length} terms, ${phrases.length} phrases, ${uncovered.length} uncovered. No place: ${TERMS.filter((t) => !where[t.id].size).map((t) => t.id).join(', ') || 'none'}`);
