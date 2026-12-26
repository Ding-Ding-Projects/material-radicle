// Fixed size disks, growing, converting and compacting, through the Windows diskpart tool and its
// permission prompt. Every change is made on a new file, so the original is left as it was.
import { constants, copyFile, lstat, unlink } from 'node:fs/promises';
import { dirname, extname } from 'node:path';
import { attached, elevatedPowershell, fullPath, inspect, needRoom, newPath, quoted } from './disks.mjs';
import { problem } from './problem.mjs';

const GB = 1024 ** 3;
export const MAX_GB = { '.vhd': 2040, '.vhdx': 65536 };

/** A path inside a diskpart script. A quote or line break there would start another command. */
function scripted(path) {
  if (/["\x00-\x1f]/.test(path)) throw problem('That path has a character diskpart cannot take.', '呢個路徑有 diskpart 食唔落嘅字元。');
  return `"${path}"`;
}

/**
 * The PowerShell that runs inside the prompt. The diskpart script is written there, into the
 * Windows temporary folder, so an ordinary program cannot swap it before it runs.
 */
export function diskpartScript(lines, mounted) {
  return `$ErrorActionPreference='Stop'; $f = Join-Path $env:SystemRoot ('Temp\\mr-' + [guid]::NewGuid() + '.txt'); `
    + `Set-Content -LiteralPath $f -Encoding Unicode -Value @(${lines.map(quoted).join(',')}); `
    + `try { & (Join-Path $env:SystemRoot 'System32\\diskpart.exe') /s $f | Out-Null; $code = $LASTEXITCODE } finally { Remove-Item -LiteralPath $f -Force`
    + (mounted ? `; Dismount-DiskImage -ImagePath ${quoted(mounted)} -ErrorAction SilentlyContinue | Out-Null` : '')
    + ` }; exit $code`;
}

const there = async (path) => !!(await lstat(path).catch((e) => { if (e.code === 'ENOENT') return null; throw e; }));

/**
 * Makes `target`, which must not exist yet. `make` does the work; `good` checks the file it left.
 * A refusal or a failure removes only that new file.
 */
async function intoNewFile(target, make, good) {
  if (await there(target)) throw problem('A file with that name is already there.', '嗰度已經有個同名檔案。');
  try {
    const done = await make();
    const now = done.ok ? await inspect(target).catch(() => null) : null;
    if (now && good(now)) return now;
    throw problem('Windows did not allow it, or it failed. The original file is as it was.', 'Windows 唔批，或者做唔成。原本個檔案冇改過。');
  } catch (e) {
    await unlink(target).catch(() => {});
    throw e;
  }
}

async function source(run, path) {
  const image = await inspect(path);
  if (image.kind !== 'VHD' && image.kind !== 'VHDX') throw problem('Only a VHD or VHDX that reads properly can be changed.', '淨係讀得清嘅 VHD 或者 VHDX 先改得。');
  if (image.child) throw problem('This disk builds on a parent disk. It is not changed from here.', '呢個磁碟靠母碟，呢度唔郁佢。');
  const now = await attached(run, path);
  if (now !== false) throw problem('Detach the disk first. Windows must say it is not attached.', '要先卸載個磁碟，Windows 要講明冇掛載。');
  return image;
}

const beside = (path, name, ext) => newPath(dirname(fullPath(path)), name, ext);
const run10h = (run, lines, mounted) => elevatedPowershell(run, diskpartScript(lines, mounted), 10 * 60 * 60_000);

/** A new disk of fixed size: the whole room is taken at once. */
export async function createFixed(run, folder, name, gigabytes) {
  const target = newPath(folder, name, '.vhd');
  const file = scripted(target);
  if (!Number.isInteger(gigabytes) || gigabytes < 1 || gigabytes > MAX_GB['.vhd']) throw problem(`A VHD holds 1 to ${MAX_GB['.vhd']} GB, in whole numbers.`, `VHD 容量係 1 至 ${MAX_GB['.vhd']} GB，要整數。`);
  await needRoom(dirname(target), gigabytes * GB);
  return intoNewFile(target, () => run10h(run, [`create vdisk file=${file} maximum=${gigabytes * 1024} type=fixed`]),
    (d) => d.grows === false && d.size === gigabytes * GB);
}

/** A bigger copy. The partitions inside keep their size. */
export async function resize(run, path, name, gigabytes) {
  const image = await source(run, path);
  const ext = extname(path).toLowerCase();
  const target = beside(path, name, ext);
  const file = scripted(target);
  if (!Number.isInteger(gigabytes) || gigabytes > MAX_GB[ext] || !(gigabytes * GB > image.size))
    throw problem(`Choose a whole number of GB, bigger than the disk now and at most ${MAX_GB[ext]}.`, `要整數 GB，大過而家個容量，最多 ${MAX_GB[ext]}。`);
  await needRoom(dirname(target), image.grows === false ? gigabytes * GB : image.onDisk);
  return intoNewFile(target, async () => {
    await copyFile(path, target, constants.COPYFILE_EXCL);
    return run10h(run, [`select vdisk file=${file}`, `expand vdisk maximum=${gigabytes * 1024}`]);
  }, (d) => d.size === gigabytes * GB);
}

/** A copy in the other format or of the other type. */
export async function convert(run, path, name, format, fixed) {
  const image = await source(run, path);
  if (format !== 'vhd' && format !== 'vhdx') throw problem('Choose VHD or VHDX.', '揀 VHD 或者 VHDX。');
  if (format === 'vhd' && image.size > MAX_GB['.vhd'] * GB) throw problem('This disk is too big for a VHD.', '呢個磁碟大過 VHD 裝得落。');
  const target = beside(path, name, `.${format}`);
  const file = scripted(target);
  const from = scripted(fullPath(path));
  await needRoom(dirname(target), fixed ? image.size : image.onDisk);
  return intoNewFile(target, () => run10h(run, [`create vdisk file=${file} source=${from} type=${fixed ? 'fixed' : 'expandable'}`]),
    (d) => d.kind === format.toUpperCase() && (d.grows === undefined || d.grows === !fixed));
}

/** A copy with its unused room given back. */
export async function compact(run, path, name) {
  const image = await source(run, path);
  if (image.grows === false) throw problem('A fixed size disk has nothing to give back.', '固定大小嘅磁碟冇位可以還。');
  const target = beside(path, name, extname(path).toLowerCase());
  const file = scripted(target);
  await needRoom(dirname(target), image.onDisk);
  return intoNewFile(target, async () => {
    await copyFile(path, target, constants.COPYFILE_EXCL);
    return run10h(run, [`select vdisk file=${file}`, 'attach vdisk readonly', 'compact vdisk', 'detach vdisk'], target);
  }, (d) => d.size === image.size);
}
