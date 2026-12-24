// The profile and save folders. A new profile folder is filled at the next start, while nothing is
// writing to the old one, and the old folder is never deleted.
import { accessSync, constants, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

const MARKER = '.material-radicle-profile';

export const inside = (child, parent) => { const r = relative(parent, child); return !r || (!r.startsWith(`..${sep}`) && r !== '..' && !isAbsolute(r)); };

/** Why a folder cannot be used, or '' when it can. */
export function refusal(path, { current, forbidden }) {
  if (typeof path !== 'string' || !isAbsolute(path)) return 'Choose a full folder path.';
  const p = resolve(path);
  if (dirname(p) === p) return 'A whole drive cannot be used.';
  if (forbidden.some((f) => f && inside(p, f))) return 'A system or program folder cannot be used.';
  if (inside(p, current) || inside(current, p)) return 'The new folder cannot be inside the current one, or hold it.';
  try {
    mkdirSync(p, { recursive: true });
    accessSync(p, constants.W_OK);
    const there = readdirSync(p);
    if (there.length && !there.includes(MARKER)) return 'Choose an empty folder.';
  } catch (e) { return `The folder cannot be written: ${e.code ?? e.message}`; }
  return '';
}

function files(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name), base) : [[relative(base, join(dir, d.name)), statSync(join(dir, d.name)).size]]));
}

// Locks and caches belong to the running program, not to the person.
const skip = (p) => /(^|[\\/])(Cache|Code Cache|GPUCache|DawnCache|DawnGraphiteCache|DawnWebGPUCache|SingletonLock|SingletonCookie|SingletonSocket|lockfile|LOCK)($|[\\/])/.test(p);

export function copyVerified(from, to) {
  cpSync(from, to, { recursive: true, filter: (src) => !skip(relative(from, src)) });
  const have = new Map(files(to));
  const bad = files(from).filter(([name, size]) => !skip(name) && have.get(name) !== size);
  if (bad.length) throw new Error(`${bad.length} files did not copy completely.`);
}

/** Data already in the destination is moved beside it, never mixed with the copy or deleted. */
export function setAside(dir, now = Date.now()) {
  if (existsSync(dir) && readdirSync(dir).some((n) => n !== MARKER)) renameSync(dir, `${dir}.previous-${now}`);
}

export function createDataFolders({ pointer, defaults, forbidden }) {
  const read = () => { try { return JSON.parse(readFileSync(pointer, 'utf8')); } catch { return {}; } };
  const write = (v) => { mkdirSync(dirname(pointer), { recursive: true }); writeFileSync(pointer, JSON.stringify(v, null, 2)); };
  let active = defaults.profile;
  let failed = '';

  return {
    /** Call before the app is ready. Returns the profile folder to use. */
    start() {
      const v = read();
      active = v.profile && existsSync(v.profile) ? v.profile : defaults.profile;
      if (v.pending) {
        const to = v.pending.to ?? defaults.profile;
        try {
          if (v.pending.mode === 'copy') {
            // A database copied over an older one can bring old entries back.
            if (to !== active) { setAside(to); copyVerified(active, to); }
          } else mkdirSync(to, { recursive: true });
          writeFileSync(join(to, MARKER), '');
          active = to;
          v.profile = to === defaults.profile ? undefined : to;
        } catch (e) { failed = e.message; }
        delete v.pending;
        write(v);
      }
      return active;
    },
    get() {
      const v = read();
      return { profile: active, saves: v.saves ?? defaults.saves, defaults, restartNeeded: !!v.pending, error: failed || undefined };
    },
    check: (path) => refusal(path, { current: active, forbidden }),
    apply(kind, path, mode) {
      const v = read();
      if (kind === 'saves') {
        if (path !== null) {
          if (typeof path !== 'string' || !isAbsolute(path) || !existsSync(path)) return { ok: false, error: 'That folder does not exist.' };
          try { accessSync(path, constants.W_OK); } catch { return { ok: false, error: 'That folder cannot be written.' }; }
        }
        v.saves = path ?? undefined;
      } else if (kind === 'profile') {
        if (mode !== 'copy' && mode !== 'fresh') return { ok: false, error: 'Unknown choice.' };
        // The default folder is allowed to hold data already.
        const why = path === null ? '' : refusal(path, { current: active, forbidden });
        if (why) return { ok: false, error: why };
        v.pending = { to: path ?? undefined, mode };
      } else return { ok: false, error: 'Unknown folder.' };
      write(v);
      return { ok: true };
    },
  };
}
