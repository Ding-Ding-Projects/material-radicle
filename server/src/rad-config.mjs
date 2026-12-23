// Changes one value in the Radicle configuration file. The rad command that did this is obsolete
// and refuses to run, so the host edits config.json itself, asks rad to read the result back, and
// restores the old file when rad does not accept it.
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const KEY = /^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*){0,7}$/;
const UNSAFE = new Set(['constructor', 'prototype']);
const no = (error) => ({ ok: false, output: '', error });

/** Returns a copy of `config` with `key` (dotted) set, or null when the path runs through a non-object. */
export function setKey(config, key, value) {
  const next = structuredClone(config);
  const parts = key.split('.');
  let at = next;
  for (const p of parts.slice(0, -1)) {
    if (!Object.hasOwn(at, p)) at[p] = {};
    at = at[p];
    if (typeof at !== 'object' || at === null || Array.isArray(at)) return null;
  }
  at[parts.at(-1)] = value;
  return next;
}

export async function configSet(op, rad, home = process.env.RAD_HOME ?? join(homedir(), '.radicle')) {
  if (typeof op.key !== 'string' || !KEY.test(op.key) || op.key.split('.').some((p) => UNSAFE.has(p))) return no('That is not a configuration key.');
  if (typeof op.value !== 'string' || op.value.length > 10_000) return no('That value is too long.');
  let value;
  try { value = JSON.parse(op.value); } catch { return no('The value is not valid JSON. Put text in double quotes.'); }
  const file = join(home, 'config.json');
  let before;
  let next;
  try { before = await readFile(file, 'utf8'); next = setKey(JSON.parse(before), op.key, value); }
  catch { return no('The Radicle configuration file could not be read.'); }
  if (!next) return no('That key is inside a value that is not a group.');
  const replace = async (text) => {
    const temp = `${file}.${process.pid}.new`;
    try { await writeFile(temp, text, { mode: 0o600 }); await rename(temp, file); }
    catch (e) { await rm(temp, { force: true }); throw e; }
  };
  try { await replace(`${JSON.stringify(next, null, 2)}\n`); }
  catch { return no('The Radicle configuration file could not be written.'); }
  const check = await rad(['config']);
  if (check.ok) return { ok: true, output: `${op.key} saved.` };
  await replace(before);
  return no(`Radicle did not accept that value, so nothing was changed: ${check.error ?? check.output}`);
}
