// Cross-check with Material File Encryptor's own code: files it encrypts open here, and files made
// here open with its code. Usage: node scripts/ci/mfe-compat.mjs <path to a material-file-encryptor checkout>
import { randomBytes, createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const mfe = await import(pathToFileURL(resolve(process.argv[2], 'src/features/virtual-disks/remote-pack/huisrc.js')).href);
const ours = await import('../../server/src/encrypted-container.mjs');
const dir = mkdtempSync(join(tmpdir(), 'mfe-'));
const password = 'a throwaway password long enough for both apps 123';
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
let failed = 0;
for (const size of [0, 1, 1024 * 1024, 1024 * 1024 + 17, 5 * 1024 * 1024 + 3]) {
  const plain = join(dir, `plain-${size}`);
  writeFileSync(plain, randomBytes(size));
  await mfe.encryptFile(plain, join(dir, `mfe-${size}.huisrc`), password);
  await ours.openFile(join(dir, `mfe-${size}.huisrc`), join(dir, `back-ours-${size}`), { password });
  await ours.sealFile(plain, join(dir, `ours-${size}.huisrc`), { password });
  await mfe.decryptFile(join(dir, `ours-${size}.huisrc`), join(dir, `back-mfe-${size}`), password);
  const ok = sha(join(dir, `back-ours-${size}`)) === sha(plain) && sha(join(dir, `back-mfe-${size}`)) === sha(plain);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${size} bytes both ways`);
  if (!ok) failed++;
}
const wrong = await ours.openFile(join(dir, 'mfe-1.huisrc'), join(dir, 'x'), { password: 'wrong password long enough for the check 12345' }).then(() => false, () => true);
console.log(`${wrong ? 'PASS' : 'FAIL'} a wrong password is refused`);
process.exit(failed || !wrong ? 1 : 0);
