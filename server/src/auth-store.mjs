// The owner account and the host settings, kept in small files under the host data folder.
// Only the owner of the server process may read them.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { chmod, link, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const USERNAME = /^[A-Za-z0-9._-]{1,64}$/;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 1024;

const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 };
const KEY_LENGTH = 64;

export function defaultDataDir() {
  return process.env.DATA_DIR ?? join(process.env.RAD_HOME ?? join(homedir(), '.radicle'), 'material-radicle');
}

export function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN) return `Use a password of at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `Use a password of at most ${PASSWORD_MAX} characters.`;
  return null;
}

function derive(password, salt, params) {
  return new Promise((done, fail) => scrypt(password, salt, KEY_LENGTH, params, (error, key) => (error ? fail(error) : done(key))));
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, SCRYPT);
  return { algorithm: 'scrypt', N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, salt: salt.toString('base64'), key: key.toString('base64') };
}

export async function verifyPassword(password, record) {
  if (typeof password !== 'string' || password.length > PASSWORD_MAX) return false;
  const expected = Buffer.from(String(record?.key ?? ''), 'base64');
  if (expected.length !== KEY_LENGTH) return false;
  const key = await derive(password, Buffer.from(String(record.salt), 'base64'), { N: record.N, r: record.r, p: record.p, maxmem: SCRYPT.maxmem });
  return timingSafeEqual(key, expected);
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    // A damaged file must never be read as "no owner yet", or anyone could claim the host.
    // A parse error quotes the file, which holds the password hash, so it is left out of the log.
    throw new Error(`Could not read ${file}: ${error instanceof SyntaxError ? 'it is not valid JSON' : error.message}`);
  }
}

async function writeTemporary(file, value) {
  const temporary = `${file}.${randomBytes(6).toString('hex')}.tmp`;
  const handle = await open(temporary, 'wx', 0o600);
  try {
    await handle.writeFile(JSON.stringify(value, null, 2));
    await handle.sync();
  } finally {
    await handle.close();
  }
  return temporary;
}

export function createStore(dataDir = defaultDataDir()) {
  const ownerFile = join(dataDir, 'owner.json');
  const settingsFile = join(dataDir, 'settings.json');
  const prepare = async () => {
    await mkdir(dataDir, { recursive: true, mode: 0o700 });
    await chmod(dataDir, 0o700).catch(() => {});
  };

  return {
    readOwner: () => readJson(ownerFile),

    /** Writes the first account. Resolves false if an owner already exists, also in a race. */
    async createOwner(owner) {
      await prepare();
      const temporary = await writeTemporary(ownerFile, owner);
      try {
        await link(temporary, ownerFile); // fails if the target exists, so only one caller wins
        return true;
      } catch (error) {
        if (error.code === 'EEXIST') return false;
        // File systems without hard links: fall back to an exclusive create.
        try {
          const handle = await open(ownerFile, 'wx', 0o600);
          try { await handle.writeFile(JSON.stringify(owner, null, 2)); } finally { await handle.close(); }
          return true;
        } catch (second) {
          if (second.code === 'EEXIST') return false;
          throw second;
        }
      } finally {
        await rm(temporary, { force: true });
      }
    },

    async replaceOwner(owner) {
      await prepare();
      await rename(await writeTemporary(ownerFile, owner), ownerFile);
    },

    async readSettings() {
      const s = await readJson(settingsFile);
      return { requireSignInToRead: Boolean(s?.requireSignInToRead) };
    },

    /** A random id made once for this host and kept with its data, so the app can tell it is the same host at a new address. */
    async hostId() {
      const file = join(dataDir, 'host-id.json');
      const known = await readJson(file);
      if (typeof known?.id === 'string') return known.id;
      await prepare();
      const id = randomBytes(16).toString('hex');
      const temporary = await writeTemporary(file, { id });
      try { await link(temporary, file); } catch (e) { if (e.code !== 'EEXIST') throw e; } finally { await rm(temporary, { force: true }); }
      return (await readJson(file))?.id ?? id;
    },

    async writeSettings(settings) {
      await prepare();
      await rename(await writeTemporary(settingsFile, settings), settingsFile);
    },
  };
}
