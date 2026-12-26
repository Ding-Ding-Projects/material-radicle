// The worlds of one server: folders that hold a level.dat. The Nether and the End that some servers
// keep beside a world (name_nether, name_the_end) travel with it.
import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { SKIP } from './backup.mjs';
import { worldInside } from './settings.mjs';
import * as zip from './zip.mjs';
import { refuse } from './say.mjs';

const BESIDE = ['_nether', '_the_end'];
const TAKEN = new Set(['plugins', 'mods', 'config', 'world_backups']);

export function checkName(name) {
  if (typeof name !== 'string' || !worldInside(name) || name.length > 48 || TAKEN.has(name.toLowerCase()) || BESIDE.some((s) => name.toLowerCase().endsWith(s))) {
    refuse('Give the world a plain name of up to 48 characters. It cannot be logs, cache, plugins, mods or config, or end in _nether or _the_end.', '幫個世界改個普通名，最多 48 個字。唔可以叫 logs、cache、plugins、mods 或者 config，亦唔可以用 _nether 或 _the_end 結尾。');
  }
  return name;
}

const folders = async (files) => (await readdir(files, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory()).map((e) => e.name);

/** A name is free when nothing has it, in any letter case, nor the names that would travel with it. */
async function free(files, name) {
  const have = new Set((await readdir(files).catch(() => [])).map((n) => n.toLowerCase()));
  if ([name, ...BESIDE.map((s) => name + s)].some((n) => have.has(n.toLowerCase()))) refuse(`Something is already called ${name}.`, `已經有嘢叫 ${name}。`);
}

async function measure(dir) {
  let bytes = 0;
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) bytes += await measure(join(dir, e.name));
    else if (e.isFile()) bytes += (await stat(join(dir, e.name))).size;
  }
  return bytes;
}

const parts = (files, name) => [name, ...BESIDE.map((s) => name + s).filter((n) => existsSync(join(files, n)))];

export async function list(files, active) {
  const out = [];
  const all = await folders(files);
  for (const name of all) {
    if (SKIP.has(name) || BESIDE.some((s) => name.endsWith(s) && all.includes(name.slice(0, -s.length)))) continue;
    const level = await stat(join(files, name, 'level.dat')).catch(() => null);
    if (!level) continue;
    let bytes = 0;
    for (const part of parts(files, name)) bytes += await measure(join(files, part));
    out.push({ name, active: name === active, bytes, played: level.mtime.toISOString() });
  }
  return out.sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
}

export function existing(files, name) {
  if (typeof name !== 'string' || !worldInside(name) || !existsSync(join(files, name, 'level.dat'))) refuse('There is no such world.', '冇呢個世界。');
  return name;
}

export async function check(files, from, to) {
  existing(files, from);
  checkName(to);
  await free(files, to);
}

export async function move(files, from, to) {
  await check(files, from, to);
  for (const part of parts(files, from)) await rename(join(files, part), join(files, to + part.slice(from.length)));
}

export async function pack(files, name, target) {
  existing(files, name);
  return zip.pack(files, parts(files, name), target, (n) => n === 'session.lock');
}

/**
 * Unpacks the world in the ZIP into `work` and says which folders to move in. The world is the
 * folder with level.dat nearest the top; everything outside it (and its companions) is left.
 */
export async function open(files, file, name, work) {
  checkName(name);
  await free(files, name);
  const all = await zip.entries(file);
  const roots = all.filter((e) => e.name === 'level.dat' || e.name.endsWith('/level.dat')).map((e) => e.name.slice(0, -'level.dat'.length));
  const depth = Math.min(...roots.map((r) => r.split('/').length));
  let top = roots.filter((r) => r.split('/').length === depth);
  const beside = (r, s) => `${r.slice(0, -1)}${s}/`;
  top = top.filter((r) => !top.some((base) => BESIDE.some((s) => beside(base, s) === r)));
  if (!top.length) refuse('There is no level.dat in that ZIP, so it is not a Java world.', '個 ZIP 冇 level.dat，唔似 Java 版世界。');
  if (top.length > 1) refuse('The ZIP holds more than one world. Send one world at a time.', '個 ZIP 有多過一個世界，逐個傳啦。');
  const [root] = top;
  const moves = [['', root], ...(root ? BESIDE.map((s) => [s, beside(root, s)]) : [])];
  const chosen = [];
  const out = [];
  for (const [suffix, from] of moves) {
    const inside = all.filter((e) => e.name.startsWith(from) && e.name !== from);
    if (!inside.length) continue;
    out.push(name + suffix);
    for (const e of inside) chosen.push({ ...e, name: `${name}${suffix}/${e.name.slice(from.length)}` });
  }
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  await zip.unpack(file, chosen, work);
  return out;
}
