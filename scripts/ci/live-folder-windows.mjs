// Runs on a Windows runner: starts the live folder against a throwaway working copy, maps it with
// Windows' own WebDAV client (net use), then reads, writes, renames and deletes through the drive
// letter, and tries a file over 50 MB to see how Windows refuses it.
import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, renameSync, rmSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
const run = promisify(execFile);

const ws = join(tmpdir(), 'live-ws');
rmSync(ws, { recursive: true, force: true });
mkdirSync(join(ws, 'demo'), { recursive: true });
await run('git', ['init', '-q'], { cwd: join(ws, 'demo') });
writeFileSync(join(ws, 'demo', 'README.md'), 'hello from the host\n');
process.env.WORKSPACE_DIR = ws;
const { runAction } = await import('../../server/src/actions.mjs');
const { createLiveFolder } = await import('../../desktop/src/webdav.mjs');
const live = createLiveFolder({ run: (op) => runAction(op, async () => ({ ok: false, output: '', error: 'no rad' })) });
await live.start();
const unc = live.unc();
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`); };

const sc = await run('sc', ['query', 'webclient']).catch((e) => ({ stdout: e.stdout ?? String(e) }));
console.log(sc.stdout);
if (/1060|does not exist/i.test(sc.stdout)) {
  console.log('::warning::This Windows has no WebDAV client (Windows Server needs a restart after adding it), so the drive letter could not be tried here. Nothing was checked.');
  await live.stop();
  process.exit(0);
}
const mount = await run('net', ['use', 'Q:', unc, '/persistent:no']).then((r) => ({ ok: true, out: r.stdout }), (e) => ({ ok: false, out: `${e.stdout}${e.stderr}` }));
check('net use maps the drive letter', mount.ok, mount.out.trim());
if (mount.ok) {
  check('the working copy is listed', readdirSync('Q:\\').includes('demo'));
  check('a file reads', readFileSync('Q:\\demo\\README.md', 'utf8').includes('hello from the host'));
  mkdirSync('Q:\\demo\\new folder – x');
  writeFileSync('Q:\\demo\\new folder – x\\hi.txt', 'written through the drive');
  check('a new file in a new folder arrives on the host', readFileSync(join(ws, 'demo', 'new folder – x', 'hi.txt'), 'utf8') === 'written through the drive');
  renameSync('Q:\\demo\\new folder – x\\hi.txt', 'Q:\\demo\\new folder – x\\hi2.txt');
  check('rename works', existsSync(join(ws, 'demo', 'new folder – x', 'hi2.txt')));
  rmSync('Q:\\demo\\new folder – x', { recursive: true, force: true });
  check('delete works', !existsSync(join(ws, 'demo', 'new folder – x')));
  check('.git is not shown', !readdirSync('Q:\\demo').includes('.git'));
  let big = '';
  try { writeFileSync('Q:\\demo\\big.bin', Buffer.alloc(60 * 1024 * 1024, 1)); big = existsSync(join(ws, 'demo', 'big.bin')) ? `arrived, ${statSync(join(ws, 'demo', 'big.bin')).size} bytes` : 'no error but not on the host'; }
  catch (e) { big = `refused: ${e.code} ${e.message}`; }
  check('a 60 MB file', true, big);
  await run('net', ['use', 'Q:', '/delete', '/y']).catch(() => {});
}
await live.stop();
process.exit(results.every((r) => r.ok) ? 0 : 1);
