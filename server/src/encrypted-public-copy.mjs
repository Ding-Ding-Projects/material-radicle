// Import a single committed tree into a new encrypted public disk. Never publish the source checkout.
import { spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { gitEnv, safePath, isName } from './git-safe.mjs';
import { refuseRepo, run } from './git.mjs';
import { beginEncryptedUpload, changeSettings, createDisk, encryptedUploadWriter, finishEncryptedUpload } from './storage-disk.mjs';

async function snapshot(source) {
  if (!isName(source)) throw new Error('Select a working copy.');
  const dir = safePath(source);
  if (!dir || await refuseRepo(dir)) throw new Error('Cannot read the selected working copy.');
  const tree = await run('git', ['ls-tree', '-rlz', '--full-tree', 'HEAD'], dir);
  if (!tree.ok || !tree.output) throw new Error('Commit the files before creating an encrypted copy.');
  const files = tree.output.split('\0').filter(Boolean).map(row => {
    const match = /^100(?:644|755) blob ([a-f0-9]{40,64}) +([0-9]+)\t([^\0]+)$/.exec(row);
    if (!match || /[\\\uFFFD]|(?:^|\/)\.git(?:\/|$)/i.test(match[3])) throw new Error('Only regular files with portable names are supported. Check links, submodules and filenames.');
    return { oid: match[1], size: Number(match[2]), path: match[3] };
  });
  if (new Set(files.map(f => f.path.toLowerCase())).size !== files.length) throw new Error('Some filenames differ only in case.');
  return { dir, files, env: await gitEnv(dir) };
}

async function importBlob(name, tree, file) {
  const target = await beginEncryptedUpload(name, file.path, file.size);
  const writer = await encryptedUploadWriter(target, file.size);
  const child = spawn('git', ['cat-file', 'blob', file.oid], {
    cwd: tree.dir, env: tree.env, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], timeout: 300000,
  });
  const exited = new Promise(resolve => {
    child.once('error', () => resolve(false));
    child.once('close', code => resolve(code === 0));
  });
  try {
    try {
      for await (const chunk of child.stdout) await writer.push(chunk);
      if (!await exited) throw new Error('Could not read the saved file.');
      await writer.finishEmpty();
      if (!writer.complete) throw new Error('The file is incomplete.');
      await writer.sync();
    } finally {
      if (child.exitCode === null) child.kill();
      await writer.close();
    }
    await finishEncryptedUpload(target, file.size);
  } catch (error) {
    await rm(target.file, { force: true });
    throw error;
  }
}

const creating = new Set();
export async function encryptedPublicCopy({ name, source, password }) {
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(name)) throw new Error('Choose a valid local name.');
  if (creating.has(name)) throw new Error('This copy is already being created.');
  creating.add(name);
  try {
    const tree = source === undefined ? null : await snapshot(source);
    await createDisk({ name, password, visibility: 'public', showName: false, auto: false });
    try {
      if (tree) for (const file of tree.files) await importBlob(name, tree, file);
      await changeSettings(name, { auto: true });
      return { name, files: tree?.files.length ?? 0 };
    } catch {
      throw new Error('Encrypted storage was created, but setup did not finish. Automatic sync is off. Review the local files in Encrypted storage.');
    }
  } finally {
    creating.delete(name);
  }
}
