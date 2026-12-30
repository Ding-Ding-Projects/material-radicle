// The only doors between the page and the main process. Every argument is checked here.
import { stat } from 'node:fs/promises';
import { basename, isAbsolute } from 'node:path';

const fail = (text) => { throw new Error(text); };
const id = (v) => (typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v) ? v : fail('Invalid identifier.'));
const word = (v) => (typeof v === 'string' && /^[A-Za-z][A-Za-z0-9]{0,40}$/.test(v) ? v : fail('Invalid name.'));
const text = (v, max = 5000) => (typeof v === 'string' && v.length <= max ? v : fail('Invalid text.'));
const plain = (v) => {
  if (v === undefined) return {};
  if (!v || typeof v !== 'object' || Array.isArray(v) || JSON.stringify(v).length > 50_000) fail('Invalid values.');
  return v;
};

export function webUrl(v) {
  let url;
  try { url = new URL(text(v, 2000)); } catch { fail('Not a web address.'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') fail('Only http and https addresses can be opened.');
  return url.toString();
}

export function createHandlers({ engine, settings, source, info, shell }) {
  return {
    info: () => ({ ...info, source: source.info() }),
    targets: () => engine.detectAll(),
    fields: (target, values) => engine.fields(id(target), plain(values)),
    preview: (target, values) => engine.preview(id(target), plain(values)),
    call: (target, name, args) => engine.call(id(target), word(name), plain(args)),
    plan: (target, values) => engine.plan(id(target), plain(values)),
    deploy: (planId) => ({ jobId: engine.deploy(id(planId)).jobId }),
    cancel: (jobId) => engine.cancel(id(jobId)),
    answer: (confirmId, yes) => engine.answer(id(confirmId), yes === true),
    instances: () => engine.instances(),
    health: (instance) => engine.health(id(instance)),
    removal: (instance) => engine.removal(id(instance)),
    action: (instance, name, options) => {
      const clean = plain(options);
      // Deleting data needs the instance's name typed again. The page locks the button; this checks it.
      if (name === 'remove' && clean.deleteData === true) {
        const item = engine.instances().find((i) => i.id === instance);
        if (!item || clean.confirmName !== item.name) fail('Type the name of the instance to delete its data.');
      }
      return { jobId: engine.action(id(instance), word(name), clean).jobId };
    },
    settingsGet: () => ({ ...settings.get(), fromFile: settings.fromFile?.() ?? [], defaults: settings.defaults?.() ?? {} }),
    settingsSet: (patch) => settings.set(plain(patch)),
    pick: (kind) => shell.pick(kind === 'folder' ? 'folder' : 'file'),
    // What was dropped on a path box: whether it is there, and whether it is a folder. Nothing of it is read.
    pathInfo: async (path) => {
      const at = text(path, 4000);
      if (!isAbsolute(at)) return { exists: false };
      try { return { exists: true, directory: (await stat(at)).isDirectory(), name: basename(at) }; } catch { return { exists: false }; }
    },
    open: (url) => shell.openExternal(webUrl(url)),
    copy: (value) => shell.copy(text(value, 100_000)),
    chrome: (colors) => {
      const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v) ? v : fail('Invalid colour.'));
      const clean = { color: hex(colors?.color), symbolColor: hex(colors?.symbolColor) };
      shell.chrome?.(clean);
    },
    verifySource: async () => {
      try {
        const { commit, sha256 } = await source.verify();
        return { ok: true, commit, sha256 };
      } catch (error) {
        return { ok: false, message: error.text ?? error.message };
      }
    },
  };
}
