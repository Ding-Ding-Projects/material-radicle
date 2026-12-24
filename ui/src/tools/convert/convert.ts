// One conversion, bytes in and bytes out, checked by reading the result again. Pictures, sound and
// video need the browser and live in media.ts; everything here also runs in the worker.
import { Marked, marked } from 'marked';
import { Entries, pack, readTar, readZip, unpack, writeTar, writeZip } from './archive';
import { readData, writeData } from './data';
import { resultName } from './catalog';
import { fromAscii85, fromBase32, fromHex, toAscii85, toBase32, toHex, textToBytes, decodeBase64, encodeBase64 } from '../bytes';

export interface Converted { bytes: Uint8Array; name: string }

const DATA_IN = ['csv', 'tsv', 'json', 'ndjson', 'yaml', 'toml', 'xml'];
const utf8 = (b: Uint8Array) => {
  try { return new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : 'utf-8', { fatal: true }).decode(b); }
  catch { throw new Error('This file is not UTF-8 or UTF-16 text.'); }
};
const out = (s: string) => new TextEncoder().encode(s);
const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const page = (title: string, body: string) => `<!doctype html>\n<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>${escapeHtml(title)}</title></head>\n<body>\n${body}</body></html>\n`;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const unescapeHtml = (s: string) => s.replace(/&(?:(amp|lt|gt|quot|apos|nbsp)|#(\d+)|#[xX]([0-9a-fA-F]+));/g, (m, name?: string, dec?: string, hex?: string) => {
  if (name) return NAMED[name];
  const code = dec ? Number(dec) : parseInt(hex!, 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
});

// Raw HTML in a Markdown file is shown as the text it is; code and links are read as usual.
const noRawHtml = new Marked({ renderer: { html: ({ text, block }: { text: string; block?: boolean }) => (block ? `<pre>${escapeHtml(text)}</pre>\n` : escapeHtml(text)) } });
/** Tables, settings and markup are parsed into objects, which cost many times the file. */
export const DATA_LIMIT = 50_000_000;

/** Enough of HTML for headings, lists, links and code. Scripts and styles are dropped whole. */
export function htmlToMarkdown(html: string): string {
  let s = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, '');
  const codes: string[] = [];
  s = s.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, c: string) => `\n\n\u0000${codes.push('```\n' + unescapeHtml(c.replace(/<[^>]+>/g, '')).replace(/\n+$/, '') + '\n```') - 1}\u0000\n\n`);
  s = s.replace(/\s+/g, ' ')
    .replace(/<h([1-6])\b[^>]*>/gi, (_m, n) => `\n\n${'#'.repeat(Number(n))} `)
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<a\b[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<\/?(strong|b)\b[^>]*>/gi, '**').replace(/<\/?(em|i)\b[^>]*>/gi, '*').replace(/<\/?code\b[^>]*>/gi, '`')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(p|div|h[1-6]|ul|ol|table|tr|section|article|blockquote)\b[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');
  return unescapeHtml(s).split('\n').map((l) => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/\u0000(\d+)\u0000/g, (_m, i) => codes[Number(i)]).trim() + '\n';
}

function archiveEntries(bytes: Uint8Array, from: string): Entries {
  return from === 'zip' ? readZip(bytes) : readTar(from === 'targz' ? unpack(bytes) : bytes);
}

function produce(bytes: Uint8Array, name: string, from: string, to: string): Uint8Array {
  if (to === 'base64') return out(encodeBase64(bytes));
  if (to === 'hex') return out(toHex(bytes));
  if (to === 'base32') return out(toBase32(bytes));
  if (to === 'ascii85') return out(toAscii85(bytes));
  if (to === 'original') {
    const text = utf8(bytes).trim();
    // Line breaks and either alphabet are fine; any other stray character means a damaged file.
    if (from === 'base64') return decodeBase64(text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'), { kind: 'std', pad: false, strict: true });
    return from === 'hex' ? fromHex(text) : from === 'base32' ? fromBase32(text) : fromAscii85(text);
  }
  if (to === 'gzip') return pack(bytes);
  if (to === 'unpacked') return unpack(bytes);
  if (to === 'zip' || to === 'tar' || to === 'targz') {
    const entries = archiveEntries(bytes, from);
    return to === 'zip' ? writeZip(entries) : to === 'tar' ? writeTar(entries) : pack(writeTar(entries));
  }
  const text = utf8(bytes);
  if (DATA_IN.includes(from)) {
    if (bytes.length > DATA_LIMIT) throw new Error('Tables and data are read whole, so the limit for them is 50 MB.');
    return out(writeData(readData(text, from), to));
  }
  switch (to) {
    case 'utf-16': return Uint8Array.from([0xff, 0xfe, ...textToBytes(text, 'utf-16le')]);
    case 'lf': return out(text.replace(/\r\n?/g, '\n'));
    case 'crlf': return out(text.replace(/\r\n?|\n/g, '\r\n'));
    case 'spaces': return out(text.replace(/\t/g, '  '));
    case 'tabs': return out(text.replace(/^(?:  )+/gm, (m) => '\t'.repeat(m.length / 2)));
    case 'markdown': return out(from === 'html' ? htmlToMarkdown(text) : text);
    case 'text': return out(from === 'html' ? htmlToMarkdown(text).replace(/^#+ |\*\*|`{1,3}/gm, '') : htmlToMarkdown(marked.parse(text, { async: false }) as string).replace(/^#+ |\*\*|`{1,3}/gm, ''));
    case 'html': return out(page(name, from === 'markdown' ? (noRawHtml.parse(text, { async: false }) as string).replace(/(href|src)="\s*(javascript|vbscript|data):[^"]*"/gi, '$1="#"') : `<pre>${escapeHtml(text)}</pre>\n`));
    default: throw new Error(`Cannot turn ${from} into ${to}.`);
  }
}

/** Reads the result again in the way that would catch a broken one. */
function check(source: Uint8Array, result: Uint8Array, from: string, to: string): void {
  const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
  let ok = true;
  if (to === 'base64') ok = same(source, decodeBase64(utf8(result)));
  else if (to === 'hex') ok = same(source, fromHex(utf8(result)));
  else if (to === 'base32') ok = same(source, fromBase32(utf8(result)));
  else if (to === 'ascii85') ok = same(source, fromAscii85(utf8(result)));
  else if (to === 'gzip') ok = same(source, unpack(result));
  else if (to === 'zip' || to === 'tar' || to === 'targz') {
    const before = archiveEntries(source, from), after = archiveEntries(result, to);
    ok = Object.keys(before).length === Object.keys(after).length && Object.entries(before).every(([n, v]) => after[n] && same(v, after[n]));
  } else if (['json', 'yaml', 'toml', 'json-2', 'json-4', 'json-min', 'ndjson', 'csv', 'tsv', 'xml'].includes(to)) readData(utf8(result), to.startsWith('json') ? 'json' : to);
  if (!ok) throw new Error('The result did not match the original when read back, so it was thrown away.');
}

export function convert(bytes: Uint8Array, name: string, from: string, to: string): Converted {
  const result = produce(bytes, name, from, to);
  check(bytes, result, from, to);
  return { bytes: result, name: resultName(name, to) };
}
