// The check that CI runs on an emulator and a simulator (npm run web:check). It uses the same native
// part and the same Storage as the app, writes what it found into the app's own folder, and is not in
// the apps people install.
import { Capacitor } from '@capacitor/core';
import type { Phone } from '../../ui/src/phone';
import { bytes, derive } from './storage/crypto.ts';
import { fromBlob, type Source } from './storage/disk.ts';
import { createStorage, WrongPassword } from './storage/storage.ts';
import { disk, hostFetch, kept, native, toB64 } from './native.ts';

const lines: string[] = [];
const server = Capacitor.getPlatform() === 'android' ? 'http://10.0.2.2:8099' : 'http://127.0.0.1:8099';
let stage = 1; // which start of the app this is, read from what the earlier ones left on the disk
const PASSWORD = 'correct horse battery staple';

async function tell(name: string, text: string): Promise<void> {
  await native.storeCreate({ name }); await native.storeAppend({ name, data: toB64(bytes(text)) }); await native.storeClose({ name });
}
async function check(what: string, work: () => Promise<unknown>): Promise<void> {
  const at = performance.now();
  try { const more = await work(); lines.push(`ok   ${what}${typeof more === 'string' ? ` (${more})` : ''} ${Math.round(performance.now() - at)} ms`); }
  catch (e) { lines.push(`FAIL ${what}: ${(e as Error)?.message ?? e}`); }
  show();
}
let quiet = false; // while the real app is on the screen
function show(): void {
  if (quiet) { console.log(lines.at(-1)); return; }
  document.body.innerHTML = '<pre style="font:12px/1.4 monospace;padding:56px 12px;white-space:pre-wrap"></pre>'; document.body.firstElementChild!.textContent = `Stage ${stage}\n${lines.join('\n')}`; }
const must = (yes: unknown, what: string): void => { if (!yes) throw new Error(what); };
const refused = async (work: () => Promise<unknown>, what: string): Promise<void> => { try { await work(); } catch { return; } throw new Error(`${what} was not refused`); };
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
/** Bytes that differ along the file, so a piece in the wrong place is noticed. */
const pattern = (offset: number, length: number): Uint8Array => { const b = new Uint8Array(length); for (let i = 0; i < length; i++) { const n = offset + i; b[i] = (n * 31 + (n >> 8) * 7 + (n >> 16)) & 255; } return b; };
const made = (size: number): Source => ({ size, read: async (o, n) => pattern(o, n) });
const vault = () => createStorage(disk, kept('check'), derive);
type Vault = ReturnType<typeof vault>;
async function whole(v: Vault, name: string, size: number): Promise<void> {
  const i = (await v.list()).find((x) => x.name === name);
  must(i, `${name} is not listed`);
  let at = 0;
  for await (const p of v.contents(i!.id)) { must(same(p, pattern(at, p.length)), `${name} differs near ${at}`); at += p.length; }
  must(at === size, `${name} has ${at} of ${size} bytes`);
}

