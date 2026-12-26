// Plugins for Paper and mods for Fabric, from Modrinth. Only a version that lists this server's game
// version and loader is installed, and each file is kept only when its SHA-512 matches.
import { readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { get, keep, bytesOf } from './catalogue.mjs';
import { refuse } from './say.mjs';

const API = 'https://api.modrinth.com/v2';
const PROJECT = /^[A-Za-z0-9_-]{2,64}$/;
const FILE = /^[A-Za-z0-9_+()[\]!'][A-Za-z0-9 ._+()[\]!'-]{0,150}\.jar$/;
const MOST = 20; // an add-on and everything it cannot run without

const KIND = {
  paper: { folder: 'plugins', loaders: ['paper', 'spigot', 'bukkit'], type: 'plugin' },
  fabric: { folder: 'mods', loaders: ['fabric'], type: 'mod' },
};
export const kindOf = (server) => KIND[server.kind] ?? refuse('A Vanilla server takes no add-ons. Make a Paper or Fabric server for those.', 'Vanilla 伺服器唔收附加元件。要就整個 Paper 或者 Fabric 伺服器。');

const q = (value) => encodeURIComponent(JSON.stringify(value));
const json = async (fetcher, address) => JSON.parse((await bytesOf(await get(fetcher, address), 32 * 1024 * 1024)).toString('utf8'));

export async function search(server, query, fetcher) {
  const k = kindOf(server);
  const facets = [k.loaders.map((l) => `categories:${l}`), [`versions:${server.version}`], [`project_type:${k.type}`], ...(k.type === 'mod' ? [['server_side:required', 'server_side:optional']] : [])];
  const found = await json(fetcher, `${API}/search?limit=20&query=${encodeURIComponent(String(query ?? '').slice(0, 100))}&facets=${q(facets)}`);
  return found.hits.map((h) => ({ project: h.project_id, title: h.title, about: h.description, downloads: h.downloads }));
}

const record = async (dir) => { try { return JSON.parse(await readFile(join(dir, 'addons.json'), 'utf8')); } catch { return []; } };
const remember = async (dir, all) => { await writeFile(join(dir, 'addons.json.tmp'), JSON.stringify(all, null, 1)); await rename(join(dir, 'addons.json.tmp'), join(dir, 'addons.json')); };

/** The jar files on the server, with what this app knows about the ones it installed. */
export async function list(server, dir) {
  const k = kindOf(server);
  const folder = join(dir, 'files', k.folder);
  const known = await record(dir);
  const out = [];
  for (const name of await readdir(folder).catch(() => [])) {
    const on = name.endsWith('.jar');
    if (!on && !name.endsWith('.jar.disabled')) continue;
    const file = on ? name : name.slice(0, -'.disabled'.length);
    const info = known.find((a) => a.file === file);
    out.push({ file, on, title: info?.title ?? file, version: info?.version, project: info?.project, bytes: (await stat(join(folder, name))).size });
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

/** The newest version that fits, a release before a test build. */
async function fitting(server, project, fetcher) {
  const k = kindOf(server);
  if (!PROJECT.test(project ?? '')) refuse('There is no such add-on.', '冇呢個附加元件。');
  const all = await json(fetcher, `${API}/project/${project}/version?loaders=${q(k.loaders)}&game_versions=${q([server.version])}`);
  const fits = all.filter((v) => v.game_versions.includes(server.version) && v.loaders.some((l) => k.loaders.includes(l)));
  const version = fits.find((v) => v.version_type === 'release') ?? fits[0];
  const file = version?.files.find((f) => f.primary) ?? version?.files[0];
  if (!file) refuse(`Nothing from this add-on fits ${server.version}.`, `呢個附加元件冇版本啱 ${server.version}。`);
  if (!FILE.test(file.filename) || !/^[0-9a-f]{128}$/.test(file.hashes?.sha512 ?? '')) refuse('Modrinth describes that file in a way this app will not take.', 'Modrinth 講嗰個檔嘅方式，呢個程式唔收。');
  return { version, file };
}

/**
 * Finds the add-on and what it requires, then gives the step that downloads and puts them in. Each
 * file lands only after its checksum matched, and nothing is moved until all of them have.
 */
export async function plan(server, dir, project, fetcher) {
  const k = kindOf(server);
  const wanted = [project];
  const found = [];
  const have = await list(server, dir);
  for (let i = 0; i < wanted.length; i++) {
    if (i >= MOST) refuse('This add-on needs too many others to install in one go.', '呢個附加元件要太多其他嘢，一次裝唔晒。');
    const { version, file } = await fitting(server, wanted[i], fetcher);
    const info = await json(fetcher, `${API}/project/${wanted[i]}`);
    found.push({ project: info.id, title: info.title, version: version.version_number, file: file.filename, url: file.url, size: file.size, sum: file.hashes.sha512 });
    for (const d of version.dependencies ?? []) {
      // What is already on the server is left as it is.
      if (d.dependency_type === 'required' && d.project_id && !wanted.includes(d.project_id) && !have.some((a) => a.project === d.project_id)) wanted.push(d.project_id);
    }
  }
  return async () => {
    const folder = join(dir, 'files', k.folder);
    const fetched = [];
    try {
      for (const a of found) {
        const path = join(folder, `${a.file}.new`);
        fetched.push(path);
        await keep(fetcher, { url: a.url, size: a.size, algorithm: 'sha512', sum: a.sum }, path);
      }
      let known = await record(dir);
      for (const [i, a] of found.entries()) {
        for (const old of known.filter((x) => x.project === a.project)) await erase(folder, old.file);
        await erase(folder, a.file);
        await rename(fetched[i], join(folder, a.file));
        known = [...known.filter((x) => x.project !== a.project && x.file !== a.file), { project: a.project, title: a.title, version: a.version, file: a.file }];
      }
      await remember(dir, known);
    } finally { for (const path of fetched) await rm(path, { force: true }); }
    return found.map((a) => a.title);
  };
}

const erase = async (folder, file) => { for (const name of [file, `${file}.disabled`]) await rm(join(folder, name), { force: true }); };

async function installed(server, dir, file) {
  const found = (await list(server, dir)).find((a) => a.file === file);
  return found ?? refuse('There is no such add-on on this server.', '呢個伺服器冇呢個附加元件。');
}

export async function turn(server, dir, file, on) {
  const a = await installed(server, dir, file);
  const path = join(dir, 'files', kindOf(server).folder, a.file);
  return async () => { if (a.on !== on) await rename(a.on ? path : `${path}.disabled`, on ? path : `${path}.disabled`); };
}

export async function remove(server, dir, file) {
  const a = await installed(server, dir, file);
  return async () => {
    await erase(join(dir, 'files', kindOf(server).folder), a.file);
    await remember(dir, (await record(dir)).filter((x) => x.file !== a.file));
  };
}
