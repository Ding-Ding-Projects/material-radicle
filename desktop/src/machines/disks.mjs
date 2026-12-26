// Virtual disk files. Reading headers and making a growing VHD need no special permission;
// attaching a VHD or VHDX does, so that goes through the normal Windows prompt.
import { open, readdir, stat, statfs, unlink } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { extname, isAbsolute, join, resolve } from 'node:path';
import { problem } from './problem.mjs';

export const KINDS = ['.vhd', '.vhdx', '.iso'];
export const MAX_GB = 2040;
const GB = 1024 ** 3;
const BLOCK = 2 * 1024 * 1024;
/** Found by its full path, never through PATH, so another program of that name is never run. */
export const POWERSHELL_EXE = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

async function read(handle, position, length) {
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await handle.read(buffer, 0, length, position);
  return buffer.subarray(0, bytesRead);
}

const guid = (b) => [b.readUInt32LE(0).toString(16).padStart(8, '0'), b.readUInt16LE(4).toString(16).padStart(4, '0'), b.readUInt16LE(6).toString(16).padStart(4, '0'), b.subarray(8, 10).toString('hex'), b.subarray(10, 16).toString('hex')].join('-');

async function vhd(handle, fileSize) {
  if (fileSize < 512) return null;
  const f = await read(handle, fileSize - 512, 512);
  if (f.toString('latin1', 0, 8) !== 'conectix') return null;
  const type = f.readUInt32BE(60);
  return { kind: 'VHD', size: Number(f.readBigUInt64BE(48)), grows: type !== 2, child: type === 4 };
}

async function vhdx(handle) {
  if ((await read(handle, 0, 8)).toString('latin1') !== 'vhdxfile') return null;
  const found = { kind: 'VHDX', size: undefined, grows: undefined, child: false };
  const regions = await read(handle, 0x30000, 64 * 1024);
  if (regions.toString('latin1', 0, 4) !== 'regi') return found;
  for (let i = 0; i < Math.min(regions.readUInt32LE(8), 2047); i++) {
    const at = 16 + i * 32;
    if (guid(regions.subarray(at, at + 16)) !== '8b7ca206-4790-4b9a-b8fe-575f050f886e') continue;
    const base = Number(regions.readBigUInt64LE(at + 16));
    const table = await read(handle, base, 64 * 1024);
    if (table.toString('latin1', 0, 8) !== 'metadata') break;
    for (let n = 0; n < Math.min(table.readUInt16LE(10), 2047); n++) {
      const entry = 32 + n * 32;
      const id = guid(table.subarray(entry, entry + 16));
      const value = base + table.readUInt32LE(entry + 16);
      if (id === '2fa54224-cd1b-4876-b211-5dbed83bf4b8') found.size = Number((await read(handle, value, 8)).readBigUInt64LE(0));
      if (id === 'caa16737-fa36-4d43-b3b6-33f0aa44e76b') {
        const flags = (await read(handle, value, 8)).readUInt32LE(4);
        found.grows = !(flags & 1);
        found.child = !!(flags & 2);
      }
    }
  }
  return found;
}

/**
 * A full path to an ordinary file or folder. A relative path would mean something else to the
 * elevated process, and device paths such as \\.\PhysicalDrive0 are never touched here.
 */
export function fullPath(path) {
  if (typeof path !== 'string' || !isAbsolute(path) || /^[\\/]{2}[.?]([\\/]|$)/.test(path) || path.slice(2).includes(':'))
    throw problem('Choose a full folder or file path.', '要揀完整嘅資料夾或者檔案路徑。');
  return resolve(path);
}

/** What one image file is, from its own header. Unknown content is reported, not guessed. */
export async function inspect(path) {
  fullPath(path);
  const info = await stat(path);
  if (!info.isFile()) throw problem('That is not a file.', '呢個唔係檔案。');
  const ext = extname(path).toLowerCase();
  if (!KINDS.includes(ext)) throw problem('Only VHD, VHDX and ISO files are read here.', '呢度淨係讀 VHD、VHDX 同 ISO 檔。');
  const handle = await open(path, 'r');
  try {
    // A cut-off or damaged header can point anywhere; that file is simply unknown.
    let got = null;
    try {
      got = ext === '.vhd' ? await vhd(handle, info.size)
        : ext === '.vhdx' ? await vhdx(handle)
        : (await read(handle, 0x8001, 5)).toString('latin1') === 'CD001' ? { kind: 'ISO', size: info.size, grows: false, child: false } : null;
    } catch { /* unknown */ }
    return { path, onDisk: info.size, ...(got ?? { kind: 'unknown' }) };
  } finally { await handle.close(); }
}

