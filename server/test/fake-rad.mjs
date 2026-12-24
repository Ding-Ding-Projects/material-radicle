// A stand-in for the rad command line tool, for tests that cannot start a real node. Git runs
// for real. Repositories "on Radicle" are bare repositories in one folder, and a fetch refuses a
// repository whose pack is bigger than the fetch limit, the way a node does with
// limits.fetchPackReceive. The live test (scripts/live-test.mjs) runs the same code against two
// real nodes.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { run as realRun } from '../src/git.mjs';

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const rid = () => `rad:z${Array.from(randomBytes(28), (b) => B58[b % 58]).join('')}`;

export function fakeRad(storage, { limit = Infinity, failOn } = {}) {
  mkdirSync(storage, { recursive: true });
  const calls = [];
  const ok = (output = '') => ({ ok: true, output });
  const no = (error) => ({ ok: false, output: '', error });
  const packSize = (bare) => {
    const r = spawnSync('git', ['pack-objects', '--all', '--stdout', '-q'], { cwd: bare, input: '', maxBuffer: 2 ** 31 - 1 });
    return r.stdout.length;
  };
  const run = async (cmd, args, cwd, input, timeout) => {
    if (cmd !== (process.env.RAD_BIN ?? 'rad')) return realRun(cmd, args, cwd, input, timeout);
    calls.push(args);
    if (failOn?.(args, calls)) return no('the node is not answering (simulated)');
    const [sub, ...rest] = args;
    if (sub === 'init') {
      const id = rid();
      const bare = join(storage, id.slice(4));
      const r = spawnSync('git', ['clone', '-q', '--bare', cwd, bare]);
      if (r.status) return no(String(r.stderr));
      spawnSync('git', ['remote', 'add', 'rad', bare], { cwd });
      writeFileSync(join(cwd, '.git', 'fake-rid'), id);
      const visibility = rest.includes('--private') ? 'private' : 'public';
      writeFileSync(join(bare, 'fake-meta.json'), JSON.stringify({ visibility, allow: [] }));
      return ok(`Repository ${id} created.`);
    }
    if (sub === '.') return existsSync(join(cwd, '.git', 'fake-rid')) ? ok(readFileSync(join(cwd, '.git', 'fake-rid'), 'utf8')) : no('not a radicle repository');
    if (sub === 'id' && rest[0] === 'update') {
      const id = rest[rest.indexOf('--repo') + 1];
      const meta = join(storage, id.slice(4), 'fake-meta.json');
      const m = JSON.parse(readFileSync(meta, 'utf8'));
      m.allow.push(rest[rest.indexOf('--allow') + 1]);
      writeFileSync(meta, JSON.stringify(m));
      return ok();
    }
    if (sub === 'sync') return ok('Synced with 0 seeds');
    if (sub === 'clone') {
      const [id, name] = rest;
      const bare = join(storage, String(id).slice(4));
      if (!existsSync(bare)) return no(`repository ${id} was not found`);
      const size = packSize(bare);
      if (size > limit) return no(`fetch refused: pack of ${size} bytes is over the limit of ${limit}`);
      const r = spawnSync('git', ['clone', '-q', bare, name], { cwd });
      return r.status ? no(String(r.stderr)) : ok(`Cloned ${id}`);
    }
    return no(`fake rad does not know ${args.join(' ')}`);
  };
  return { run, calls, storage, packSize };
}
