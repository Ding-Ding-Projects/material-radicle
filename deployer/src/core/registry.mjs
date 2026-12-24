// The list of instances this app created. The app never manages anything that is not in it.
import { randomBytes } from 'node:crypto';
import { readJson, writeJson } from './jsonfile.mjs';

const SECRET_KEY = /(password|passphrase|secret|token|private.?key|credential)/i;

export const newId = () => randomBytes(5).toString('hex');

function assertNoSecrets(value, path = 'record') {
  if (!value || typeof value !== 'object') return;
  for (const [key, inner] of Object.entries(value)) {
    if (SECRET_KEY.test(key)) throw new Error(`${path}.${key} looks like a secret and cannot be stored in the instance list.`);
    assertNoSecrets(inner, `${path}.${key}`);
  }
}

export function createRegistry(file) {
  const load = () => readJson(file, { version: 1, instances: [] });
  const save = (instances) => writeJson(file, { version: 1, instances });
  return {
    list: () => load().instances,
    get: (id) => load().instances.find((r) => r.id === id),
    add(record) {
      assertNoSecrets(record);
      const all = load().instances;
      const full = { ...record, id: record.id ?? newId(), createdAt: record.createdAt ?? new Date().toISOString() };
      if (!full.target) throw new Error('A record needs its target id.');
      const index = all.findIndex((r) => r.id === full.id);
      if (index >= 0) all[index] = { ...all[index], ...full, createdAt: all[index].createdAt };
      else all.push(full);
      save(all);
      return full;
    },
    update(id, patch) {
      assertNoSecrets(patch);
      const all = load().instances;
      const index = all.findIndex((r) => r.id === id);
      if (index < 0) throw new Error('That instance is not in the list.');
      all[index] = { ...all[index], ...patch, id };
      save(all);
      return all[index];
    },
    remove(id) {
      save(load().instances.filter((r) => r.id !== id));
    },
  };
}
