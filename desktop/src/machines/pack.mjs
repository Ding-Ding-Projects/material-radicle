// Quick pack: one chosen folder becomes one zip, or one exe that unpacks it again. Files that look
// like they hold a secret are left out, and the person sees that list before packing.
import { constants, copyFile, lstat, mkdtemp, open, readdir, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fullPath } from './disks.mjs';
import { writeZip } from './zip.mjs';
import { problem } from './problem.mjs';

export const MAX_FILES = 20_000;
export const MAX_BYTES = 2 * 1024 ** 3 - 1024 ** 2;

const FOLDERS = new Set(['.git', '.ssh', '.aws', '.azure', '.gnupg', '.radicle', '.kube', '.docker', 'appdata', '.mozilla', 'local storage', 'session storage', 'indexeddb']);
const NAMES = /^(\.env(\..+)?|\.npmrc|\.netrc|_netrc|\.pypirc|\.git-credentials|credentials(\.[a-z]+)?|secrets?(\.[a-z]+)?|id_(rsa|dsa|ecdsa|ed25519)|.+\.(pem|key|pfx|p12|ppk|kdbx|kdb|jks|keystore|ovpn|rdp|gpg|asc|wallet|sqlite-wal)|login data( for account)?|cookies(-journal)?|web data|local state|wallet\.dat|key[34]\.db|logins\.json|cert[89]\.db|\.bash_history|\.zsh_history|consolehost_history\.txt|\.pgpass|\.htpasswd|known_hosts|authorized_keys)$/i;
const EXAMPLE = /\.(example|sample|template)$/i;
const INSIDE = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}|\bxox[baprs]-[A-Za-z0-9-]{20,}/;

async function holdsSecret(path) {
  const handle = await open(path, 'r');
  try {
    const b = Buffer.alloc(64 * 1024);
    const { bytesRead } = await handle.read(b, 0, b.length, 0);
    return INSIDE.test(b.toString('latin1', 0, bytesRead));
  } finally { await handle.close(); }
}

/** What would go in and what stays out, read fresh from the folder. Nothing is written. */
export async function plan(folder) {
  const root = fullPath(folder);
  if (!(await lstat(root)).isDirectory()) throw problem('Choose a folder.', '要揀一個資料夾。');
  if (dirname(root) === root) throw problem('Choose a folder, not a whole drive.', '揀一個資料夾，唔好揀成個磁碟機。');
  // A whole user folder holds browser sign-ins, keys and app data, so it is never packed as one.
  const lower = root.toLowerCase().replace(/[\\/]+$/, '');
  const home = homedir().toLowerCase().replace(/[\\/]+$/, '');
  const tidy = (p) => (p ? p.toLowerCase().replace(/[\\/]+$/, '') : '\0');
  const roots = [home, dirname(home), join(home, 'appdata'), tidy(process.env.APPDATA), tidy(process.env.LOCALAPPDATA), join(home, 'appdata', 'locallow')].map(tidy);
  const browser = /[\\/](google[\\/]chrome|microsoft[\\/]edge|mozilla[\\/]firefox|bravesoftware|opera software|vivaldi)([\\/]|$)/;
  if (roots.includes(lower) || browser.test(lower))
    throw problem('Choose a project folder, not your whole user folder, AppData or a browser folder. Those hold sign-ins and keys.', '揀一個項目資料夾，唔好揀成個用戶資料夾、AppData 或者瀏覽器資料夾，嗰度有登入資料同鎖匙。');
  const files = [];
  const left = [];
  let bytes = 0;
  const out = (name, why) => left.push({ name, why });
  async function walk(dir, prefix) {
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { out(prefix || basename(root), 'unreadable'); return; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const from = join(dir, e.name);
      const name = `${prefix}${e.name}`;
      if (e.isSymbolicLink()) out(name, 'link');
      else if (e.isDirectory()) { if (FOLDERS.has(e.name.toLowerCase())) out(`${name}/`, 'secret'); else await walk(from, `${name}/`); }
      else if (!e.isFile()) out(name, 'link');
      else if (NAMES.test(e.name) && !EXAMPLE.test(e.name)) out(name, 'secret');
      else {
        try {
          if (await holdsSecret(from)) { out(name, 'secret'); continue; }
          const info = await lstat(from);
          files.push({ from, name, size: info.size, modified: info.mtime });
          bytes += info.size;
        } catch { out(name, 'unreadable'); }
        if (files.length > MAX_FILES || bytes > MAX_BYTES) throw problem(`Quick pack takes up to ${MAX_FILES} files and 2 GB.`, `快速打包最多 ${MAX_FILES} 個檔案同 2 GB。`);
      }
    }
  }
  await walk(root, '');
  return { root, files, left, bytes };
}

