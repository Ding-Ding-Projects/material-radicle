// @vitest-environment jsdom
// The on-device tools: the logic they rest on, and that the page, its tabs and the palette entries
// are really there.
import { describe, it, expect, beforeAll } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { decodeBase64, encodeBase64, parseDataUrl, sha256, toBase32, fromBase32, toAscii85, fromAscii85, Base64Error } from '../src/tools/bytes';
import { decodeFile, encodeFile } from '../src/tools/files';
import { FORMATS, TARGETS, detect, resultName, freeName } from '../src/tools/convert/catalog';
import { convert, htmlToMarkdown } from '../src/tools/convert/convert';
import { readTar, readZip, writeTar, writeZip } from '../src/tools/convert/archive';
import { parseCsv } from '../src/tools/convert/data';
import { buildPdf, inspectPdf, splitRefs } from '../src/tools/convert/pdf';
import { writeWav, wrapIco } from '../src/tools/convert/media';
import { addTo, check, inferSchema, move, parseJson, query, remove, rename, sortNames, dropEmpty, pointerText } from '../src/tools/json/doc';
import { makeTypes, optionsFor, startingOptions, LANGUAGES } from '../src/tools/types';
import { record, RECORD_KEY } from '../src/tools/record';
import { add, _items, _reset } from '../src/views/tools/converter';
import { TOOLS } from '../src/views/tools/registry';
import { PAGES } from '../src/pages';
import { buildCommands } from '../src/commands';
import { startShell } from '../src/shell';

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const run = (text: string, from: string, to: string) => dec(convert(enc(text), 'a.txt', from, to).bytes);

describe('base64 and relatives', () => {
  it('matches Node for every variant and length', () => {
    for (let n = 0; n < 200; n += 7) {
      const b = new Uint8Array(randomBytes(n));
      expect(encodeBase64(b)).toBe(Buffer.from(b).toString('base64'));
      expect(encodeBase64(b, { kind: 'url', pad: false, strict: true })).toBe(Buffer.from(b).toString('base64url'));
      expect(decodeBase64(encodeBase64(b))).toEqual(b);
      expect(sha256(b)).toBe(createHash('sha256').update(b).digest('hex'));
      expect(fromBase32(toBase32(b))).toEqual(b);
      expect(fromAscii85(toAscii85(b))).toEqual(b);
    }
  });
  it('names the place of a wrong character and refuses cut text', () => {
    expect(() => decodeBase64('SGVs*G8=')).toThrow(Base64Error);
    try { decodeBase64('SGVs*G8='); } catch (e) { expect((e as Base64Error).at).toBe(4); }
    expect(() => decodeBase64('SGVsbG8')).toThrow();
    expect(dec(decodeBase64('SGVs bG8', { kind: 'std', pad: true, strict: false }))).toBe('Hello');
  });
  it('round trips a file, wrapped at 76 a line, with a matching sum', () => {
    const b = new Uint8Array(randomBytes(2_000_000));
    const e = encodeFile(b, { kind: 'mime', pad: true, strict: true });
    expect(e.checked).toBe(true);
    expect(dec(e.data).split('\r\n').every((l) => l.length <= 76)).toBe(true);
    const d = decodeFile(e.data);
    expect(d.checked && sha256(d.data) === sha256(b)).toBe(true);
  });
  it('takes a data address apart', () => {
    expect(dec(parseDataUrl('data:text/plain;charset=utf-8;base64,aGk=').bytes)).toBe('hi');
    expect(dec(parseDataUrl('data:,a%20b').bytes)).toBe('a b');
    expect(() => parseDataUrl('http://x')).toThrow();
  });
});

