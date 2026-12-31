import { configSet } from './rad-config.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const result = await configSet({ key: 'node.seedingPolicy.default', value: '"allow"' }, async args => {
  try { await exec('rad', args, { timeout: 15000 }); return { ok: true }; }
  catch { return { ok: false, error: 'Unable to validate the initial seeding setting.' }; }
});
if (!result.ok) throw new Error(result.error);
