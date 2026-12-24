// Secrets for locks and one-time codes, encrypted by the operating system (DPAPI, Keychain or the
// desktop's secret service) through Electron safeStorage. Only ciphertext is written to disk.
import { readFile, writeFile, rename } from 'node:fs/promises';

const ID = /^[A-Za-z0-9._:-]{1,120}$/;

export function createVault({ file, safeStorage }) {
  let queue = Promise.resolve();
  const read = async () => {
    let text;
    try { text = await readFile(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; }
    try { const data = JSON.parse(text); if (data && typeof data === 'object' && !Array.isArray(data)) return data; } catch { /* damaged */ }
    // A damaged file is kept aside under another name, so that new secrets can still be stored.
    await rename(file, `${file}.damaged-${Date.now()}`);
    return {};
  };
  // On Linux without a secret service Electron "encrypts" with a password written in its own code,
  // which is as good as plain text, so that counts as not available.
  const usable = () => safeStorage.isEncryptionAvailable() && safeStorage.getSelectedStorageBackend?.() !== 'basic_text';
  const write = async (data) => { await writeFile(`${file}.tmp`, JSON.stringify(data), { mode: 0o600 }); await rename(`${file}.tmp`, file); };
  const serial = (fn) => { const next = queue.then(fn, fn); queue = next.catch(() => {}); return next; };
  const check = (id) => { if (typeof id !== 'string' || !ID.test(id)) throw new Error('Refused.'); };

  return {
    available: () => usable(),
    put: (id, secret) => serial(async () => {
      check(id);
      if (typeof secret !== 'string' || secret.length > 1024) throw new Error('Refused.');
      if (!usable()) return false;
      await write({ ...(await read()), [id]: safeStorage.encryptString(secret).toString('base64') });
      return true;
    }),
    get: (id) => serial(async () => {
      check(id);
      const value = (await read())[id];
      return typeof value === 'string' ? safeStorage.decryptString(Buffer.from(value, 'base64')) : null;
    }),
    remove: (id) => serial(async () => { check(id); const data = await read(); delete data[id]; await write(data); return true; }),
  };
}

export function registerVault(handle, { vault, dataDir, shell }) {
  handle('vault:available', () => vault.available());
  handle('vault:put', (_e, id, secret) => vault.put(id, secret));
  handle('vault:get', (_e, id) => vault.get(id));
  handle('vault:remove', (_e, id) => vault.remove(id));
  // The app's own data folder, for people locked out of a toy lock. It only opens it.
  handle('data:folder', () => dataDir);
  handle('data:open', async () => { const error = await shell.openPath(dataDir); return { ok: !error, error }; });
}