/** The image files directly inside a folder. */
export async function listFolder(folder) {
  const root = fullPath(folder);
  const names = (await readdir(root, { withFileTypes: true })).filter((e) => e.isFile() && KINDS.includes(extname(e.name).toLowerCase())).slice(0, 500);
  const out = [];
  for (const e of names) {
    const path = join(root, e.name);
    try { out.push(await inspect(path)); } catch { out.push({ path, kind: 'unknown', onDisk: 0 }); }
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

const sum = (b) => ~b.reduce((n, x) => n + x, 0) >>> 0;

function geometry(bytes) {
  const sectors = Math.min(Math.floor(bytes / 512), 65535 * 16 * 255);
  let perTrack, heads, cylinderHeads;
  if (sectors >= 65535 * 16 * 63) { perTrack = 255; heads = 16; cylinderHeads = Math.floor(sectors / perTrack); }
  else {
    perTrack = 17;
    cylinderHeads = Math.floor(sectors / perTrack);
    heads = Math.max(4, Math.floor((cylinderHeads + 1023) / 1024));
    if (cylinderHeads >= heads * 1024 || heads > 16) { perTrack = 31; heads = 16; cylinderHeads = Math.floor(sectors / perTrack); }
    if (cylinderHeads >= heads * 1024) { perTrack = 63; heads = 16; cylinderHeads = Math.floor(sectors / perTrack); }
  }
  return { cylinders: Math.floor(cylinderHeads / heads), heads, perTrack };
}

/** Windows' own folders, where this app never makes or changes a file, even with permission. */
export function systemFolder(path, env = process.env) {
  const p = resolve(path).toLowerCase().replace(/[\\/]+$/, '');
  const roots = [env.SystemRoot, env.windir, env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432, env.ProgramData, 'C:\\Windows', 'C:\\Program Files', 'C:\\Program Files (x86)', 'C:\\ProgramData']
    .filter(Boolean).map((r) => resolve(r).toLowerCase().replace(/[\\/]+$/, ''));
  return roots.some((r) => p === r || p.startsWith(`${r}\\`) || p.startsWith(`${r}/`));
}

/** Refuses when the folder's drive has less than `bytes` free, with 2 GB left over for Windows. */
export async function needRoom(folder, bytes) {
  let s;
  try { s = await statfs(folder); } catch { return; }
  const free = Number(s.bavail) * Number(s.bsize);
  if (free < bytes + 2 * GB) {
    const gb = (n) => (n / GB).toFixed(1);
    throw problem(`That drive has ${gb(free)} GB free, and this needs about ${gb(bytes)} GB plus 2 GB left for Windows.`, `嗰個磁碟得 ${gb(free)} GB 空位，呢個要大約 ${gb(bytes)} GB，再留 2 GB 畀 Windows。`);
  }
}

/** A new file in a folder, from a plain name: no other folder, no hidden file stream, no Windows device name. */
export function newPath(folder, name, ext) {
  const root = fullPath(folder);
  if (systemFolder(root)) throw problem('Choose a folder of your own. Windows folders and Program Files are left alone.', '揀你自己嘅資料夾。Windows 同 Program Files 資料夾唔會郁。');
  const typed = typeof name === 'string' ? name.trim() : '';
  const stem = typed.toLowerCase().endsWith(ext) ? typed.slice(0, -ext.length) : typed;
  if (!stem || stem.length > 200 || /[\\/:*?"<>|\x00-\x1f]/.test(stem) || /[. ]$/.test(stem) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem))
    throw problem('Use a plain file name, without \\ / : * ? " < > |.', '檔名要簡單，唔好有 \\ / : * ? " < > |。');
  return join(root, `${stem}${ext}`);
}

/** Writes a new, empty, growing VHD. It never replaces a file that is already there. */
export async function createVhd(folder, name, gigabytes) {
  const path = newPath(folder, name, '.vhd');
  if (!Number.isInteger(gigabytes) || gigabytes < 1 || gigabytes > MAX_GB) throw problem(`A VHD holds 1 to ${MAX_GB} GB, in whole numbers.`, `VHD 容量係 1 至 ${MAX_GB} GB，要整數。`);
  const size = gigabytes * GB;

  const footer = Buffer.alloc(512);
  footer.write('conectix', 0, 'latin1');
  footer.writeUInt32BE(2, 8);
  footer.writeUInt32BE(0x00010000, 12);
  footer.writeBigUInt64BE(512n, 16);
  footer.writeUInt32BE(Math.floor(Date.now() / 1000 - 946684800), 24);
  footer.write('mrad', 28, 'latin1');
  footer.writeUInt32BE(0x00010000, 32);
  footer.write('Wi2k', 36, 'latin1');
  footer.writeBigUInt64BE(BigInt(size), 40);
  footer.writeBigUInt64BE(BigInt(size), 48);
  const g = geometry(size);
  footer.writeUInt16BE(g.cylinders, 56);
  footer.writeUInt8(g.heads, 58);
  footer.writeUInt8(g.perTrack, 59);
  footer.writeUInt32BE(3, 60);
  randomBytes(16).copy(footer, 68);
  footer.writeUInt32BE(sum(footer), 64);

  const entries = size / BLOCK;
  const header = Buffer.alloc(1024);
  header.write('cxsparse', 0, 'latin1');
  header.writeBigUInt64BE(0xffffffffffffffffn, 8);
  header.writeBigUInt64BE(1536n, 16);
  header.writeUInt32BE(0x00010000, 24);
  header.writeUInt32BE(entries, 28);
  header.writeUInt32BE(BLOCK, 32);
  header.writeUInt32BE(sum(header), 36);

  const table = Buffer.alloc(Math.ceil((entries * 4) / 512) * 512, 0xff);
  const handle = await open(path, 'wx');
  try {
    await handle.writeFile(Buffer.concat([footer, header, table, footer]));
    await handle.sync();
    await handle.close();
  } catch (e) {
    // Only the file this call just made: half a disk would look like a real one.
    await handle.close().catch(() => {});
    await unlink(path).catch(() => {});
    throw e;
  }
  return inspect(path);
}

export const quoted = (text) => `'${text.replace(/['‘’‚‛]/g, '$&$&')}'`;
const encoded = (script) => Buffer.from(script, 'utf16le').toString('base64');
const POWERSHELL = ['-NoProfile', '-NonInteractive', '-EncodedCommand'];

/** Runs a script through the normal Windows permission prompt, and waits for it. */
const prompted = (inner) => `$ErrorActionPreference='Stop'; $p = Start-Process (Join-Path $env:SystemRoot 'System32\\WindowsPowerShell\\v1.0\\powershell.exe') -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList '-NoProfile','-NonInteractive','-EncodedCommand','${encoded(inner)}'; exit $p.ExitCode`;
export const elevatedPowershell = (run, inner, timeoutMs) => run(POWERSHELL_EXE, [...POWERSHELL, encoded(prompted(inner))], { timeoutMs });

/** The exact command for attaching or detaching. `elevated` ones open the Windows prompt. */
export function attachCommand(path, attach) {
  const elevated = extname(path).toLowerCase() !== '.iso';
  const inner = `$ErrorActionPreference='Stop'; ${attach ? 'Mount-DiskImage' : 'Dismount-DiskImage'} -ImagePath ${quoted(path)} | Out-Null`;
  const script = elevated ? prompted(inner) : inner;
  return { elevated, file: POWERSHELL_EXE, args: [...POWERSHELL, encoded(script)], shown: inner };
}

/** Attaches or detaches, then asks Windows what is true now instead of trusting the exit code. */
export async function setAttached(run, path, attach) {
  const image = await inspect(path);
  if (image.kind === 'unknown') throw problem('This file does not read as a disk image.', '呢個檔案讀落唔似磁碟映像。');
  const command = attachCommand(path, attach);
  const done = await run(command.file, command.args, { timeoutMs: 10 * 60_000 });
  const now = await attached(run, path);
  if (now === attach) return { ok: true, attached: now };
  const [error, errorZh] = command.elevated && !done.ok
    ? ['Windows did not allow it, or it failed. Nothing is reported as changed.', 'Windows 唔批，或者做唔成。當冇改過任何嘢。']
    : ['Windows did not report the change.', 'Windows 冇話有改到。'];
  return { ok: false, attached: now, error, errorZh };
}

export async function attached(run, path) {
  const r = await run(POWERSHELL_EXE, [...POWERSHELL, encoded(`(Get-DiskImage -ImagePath ${quoted(path)}).Attached`)], { timeoutMs: 60_000 });
  const text = r.output.trim().toLowerCase();
  return r.ok && (text === 'true' || text === 'false') ? text === 'true' : null;
}