describe('converter', () => {
  it('only offers targets that exist, and says what is missing otherwise', () => {
    for (const f of FORMATS) {
      for (const t of f.to) expect(TARGETS[t], `${f.id} to ${t}`).toBeDefined();
      expect(f.to.length > 0, f.id).toBe(!f.missing);
    }
  });
  it('looks at the content, not the name', () => {
    expect(detect(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10), 'photo.jpg')).toEqual({ id: 'png', misnamed: true });
    expect(detect(enc('a,b\n1,2\n'), 'x.csv')).toEqual({ id: 'csv', misnamed: false });
    expect(detect(Uint8Array.of(0, 1, 2, 3), 'x.bin').id).toBe('binary');
  });
  it('converts tables and settings between formats', () => {
    expect(parseCsv('a,"b ""c"",\nd"\n')).toEqual([['a', 'b "c",\nd']]);
    expect(JSON.parse(run('a,b\n1,"x,y"\n', 'csv', 'json'))).toEqual([{ a: '1', b: 'x,y' }]);
    expect(run('[{"a":1},{"b":2}]', 'json', 'csv')).toBe('a,b\n1,\n,2\n');
    expect(run('{"a":{"b":1}}', 'json', 'toml')).toContain('[a]');
    expect(JSON.parse(run('a: 1\n', 'yaml', 'json'))).toEqual({ a: 1 });
    expect(JSON.parse(run('<r><v>2</v></r>', 'xml', 'json'))).toEqual({ r: { v: '2' } });
    expect(() => run('[1]', 'json', 'toml')).toThrow(/TOML/);
    expect(() => run('<r>', 'xml', 'json')).toThrow(/broken/);
  });
  it('keeps headings and links, and never carries scripts into a page', () => {
    expect(htmlToMarkdown('<h1>Hi</h1><script>bad()</script><p>a <a href="x">link</a></p>')).toBe('# Hi\n\na [link](x)\n');
    const page = run('# T\n\n<script>alert(1)</script> [x](javascript:alert(1))', 'markdown', 'html');
    expect(page).not.toContain('<script');
    expect(page).not.toContain('href="javascript:');
    expect(run('[x](javascript:alert(1))', 'markdown', 'html')).not.toContain('javascript:alert');
  });
  it('writes and reads ZIP, TAR and GZIP, and refuses names that climb out', () => {
    const files = { 'a.txt': enc('one'), ['deep/' + 'n'.repeat(130)]: new Uint8Array(randomBytes(900)) };
    const plain = (e: Record<string, Uint8Array>) => Object.entries(e).map(([n, v]) => [n, Array.from(v)]);
    expect(plain(readTar(writeTar(files)))).toEqual(plain(files));
    const tgz = convert(writeZip(files), 'x.zip', 'zip', 'targz');
    expect(tgz.name).toBe('x.tar.gz');
    expect(Object.keys(readZip(convert(tgz.bytes, tgz.name, 'targz', 'zip').bytes))).toEqual(Object.keys(files));
    expect(() => readZip(writeZip({ '../up': enc('x') }))).toThrow(/unsafe/);
    const gz = convert(enc('hello'), 'h.txt', 'binary', 'gzip');
    expect(dec(convert(gz.bytes, gz.name, 'gzip', 'unpacked').bytes)).toBe('hello');
  });
  it('encodes binary both ways and never reuses a name', () => {
    for (const to of ['base64', 'hex', 'base32', 'ascii85']) {
      const made = convert(Uint8Array.of(0, 255, 7), 'f.bin', 'binary', to);
      expect(convert(made.bytes, made.name, to, 'original').bytes).toEqual(Uint8Array.of(0, 255, 7));
    }
    const taken = new Set<string>();
    expect([freeName('a.png', taken), freeName('a.png', taken)]).toEqual(['a.png', 'a (1).png']);
    expect(resultName('r.json', 'json-min')).toBe('r-json-min.json');
  });
  it('writes a WAV header and an icon', () => {
    expect(dec(writeWav([new Float32Array(10)], 8000).subarray(0, 4))).toBe('RIFF');
    expect(wrapIco(Uint8Array.of(1, 2), 256, 256)[6]).toBe(0);
  });
  it('arranges, turns and splits PDF pages, and reports a damaged file', async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 3; i++) doc.addPage([200, 300]);
    const bytes = await doc.save();
    const out = await buildPdf([bytes, bytes], [{ file: 1, page: 0, turn: 90 }, { file: 0, page: 2, turn: 0 }]);
    const state = await inspectPdf(out);
    expect(state.state === 'open' && state.info.pages.map((p) => p.turn)).toEqual([90, 0]);
    expect((await inspectPdf(bytes.slice(0, 40))).state).toBe('damaged');
    expect(splitRefs(3, 2).map((g) => g.length)).toEqual([2, 1]);
  });
});

describe('converter queue', () => {
  it('records what each file really is and offers a real conversion', async () => {
    _reset();
    // jsdom's Blob has no arrayBuffer(), which every browser has.
    const file = (bytes: Uint8Array, name: string) => Object.assign(new File([bytes as BlobPart], name), { slice: () => ({ arrayBuffer: async () => bytes.slice().buffer }) as Blob });
    await add([file(enc('a,b\n1,2\n'), 'table.csv'), file(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10), 'photo.jpg')]);
    expect(_items().map((i) => [i.from, i.to, i.state, i.misnamed])).toEqual([['csv', 'json', 'ready', false], ['png', 'jpeg', 'ready', true]]);
    expect(new Set(_items().map((i) => i.id)).size).toBe(2);
    _reset();
  });
});