/** A name beside the folder that nothing has yet. */
export async function freeName(folder, ext) {
  for (let n = 0; n < 1000; n++) {
    const path = `${folder}${n ? ` (${n})` : ''}${ext}`;
    if (!(await lstat(path).catch((e) => { if (e.code === 'ENOENT') return null; throw e; }))) return path;
  }
  throw problem('Too many packs with this name are there already.', '同名嘅打包檔太多喇。');
}

export async function preview(folder, kind = 'zip') {
  const p = await plan(folder);
  return { folder: p.root, target: await freeName(p.root, kind === 'exe' ? '.exe' : '.zip'), count: p.files.length, bytes: p.bytes, files: p.files.slice(0, 200).map((f) => ({ name: f.name, size: f.size })), left: p.left.slice(0, 500), leftCount: p.left.length };
}

// The program inside the exe. It only unpacks into a new folder beside itself and runs nothing.
export const STUB = `using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;

static class Unpack {
  [STAThread]
  static int Main(string[] args) {
    bool quiet = Array.IndexOf(args, "/quiet") >= 0;
    try {
      string exe = Assembly.GetExecutingAssembly().Location;
      string stem = Path.Combine(Path.GetDirectoryName(exe), Path.GetFileNameWithoutExtension(exe));
      string target = stem;
      for (int n = 1; Directory.Exists(target) || File.Exists(target); n++) target = stem + " (" + n + ")";
      string root = Path.GetFullPath(target) + Path.DirectorySeparatorChar;
      using (var zip = new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("payload"))) {
        Directory.CreateDirectory(root);
        foreach (var entry in zip.Entries) {
          string to = Path.GetFullPath(Path.Combine(root, entry.FullName));
          if (!to.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException(entry.FullName);
          Directory.CreateDirectory(Path.GetDirectoryName(to));
          entry.ExtractToFile(to);
        }
      }
      if (!quiet) MessageBox.Show("Unpacked to " + target + "\\n\\u5df2\\u7d93\\u89e3\\u958b\\u53bb " + target, "Quick pack");
      return 0;
    } catch (Exception e) {
      if (!quiet) MessageBox.Show(e.Message, "Quick pack", MessageBoxButtons.OK, MessageBoxIcon.Error);
      return 1;
    }
  }
}
`;

export const compiler = (env) => join(env.SystemRoot || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');

/** Writes the pack beside the folder. It never replaces a file and never changes the originals. */
export async function pack(run, env, folder, kind) {
  if (kind !== 'zip' && kind !== 'exe') throw problem('Choose zip or exe.', '揀 zip 或者 exe。');
  const p = await plan(folder);
  if (!p.files.length) throw problem('There is no file to pack.', '冇檔案可以打包。');
  const target = await freeName(p.root, `.${kind}`);
  const done = { target, count: p.files.length, leftCount: p.left.length };
  if (kind === 'zip') {
    try { await writeZip(target, p.files); } catch (e) { if (e.code !== 'EEXIST') await rm(target, { force: true }); throw e; }
    return done;
  }
  const work = await mkdtemp(join(tmpdir(), 'mr-pack-'));
  try {
    const [zip, source, exe] = ['payload.zip', 'unpack.cs', 'pack.exe'].map((n) => join(work, n));
    await writeZip(zip, p.files);
    await writeFile(source, STUB);
    const r = await run(compiler(env), ['/nologo', '/target:winexe', `/out:${exe}`, `/resource:${zip},payload`, '/reference:System.IO.Compression.dll', '/reference:System.IO.Compression.FileSystem.dll', '/reference:System.Windows.Forms.dll', source], { timeoutMs: 10 * 60_000 });
    if (!r.ok) throw problem('The Windows C# compiler could not make the exe. Choose zip instead.', 'Windows 嘅 C# 編譯器整唔到個 exe，改揀 zip 啦。');
    await copyFile(exe, target, constants.COPYFILE_EXCL);
    return done;
  } finally { await rm(work, { recursive: true, force: true }); }
}
