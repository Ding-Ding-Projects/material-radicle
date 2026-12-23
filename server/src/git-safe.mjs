// Safety rules shared by every git action: which values are allowed, which paths stay inside the
// workspace, and the environment that stops a repository's own settings from running programs.
import { spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

export const WORKSPACE = resolve(process.env.WORKSPACE_DIR ?? join(process.env.RAD_HOME ?? homedir(), 'checkouts'));

export const isOid = (v) => typeof v === 'string' && /^[0-9a-f]{4,64}$/.test(v);
export const isName = (v) => typeof v === 'string' && /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/.test(v);
export const isStashRef = (v) => typeof v === 'string' && /^stash@\{\d{1,4}\}$/.test(v);

/** A branch, tag or remote name, following git's own naming rules and never looking like an option. */
export function isRef(v) {
  if (typeof v !== 'string' || !v || v.length > 200 || v === '@') return false;
  if (/[\x00-\x20\x7f~^:?*[\\]/.test(v) || v.includes('..') || v.includes('@{') || v.includes('//')) return false;
  if (v.startsWith('-') || v.startsWith('/') || v.endsWith('/') || v.endsWith('.')) return false;
  return v.split('/').every((part) => !part.startsWith('.') && !part.endsWith('.lock'));
}

/** A commit id or a ref name, for places where either is fine. */
export const isRev = (v) => isOid(v) || isRef(v);

/** A remote address: web, ssh, git or Radicle. No local paths and no helper commands (ext::). */
export function isRemoteUrl(v) {
  if (typeof v !== 'string' || v.length > 2000 || v.startsWith('-') || /[\x00-\x20\x7f]/.test(v) || v.includes('::')) return false;
  return /^(https?|ssh|git|rad):\/\/[^/-]/.test(v) || /^[A-Za-z0-9_][A-Za-z0-9._-]*@[A-Za-z0-9][A-Za-z0-9.-]*:[^:]/.test(v);
}

/** The real location of a path, following symlinks on the part of it that already exists. */
export function realOf(path) {
  const rest = [];
  let p = path;
  for (;;) {
    try { return join(realpathSync.native(p), ...rest); } catch { /* not there yet */ }
    const parent = dirname(p);
    if (parent === p) return path;
    rest.unshift(basename(p));
    p = parent;
  }
}

export function isInside(base, path, allowBase = false) {
  const b = realOf(base);
  const p = realOf(path);
  return p.startsWith(b + sep) || (allowBase && p === b);
}

/** A folder inside the workspace, or null. Symlinks that lead out are refused. */
export function safePath(rel) {
  if (typeof rel !== 'string' || rel.includes('\0')) return null;
  const p = resolve(WORKSPACE, rel);
  if (p !== WORKSPACE && !p.startsWith(WORKSPACE + sep)) return null;
  return isInside(WORKSPACE, p, true) ? p : null;
}

/** A file inside a working copy, as a relative path with forward slashes, or null. */
export function repoFile(dir, file) {
  if (typeof file !== 'string' || !file || file.length > 4096 || file.includes('\0') || file.startsWith('-')) return null;
  const p = resolve(dir, file);
  if (!p.startsWith(dir + sep)) return null;
  const rel = relative(dir, p).split(sep).join('/');
  // On Windows a colon names a data stream, so "folder::$INDEX_ALLOCATION" is the folder itself.
  if (process.platform === 'win32' && rel.includes(':')) return null;
  if (rel.split('/').some((part) => /^(\.git|git~\d)$/i.test(part.replace(/[. ]+$/, '')))) return null;
  // The folder that holds the file must really be inside the working copy.
  if (!isInside(dir, dirname(p), true)) return null;
  return rel;
}

// Settings applied to every git run in a working copy, whatever its own configuration says.
const ALWAYS = [
  ['core.hooksPath', '/dev/null'],
  ['core.fsmonitor', 'false'],
  ['core.pager', 'cat'],
  ['core.quotePath', 'false'],
  ['protocol.ext.allow', 'never'],
  ['protocol.fd.allow', 'never'],
  ['protocol.file.allow', 'user'],
  ['log.showSignature', 'false'],
  ['diff.noprefix', 'false'],
  ['diff.mnemonicPrefix', 'false'],
];

/** For one setting from the repository's own config, the value that makes it harmless, or null. */
export function neutralise(key) {
  const k = key.toLowerCase();
  if (/^filter\..+\.(clean|smudge|process)$/.test(k)) return '';
  if (/^filter\..+\.required$/.test(k)) return 'false';
  if (/^merge\..+\.driver$/.test(k)) return 'false';
  if (/^diff\.(.+\.)?(textconv|command|external)$/.test(k)) return '';
  if (k === 'core.sshcommand') return 'ssh';
  if (k === 'core.editor' || k === 'sequence.editor') return 'true';
  if (k === 'core.askpass' || k === 'core.gitproxy' || k === 'core.alternaterefscommand') return '';
  if (/^credential\.(.+\.)?helper$/.test(k)) return '';
  if (/^gpg\.(.+\.)?program$/.test(k) || k === 'gpg.ssh.defaultkeycommand') return 'false';
  if (/^(commit|tag|push)\.gpgsign$/.test(k)) return 'false';
  if (/^remote\..+\.uploadpack$/.test(k)) return 'git-upload-pack';
  if (/^remote\..+\.receivepack$/.test(k)) return 'git-receive-pack';
  if (/^remote\..+\.vcs$/.test(k)) return '';
  if (/^submodule\..+\.update$/.test(k)) return 'checkout';
  return null;
}

function baseEnv() {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', NO_COLOR: '1', LC_ALL: 'C' };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_EXTERNAL_DIFF', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT']) delete env[k];
  return env;
}

function withConfig(env, pairs) {
  env.GIT_CONFIG_COUNT = String(pairs.length);
  pairs.forEach(([k, v], i) => { env[`GIT_CONFIG_KEY_${i}`] = k; env[`GIT_CONFIG_VALUE_${i}`] = v; });
  return env;
}

/** Reads the repository's own settings. Listing settings never runs anything from them. */
export function localConfig(cwd) {
  return new Promise((done) => {
    let out = '';
    let child;
    try { child = spawn('git', ['config', '--list', '--show-scope', '-z'], { cwd, env: withConfig(baseEnv(), ALWAYS) }); }
    catch { done([]); return; }
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', () => done([]));
    child.on('close', () => {
      const parts = out.split('\0');
      const found = [];
      for (let i = 0; i + 1 < parts.length; i += 2) {
        if (parts[i] !== 'local' && parts[i] !== 'worktree') continue;
        const nl = parts[i + 1].indexOf('\n');
        found.push(nl < 0 ? [parts[i + 1], 'true'] : [parts[i + 1].slice(0, nl), parts[i + 1].slice(nl + 1)]);
      }
      done(found);
    });
  });
}

/**
 * The settings of a working copy and of every submodule checked out in it. git also runs inside
 * submodules, where their own filters would otherwise apply.
 */
async function allConfig(cwd, depth = 0) {
  const found = await localConfig(cwd);
  if (depth >= 8) return found;
  for (const path of await gitlinks(cwd)) {
    const sub = join(cwd, path);
    if (existsSync(join(sub, '.git'))) found.push(...await allConfig(sub, depth + 1));
  }
  return found;
}

/** The submodule folders recorded in the index. Listing them runs nothing from the repository. */
function gitlinks(cwd) {
  return new Promise((done) => {
    const found = new Set();
    let child;
    try { child = spawn('git', ['ls-files', '--stage', '-z'], { cwd, env: withConfig(baseEnv(), ALWAYS) }); }
    catch { done([]); return; }
    child.stdout.setEncoding('utf8');
    // Keep only the gitlink records, so a large index is not held in memory.
    let rest = '';
    child.stdout.on('data', (d) => {
      const parts = (rest + d).split('\0');
      rest = parts.pop();
      for (const p of parts) if (p.startsWith('160000 ')) found.add(p.slice(p.indexOf('\t') + 1));
    });
    child.on('error', () => done([]));
    child.on('close', () => done([...found]));
  });
}

/** The environment for a git or rad command run in `cwd`. Child git processes inherit it. */
export async function gitEnv(cwd) {
  const env = baseEnv();
  Object.assign(env, { GIT_LITERAL_PATHSPECS: '1', GIT_EDITOR: 'true', GIT_SEQUENCE_EDITOR: 'true', GIT_PAGER: 'cat', GIT_CEILING_DIRECTORIES: WORKSPACE });
  const pairs = [...ALWAYS];
  if (existsSync(join(cwd, '.git'))) {
    for (const [key] of await allConfig(cwd)) {
      const value = neutralise(key);
      if (value !== null) pairs.push([key, value]);
    }
  }
  return withConfig(env, pairs);
}
