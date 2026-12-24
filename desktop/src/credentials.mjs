// Sign-in details for hosts on this computer, so setup does not ask again after every restart.
// They are encrypted for this Windows (or macOS, Linux) user and never reach the app's page.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function createCredentials(file, safeStorage) {
  const canSave = () => safeStorage.isEncryptionAvailable() && safeStorage.getSelectedStorageBackend?.() !== 'basic_text';
  let saved = {};
  try { saved = JSON.parse(await readFile(file, 'utf8')) ?? {}; } catch { /* nothing saved yet */ }
  const write = async () => {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(saved), { mode: 0o600 });
  };
  return {
    canSave,
    get(id) {
      if (!Object.hasOwn(saved, id)) return null;
      try { return JSON.parse(safeStorage.decryptString(Buffer.from(saved[id], 'base64'))); } catch { return null; }
    },
    async set(id, { username, password }) {
      if (!canSave()) return false;
      saved[id] = safeStorage.encryptString(JSON.stringify({ username, password })).toString('base64');
      await write();
      return true;
    },
    async delete(id) {
      if (!Object.hasOwn(saved, id)) return;
      delete saved[id];
      await write();
    },
  };
}
