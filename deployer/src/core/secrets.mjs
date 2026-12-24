import { StepError } from './errors.mjs';
import { L } from './text.mjs';
// Secrets encrypted with the operating system through Electron safeStorage. Nothing is written
// when encryption is not available. On Linux without a keyring (libsecret or KWallet) Electron
// falls back to a fixed key, which is no protection, so that counts as not available.
import { readJson, writeJson } from './jsonfile.mjs';

export function createSecrets(file, safeStorage) {
  const load = () => readJson(file, {});
  const available = () => !!safeStorage?.isEncryptionAvailable() && safeStorage.getSelectedStorageBackend?.() !== 'basic_text';
  return {
    available,
    set(key, value) {
      if (!available()) throw new StepError(L('This computer cannot encrypt secrets, so nothing was saved.', '呢部電腦加密唔到秘密，所以乜都冇儲存。'));
      writeJson(file, { ...load(), [key]: safeStorage.encryptString(value).toString('base64') });
    },
    get(key) {
      const stored = load()[key];
      return stored && available() ? safeStorage.decryptString(Buffer.from(stored, 'base64')) : undefined;
    },
    delete(key) {
      const all = load();
      delete all[key];
      writeJson(file, all);
    },
  };
}
