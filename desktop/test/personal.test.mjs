import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createVault } from '../src/vault.mjs';
import { checkAddress, scheduleFetch } from '../src/schedule-fetch.mjs';

// A stand-in for the operating system's encryption; the real one only exists inside the app.
const safeStorage = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from([...Buffer.from(s)].map((b) => b ^ 0x5a)), decryptString: (b) => Buffer.from([...b].map((x) => x ^ 0x5a)).toString() };

test('the vault writes only ciphertext, gives it back and refuses odd ids', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mr-vault-'));
  try {
    const vault = createVault({ file: join(dir, 'vault.json'), safeStorage });
    assert.equal(await vault.put('lock.1', 'sesame-2580'), true);
    assert.ok(!(await readFile(join(dir, 'vault.json'), 'utf8')).includes('sesame'));
    assert.equal(await vault.get('lock.1'), 'sesame-2580');
    await vault.remove('lock.1');
    assert.equal(await vault.get('lock.1'), null);
    await assert.rejects(() => vault.get('../owner'), /Refused/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('schedule addresses: no metadata service, no credentials, private network only when asked', async () => {
  await assert.rejects(() => checkAddress('http://169.254.169.254/latest'), /not allowed/);
  await assert.rejects(() => checkAddress('https://a:b@example.org/', { resolve: async () => [{ address: '93.184.216.34' }] }), /password/);
  await assert.rejects(() => checkAddress('https://192.168.1.5/x'), /local network/);
  await assert.rejects(() => checkAddress('file:///etc/passwd'), /http and https/);
  assert.equal((await checkAddress('http://192.168.1.5:8123/api', { lan: true })).port, '8123');
});

test('an oversized answer is refused', async () => {
  const fetchImpl = async () => new Response('x'.repeat(20000));
  const answer = await scheduleFetch({ url: 'http://127.0.0.1:1/' }, { fetchImpl });
  assert.equal(answer.ok, false);
});