async function first(): Promise<void> {
  await native.keyReset();
  await check('the phone says what it is', async () => { const i = await native.info(); must(i.version && i.system, 'nothing came back'); return JSON.stringify(i); });
  await check('files of the native part', async () => {
    for (const n of [0, 1, 70_000]) {
      const w = await disk.create('trial.part'); if (n) await w.append(pattern(0, n)); await w.close(); await disk.rename('trial.part', 'trial');
      must((await disk.list()).find((f) => f.name === 'trial')?.size === n, `size ${n}`);
      must(same(await disk.read('trial', 0, n + 10), pattern(0, n)), `contents ${n}`);
      if (n > 10) must(same(await disk.read('trial', n - 5, 100), pattern(n - 5, 5)), 'the end');
    }
    const w = await disk.create('gone'); await w.append(pattern(0, 9)); await w.abort();
    must(!(await disk.list()).some((f) => f.name === 'gone'), 'an aborted file stayed');
    await refused(() => disk.read('../outside', 0, 1), 'a path outside'); await refused(() => disk.create('a/b'), 'a path inside');
    await disk.remove('trial'); await disk.remove('trial');
    must((await disk.free()) > 1e6, 'no free space was reported');
  });
  await check('the key store', async () => {
    const k = kept('trial-key');
    must((await k.state()) === 'none' && (await k.load()) === null, 'it was not empty');
    await k.save('one', false); await k.save('two ✓', false);
    must((await k.load()) === 'two ✓' && (await k.state()) === 'open', 'the value differs');
    await k.remove(); await k.remove();
    must((await k.load()) === null, 'it stayed');
  });
  await check('requests to a host', async () => {
    const r = await hostFetch(`${server}/echo?x=1`, { method: 'POST', headers: { 'x-csrf-token': 'abc', cookie: 'mr=1', origin: server, 'content-type': 'application/json' }, body: '{"a":"é"}' });
    const b = await r.json();
    must(r.status === 201 && b.method === 'POST' && b.body === '{"a":"é"}' && b.headers['x-csrf-token'] === 'abc' && b.headers.cookie === 'mr=1' && b.headers.origin === server, JSON.stringify(b));
    must(r.headers.getSetCookie()[0]?.startsWith('mr=2'), `cookie ${JSON.stringify(r.headers.getSetCookie())}`);
    const again = await (await hostFetch(`${server}/echo`)).json();
    must(again.headers.cookie === undefined, 'a cookie was kept by the phone');
  });
  await check('raw bytes to a host', async () => {
    const r = await (await hostFetch(`${server}/echo`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: pattern(0, 3_000_000) })).json();
    must(r.length === 3_000_000, `${r.length} arrived`);
  });
  await check('a redirect is not followed', () => refused(() => hostFetch(`${server}/away`), 'the redirect'));
  await check('a silent host times out', async () => {
    const at = Date.now();
    let name = '';
    try { await hostFetch(`${server}/silent`, { signal: AbortSignal.timeout(1500) }); } catch (e) { name = (e as Error).name; }
    must(name === 'TimeoutError' && Date.now() - at < 5000, `${name} after ${Date.now() - at} ms`);
  });
  await check('a host that is off', () => refused(() => hostFetch('http://127.0.0.1:9/'), 'it'));
  const v = vault();
  await check('make Storage', async () => { must((await v.start()) === 'none', 'there was one already'); await v.create(PASSWORD); must((await kept('check').state()) === 'open', 'the key was not kept'); });
  await check('add files of awkward sizes', async () => { for (const n of [0, 1, 1_048_576, 1_048_577, 5_000_000]) await v.add(made(n), { name: `Secret paper ${n}.bin`, folder: 'Family' }); });
  await check('add a file from a Blob', async () => { await v.add(fromBlob(new Blob([pattern(0, 2_500_000) as BlobPart])), { name: 'blob.bin' }); });
  await check('read them back', async () => { for (const n of [0, 1, 1_048_576, 1_048_577, 5_000_000]) await whole(v, `Secret paper ${n}.bin`, n); await whole(v, 'blob.bin', 2_500_000); });
  await check('no name or folder is readable on the disk', async () => {
    for (const f of await disk.list()) {
      must(/^(vault\.key(\.copy)?|[0-9a-f]{32}\.(data|meta)|check-.*)$/.test(f.name), `a file is called ${f.name}`);
      const t = new TextDecoder('latin1').decode(await disk.read(f.name, 0, Math.min(f.size, 200_000)));
      must(!/Secret paper|Family|blob\.bin/.test(t), `${f.name} shows a name`);
    }
  });
  await check('100 MB', async () => { const at = performance.now(); await v.add(made(100_000_000), { name: 'big.bin' }); const mid = performance.now(); await whole(v, 'big.bin', 100_000_000); return `in ${Math.round(mid - at)} ms, out ${Math.round(performance.now() - mid)} ms`; });
  await check('a backup copy, whole and cut off', async () => {
    const big = (await v.list()).find((i) => i.name === 'big.bin')!; await v.remove(big.id);
    const parts: Uint8Array[] = [];
    await v.copyTo({ append: async (d) => { parts.push(d.slice()); } });
    const b = new Blob(parts as BlobPart[]);
    const c = await v.openCopy(fromBlob(b), PASSWORD); must(c.info.files === 6, `${c.info.files} files`); c.close();
    await refused(() => v.openCopy(fromBlob(b.slice(0, b.size - 1000)), PASSWORD), 'a cut-off copy');
  });
  await report();
  // From here CI ends the app without warning, in the middle of a file.
  let told = false;
  await v.add(made(Capacitor.getPlatform() === 'ios' ? 6_000_000_000 : 600_000_000), { name: 'never finished.bin' }, (p) => { if (!told && p.done > 20_000_000) { told = true; void tell('check-kill', 'now'); } }).catch((e) => tell('check-late', String(e)));
}

