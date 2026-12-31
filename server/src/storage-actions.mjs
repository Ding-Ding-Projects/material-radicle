// Bridge actions for encrypted storage disks. Answers carry JSON in `output`, like the other
// actions. A password comes in an action's body only, is handed to the key step and dropped; it
// is never part of an answer, a log line or an error.
import { randomBytes } from 'node:crypto';
import { createDisk, unlockDisk, lockDisk, listDisks, listFiles, removeFile, changeSettings, deleteDisk, syncDisk, syncStatus, importDisk, addFileFromPath, exportFile, readStoredFile, storedEntry, guessBits, passwordProblem } from './storage-disk.mjs';
import { diskUnlocked, uploadingInto } from './uploads.mjs';

const tickets = new Map(); // one-use download tickets: token -> { disk, path, until }

const ok = (v) => ({ ok: true, output: JSON.stringify(v) });
const sizeOf = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : undefined);

export async function runStorage(op) {
  try {
    switch (op.op) {
      case 'storage-encrypted-public': return ok(await (await import('./encrypted-public-copy.mjs')).encryptedPublicCopy(op));
      case 'storage-list': return ok(await listDisks());
      case 'storage-create': return ok(await createDisk({ ...op, size: sizeOf(op.size) }));
      case 'storage-check-password': return ok({ problem: passwordProblem(op.password), bits: guessBits(op.password) });
      case 'storage-unlock': { const d = await unlockDisk(op.name, op.password); void diskUnlocked(op.name); return ok(d); }
      case 'storage-lock': return ok(await lockDisk(op.name));
      case 'storage-files': return ok(await listFiles(op.name));
      case 'storage-remove-file': return ok(await removeFile(op.name, op.path));
      case 'storage-settings': return ok(await changeSettings(op.name, op));
      case 'storage-delete': return ok(await deleteDisk(op.name));
      case 'storage-sync': {
        // The sync runs on in the background; the page asks for its status.
        const started = syncDisk(op.name);
        started.catch(() => {});
        const first = await Promise.race([started, new Promise((r) => setTimeout(() => r({ running: true }), 1500))]);
        return ok(first);
      }
      case 'storage-sync-status': return ok(await syncStatus(op.name));
      case 'storage-import': return ok(await importDisk(op));
      // Desktop: files on this computer, by path.
      case 'storage-add-path': return ok(await addFileFromPath(op.name, String(op.source ?? ''), op.path ?? String(op.source ?? '').split(/[\\/]/).pop()));
      case 'storage-export-path': return ok(await exportFile(op.name, op.path, String(op.dest ?? '')));
      // Web: a one-use address for a download, so the browser can save it as it streams.
      case 'storage-download': {
        const entry = await storedEntry(op.name, op.path);
        if (!entry) return { ok: false, output: '', error: 'There is no such file on the disk.' };
        const token = randomBytes(24).toString('base64url');
        tickets.set(token, { disk: op.name, path: entry.path, until: Date.now() + 60_000 });
        return ok({ url: `/bridge/storage/download/${token}`, name: entry.path.split('/').pop(), size: entry.size });
      }
    }
  } catch (e) { return { ok: false, output: '', error: e.message }; }
  return { ok: false, output: '', error: 'That action is not allowed.' };
}

/** Takes a download ticket (once) and gives the decrypting reader for it, or null. */
export function takeTicket(token) {
  const t = tickets.get(token);
  tickets.delete(token);
  for (const [k, v] of tickets) if (v.until < Date.now()) tickets.delete(k);
  if (!t || t.until < Date.now()) return null;
  return { name: t.path.split('/').pop(), size: null, read: () => readStoredFile(t.disk, t.path), path: t.path, disk: t.disk };
}

export { uploadingInto };