describe('JSON editor', () => {
  const doc = { a: [1, { b: 'x', n: null }], 'two words': 2 };
  it('reads loosely and names the place of a mistake', () => {
    expect(parseJson('{"a":1, // c\n}', true)).toEqual({ value: { a: 1 }, fixed: ['comments', 'commas'] });
    expect(parseJson('{"a":1,\n "b":}')).toMatchObject({ line: 2, col: 6 });
  });
  it('finds by path, and edits without touching the old document', () => {
    expect(query(doc, '$.a[1].b')!.map((r) => r.value)).toEqual(['x']);
    expect(query(doc, '$..b')!.length).toBe(1);
    expect(query(doc, '$["two words"]')![0].value).toBe(2);
    expect(query(doc, 'a')).toBeNull();
    expect(Object.keys(rename(doc, ['a'], 'z') as object)).toEqual(['z', 'two words']);
    expect(remove(doc, ['a', 0])).toEqual({ a: [{ b: 'x', n: null }], 'two words': 2 });
    expect(move(doc, ['a', 0], 1).path).toEqual(['a', 1]);
    expect(addTo(doc, []).path).toEqual(['new']);
    expect(doc.a.length).toBe(2);
    expect(pointerText(['a/b', 0])).toBe('/a~1b/0');
    expect(sortNames({ b: 1, a: 2 })).toEqual({ a: 2, b: 1 });
    expect(dropEmpty(doc)).toEqual({ a: [1, { b: 'x' }], 'two words': 2 });
  });
  it('checks a document against a shape, and refuses a broken shape', () => {
    const shape = inferSchema(doc);
    expect(check(doc, shape as never)).toEqual([]);
    const problems = check({ ...doc, 'two words': 'no' }, shape as never);
    expect(problems.map((p) => p.path)).toEqual([['two words']]);
    expect(() => check(doc, { type: 'nmber' })).toThrow(/kind that does not exist/);
  });
});

describe('types', () => {
  it('makes types from a sample and from a schema', async () => {
    const req = { language: 'typescript', source: '{"id":1,"soil":"loam"}', from: 'json' as const, name: 'Plot', enums: true, dates: true, optional: false, options: startingOptions('typescript') };
    expect(await makeTypes(req)).toContain('interface Plot');
    expect(await makeTypes({ ...req, from: 'schema', source: '{"type":"object","properties":{"n":{"type":"integer"}},"required":["n"]}' })).toContain('n: number');
    await expect(makeTypes({ ...req, source: '{' })).rejects.toThrow();
    await expect(makeTypes({ ...req, from: 'schema', source: '{"$ref":"https://example.com/s.json"}' })).rejects.toThrow();
    expect(LANGUAGES.length).toBeGreaterThan(20);
    expect(optionsFor('rust').map((o) => o.name)).toContain('derive-debug');
  }, 30_000);
});

describe('record of what was done', () => {
  it('keeps content only when asked, and undoes and redoes', () => {
    localStorage.removeItem(RECORD_KEY);
    record.add({ tool: 'base64', what: 'Encoded', name: 'a', before: 1, after: 4, kind: 'std', sha: 'x', content: 'private' });
    expect(record.read().list[0].content).toBeUndefined();
    record.undo();
    expect(record.read().cut).toBe(1);
    record.redo();
    expect(record.read().cut).toBe(0);
  });
});

// These fail if the Tools page or one of its tools is taken away.
describe('the Tools page', () => {
  let root: HTMLElement;
  beforeAll(() => { root = document.createElement('div'); document.body.append(root); location.hash = '#/tools'; startShell(root); });
  const show = async (hash: string, expected: RegExp) => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    for (let i = 0; i < 100 && !expected.test(root.textContent ?? ''); i++) await new Promise((r) => setTimeout(r, 50));
    expect(root.textContent).toMatch(expected);
  };
  it('is a page of the app with its tools and palette entries', () => {
    expect(PAGES.map((p) => p.id)).toContain('tools');
    expect(TOOLS.map((t) => t.id)).toEqual(['converter', 'base64', 'types', 'json', 'api', 'models', 'machines', 'servers']);
    const ids = buildCommands().map((c) => c.id);
    for (const t of TOOLS) expect(ids).toContain(`tool:${t.id}`);
  });
  it('draws the list and every tool with its tabs', async () => {
    await show('#/tools', /File converter.*Base64.*Make types.*JSON editor/s);
    await show('#/tools/base64', /The result shows here/);
    await show('#/tools/base64/files', /Encode files/);
    await show('#/tools/base64/data-url', /Take one apart/);
    await show('#/tools/base64/history', /No conversions yet|Conversions/);
    await show('#/tools/converter', /Drop files here/);
    await show('#/tools/converter/formats', /Does not work/);
    await show('#/tools/converter/pdf', /Drop a PDF here/);
    await show('#/tools/types', /How to read it/);
    await show('#/tools/json', /JSON path/);
    await show('#/tools/json/check', /Lock the shape it has now/);
  }, 60_000);
});