async function second(): Promise<void> {
  const v = vault();
  await check('after the app was ended: opens with no password', async () => {
    const half = (await disk.list()).some((f) => f.name.endsWith('.part'));
    must((await v.start()) === 'locked' && (await v.resume()) === 'open', 'it asks for the password again');
    must(half, 'there was no half file, so nothing was tested');
  });
  await check('the half file is gone, the others are whole', async () => {
    const names = (await v.list()).map((i) => i.name);
    must(names.length === 6 && !names.includes('never finished.bin'), names.join());
    must(!(await disk.list()).some((f) => f.name.endsWith('.part')), 'the half file stayed');
    must((await disk.list()).filter((f) => f.name.endsWith('.data')).length === 6, 'loose data stayed');
    for (const n of [0, 1, 1_048_576, 1_048_577, 5_000_000]) await whole(v, `Secret paper ${n}.bin`, n);
  });
  await check('change the password', () => v.changePassword(PASSWORD, 'another one entirely'));
  await check('lock, then a wrong and the old password', async () => {
    await v.lock();
    must((await kept('check').load()) === null, 'the key stayed with the phone');
    for (const p of ['wrong', PASSWORD]) { let e: unknown; try { await v.unlock(p); } catch (x) { e = x; } must(e instanceof WrongPassword, `${p}: ${e}`); }
  });
  await report();
}

async function third(): Promise<void> {
  const v = vault();
  await check('locked stays locked after a restart', async () => { must((await v.start()) === 'locked' && (await v.resume()) === 'locked', 'it opened'); });
  await check('the new password opens it', async () => { await v.unlock('another one entirely'); await whole(v, 'Secret paper 5000000.bin', 5_000_000); });
  await check('a lock by face or fingerprint, where the phone has none', async () => {
    const b = await native.biometrics();
    if (b.available) return 'this phone has one';
    await refused(() => v.guard(true), 'it');
    return 'refused';
  });
  await check('a changed byte is noticed', async () => {
    const i = (await v.list()).find((x) => x.name === 'blob.bin')!, name = `${i.id}.data`;
    const b = await disk.read(name, 0, 9_000_000); b[1_500_000] ^= 1;
    const w = await disk.create(name); await w.append(b); await w.close();
    await refused(() => whole(v, 'blob.bin', 2_500_000), 'the changed file');
  });
  await check('delete Storage', async () => { await v.destroy(); must(!(await disk.list()).some((f) => /vault|data|meta/.test(f.name)), 'something stayed'); must((await vault().start()) === 'none', 'it is still there'); });
  await app();
  await report();
}

async function app(): Promise<void> {
  quiet = true;
  let n = 0;
  await (await import('./walk.ts')).walk(phone, late, server, async (name) => { if (location.search) return; await tell('check-shot', `${++n} ${name}`); for (let i = 0; i < 150 && (await disk.list()).some((f) => f.name === 'check-shot'); i++) await new Promise((r) => setTimeout(r, 100)); }, check);
}

const report = (): Promise<void> => tell(`check-${stage}`, `${lines.join('\n')}\n${lines.some((l) => l.startsWith('FAIL')) ? 'RESULT failed' : 'RESULT passed'}\n`);

let phone: Phone, late: Pick<Phone, 'view' | 'lead'>;
export async function runCheck(p: Phone, l: typeof late): Promise<void> {
  phone = p; late = l;
  addEventListener('unhandledrejection', (e) => { lines.push(`FAIL unhandled: ${e.reason}`); });
  if (location.search === '?app') { await app(); return; } // in a browser, for work on the walk
  const left = (await disk.list()).map((f) => f.name);
  stage = left.includes('check-2') ? 3 : left.includes('check-1') ? 2 : 1;
  await (stage === 1 ? first() : stage === 2 ? second() : third());
}
