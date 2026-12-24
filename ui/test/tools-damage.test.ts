// @vitest-environment jsdom
// Ways the tools could hand back a wrong result while saying it was checked.
import { describe, it, expect } from 'vitest';
import { gzipSync, zipSync } from 'fflate';
import { fromAscii85, fromBase32, fromHex, toAscii85, toBase32, toHex, sha256, unsafeNumber } from '../src/tools/bytes';
import { decodeFile } from '../src/tools/files';
import { convert, DATA_LIMIT } from '../src/tools/convert/convert';
import { readTar, readZip, writeTar } from '../src/tools/convert/archive';
import { detect } from '../src/tools/convert/catalog';
import { parseJson } from '../src/tools/json/doc';
import { readDoc } from '../src/views/tools/json';
import { add, convertAll, _items, _reset } from '../src/views/tools/converter';

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const run = (text: string, from: string, to: string) => dec(convert(enc(text), 'a.txt', from, to).bytes);
const join = (...p: Uint8Array[]) => Uint8Array.from(p.flatMap((x) => [...x]));

describe('damaged archives are refused', () => {
  it('reads every member of a joined GZIP file, and checks each one', () => {
    const big = new Uint8Array(300_000).map((_, i) => (i * 7919) % 251);
    const parts = [gzipSync(enc('hello ')), gzipSync(big), gzipSync(enc('end'))];
    const out = convert(join(...parts), 'a.gz', 'gzip', 'unpacked').bytes;
    expect(sha256(out)).toBe(sha256(join(enc('hello '), big, enc('end'))));
    const bad = gzipSync(enc('hello world hello world'), { level: 0 });
    bad[bad.length - 12] ^= 1;
    expect(() => convert(bad, 'a.gz', 'gzip', 'unpacked')).toThrow(/damaged/);
    const first = parts[0].slice();
    first[first.length - 8] ^= 1;
    expect(() => convert(join(first, parts[2]), 'a.gz', 'gzip', 'unpacked')).toThrow(/damaged/);
    expect(() => convert(parts[1].slice(0, -40), 'a.gz', 'gzip', 'unpacked')).toThrow();
  });
  it('checks each file in a ZIP against its sum, and refuses a locked one', () => {
    const z = zipSync({ 'a.txt': enc('abcdefgh') }, { level: 0 });
    const bad = z.slice();
    bad[36] ^= 1;
    expect(() => readZip(bad)).toThrow(/damaged/);
    const locked = z.slice();
    locked[z.length - 22 - 51 + 8] |= 1; // the flags in the one central record
    expect(() => readZip(locked)).toThrow(/password/);
    expect(dec(readZip(z)['a.txt'])).toBe('abcdefgh');
  });
  it('refuses a cut or altered TAR, and links it cannot carry', () => {
    const tar = writeTar({ 'a.txt': enc('one'), 'b.txt': enc('two') });
    expect(() => readTar(tar.slice(0, 1024))).toThrow(/ends too early/);
    const altered = tar.slice();
    altered[0] ^= 1;
    expect(() => readTar(altered)).toThrow(/does not add up/);
    const link = tar.slice();
    link[156] = '2'.charCodeAt(0);
    link.set(enc('        '), 148);
    link.set(enc(link.subarray(0, 512).reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 '), 148);
    expect(() => readTar(link)).toThrow(/link/);
  });
});

describe('nothing is silently changed or dropped', () => {
  it('keeps every CSV cell and column', () => {
    expect(JSON.parse(run('a,b\n1,2,3\n\n4,5\n', 'csv', 'json'))).toEqual([{ a: '1', b: '2', column_3: '3' }, { a: '4', b: '5', column_3: '' }]);
    expect(Object.values(JSON.parse(run('a,a,a_2\n1,2,3\n', 'csv', 'json'))[0] as object)).toEqual(['1', '2', '3']);
  });
  it('refuses numbers it could not write back, and keeps XML text as text', () => {
    expect(unsafeNumber('{"a":"12345678901234567890","b":9007199254740991}')).toBeNull();
    for (const from of ['json', 'ndjson', 'yaml']) expect(() => run('{"id":12345678901234567890}', from, from === 'yaml' ? 'json' : 'csv'), from).toThrow(/too large/);
    expect(parseJson('{\n "id": 12345678901234567890}')).toMatchObject({ line: 2 });
    expect(JSON.parse(run('<?xml version="1.0"?><r><z>00123</z><v>1.10</v></r>', 'xml', 'json'))).toEqual({ r: { z: '00123', v: '1.10' } });
  });
  it('shows angle brackets in Markdown code as written, and keeps web links', () => {
    const page = run('`<div>` and\n\n```\n<a>\n```\n<http://x.example>\n', 'markdown', 'html');
    expect(page).not.toContain('&amp;lt;');
    expect(page).toContain('href="http://x.example"');
    expect(run('<p>it&#8217;s &#x263A;</p>', 'html', 'markdown')).toContain('it\u2019s \u263a');
  });
  it('stops at a stray character or a cut ending instead of skipping it', () => {
    expect(() => run('aGVs!!!bG8=', 'base64', 'original')).toThrow(/not a Base64/);
    expect(() => decodeFile(enc('aGVs!!!bG8='))).toThrow(/not a Base64/);
    expect(dec(decodeFile(join(Uint8Array.of(0xef, 0xbb, 0xbf), enc('aGVs\r\nbG8\n'))).data)).toBe('hello');
    expect(() => fromBase32('MZXW6YTBO')).toThrow(/cut off/);
    expect(() => fromAscii85('uuuuu')).toThrow(/too large/);
    expect(() => fromAscii85('!!z!!')).toThrow(/not an Ascii85/);
  });
  it('encodes and reads back long inputs in pieces', () => {
    const b = new Uint8Array(100_003).map((_, i) => (i < 20 ? 0 : (i * 31) % 256));
    for (const back of [fromHex(toHex(b)), fromBase32(toBase32(b)), fromAscii85(toAscii85(b))]) expect(sha256(back)).toBe(sha256(b));
  });
  it('knows UTF-16 text, picks only text kinds by name, and limits parsed data', () => {
    expect(detect(Uint8Array.of(0xff, 0xfe, 0x68, 0), 'a.txt').id).toBe('text');
    expect(detect(enc('not a picture'), 'x.webp').id).toBe('text');
    expect(() => convert(new Uint8Array(DATA_LIMIT + 1).fill(32), 'a.json', 'json', 'yaml')).toThrow(/50 MB/);
  });
  it('will not open a document that is not UTF-8', async () => {
    const file = (b: Uint8Array) => ({ size: b.length, arrayBuffer: async () => b.slice().buffer }) as unknown as File;
    expect(await readDoc(file(Uint8Array.of(0x22, 0xe9, 0x22)))).toMatchObject({ error: expect.stringMatching(/UTF/) });
    expect(await readDoc(file(enc('[1]')))).toMatchObject({ value: [1] });
  });
});

describe('converter queue while working', () => {
  const file = (text: string, name: string, gate?: Promise<void>) => {
    const b = enc(text);
    return Object.assign(new File([b as BlobPart], name), { slice: () => ({ arrayBuffer: async () => b.slice().buffer }) as Blob, arrayBuffer: async () => { await gate; return b.slice().buffer; } });
  };
  it('leaves out a file taken out of the queue before its turn', async () => {
    _reset();
    let open!: () => void;
    await add([file('a\n1\n', 'one.csv', new Promise<void>((r) => { open = r; })), file('a\n2\n', 'two.csv')]);
    const running = convertAll();
    const two = _items()[1];
    _items().splice(1, 1);
    open();
    await running;
    expect(_items().map((i) => i.state)).toEqual(['done']);
    expect(two.state).toBe('ready');
    _reset();
  });
});
