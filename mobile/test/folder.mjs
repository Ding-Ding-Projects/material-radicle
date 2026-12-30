// A folder on this computer in the place of the phone's disk. `failAt` makes the app "die" at one
// step: that step is left half done and everything after it throws, as when a phone kills an app.
import { closeSync, fsyncSync, mkdtempSync, openSync, readFileSync, readdirSync, readSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function folder(dir = mkdtempSync(join(tmpdir(), 'mr-storage-'))) {
  const self = { dir, steps: 0, failAt: Infinity, dead: false, room: Infinity };
  const at = (n) => join(dir, n);
  const step = (half) => {
    if (self.dead) throw new Error('the app was stopped');
    if (++self.steps === self.failAt) { self.dead = true; half?.(); throw new Error('the app was stopped'); }
  };
  self.disk = {
    async list() { return readdirSync(dir).map((name) => ({ name, size: statSync(at(name)).size })); },
    async read(name, offset, length) { const fd = openSync(at(name), 'r'); try { const b = Buffer.alloc(length); const n = readSync(fd, b, 0, length, offset); return new Uint8Array(b.subarray(0, n)); } finally { closeSync(fd); } },
    async create(name) {
      step();
      const fd = openSync(at(name), 'w');
      let open = true;
      return {
        async append(d) { step(() => writeSync(fd, d.subarray(0, d.length >> 1))); writeSync(fd, d); },
        async close() { step(); fsyncSync(fd); closeSync(fd); open = false; },
        async abort() { if (self.dead) return; if (open) closeSync(fd); rmSync(at(name), { force: true }); },
      };
    },
    async rename(a, b) { step(); renameSync(at(a), at(b)); },
    async remove(n) { step(); rmSync(at(n), { force: true }); },
    async free() { return self.room; },
  };
  self.names = () => readdirSync(dir).sort();
  self.get = (n) => readFileSync(at(n));
  self.put = (n, b) => writeFileSync(at(n), b);
  return self;
}
export function keyStore() {
  const s = { value: null, guarded: false, refuse: false, saves: [] };
  s.api = { async save(v, g) { s.value = v; s.guarded = g; s.saves.push(v); }, async load() { return s.refuse ? null : s.value; }, async remove() { s.value = null; }, async state() { return s.value ? (s.guarded ? 'guarded' : 'open') : 'none'; } };
  return s;
}
export const memory = () => { const parts = []; return { parts, append: async (d) => { parts.push(d.slice()); }, bytes: () => new Uint8Array(Buffer.concat(parts)) }; };
export const source = (b) => ({ size: b.length, read: async (o, n) => b.slice(o, o + n) });
export const read = async (it) => { const p = []; for await (const x of it) p.push(x); return Buffer.concat(p); };
