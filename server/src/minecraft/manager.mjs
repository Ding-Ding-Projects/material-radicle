// Java servers on the computer that hosts the app: make one, fetch its file, run it, change its
// settings, look after its players and back it up. Each command is a list of arguments, never a shell.
import { spawn, execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile, rename, rm, stat, open } from 'node:fs/promises';
import { homedir, totalmem } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import * as catalogue from './catalogue.mjs';
import * as backup from './backup.mjs';
import * as worlds from './worlds.mjs';
import * as addons from './addons.mjs';
import * as schedule from './schedule.mjs';
import { KNOWN, parse, change, worldInside } from './settings.mjs';
import { Refusal, refuse } from './say.mjs';

const ID = /^[0-9a-f]{12}$/;
const PLAYER = /^[A-Za-z0-9_]{3,16}$/;
const PLAYER_ACTIONS = { allow: 'whitelist add', disallow: 'whitelist remove', op: 'op', deop: 'deop', ban: 'ban', pardon: 'pardon', kick: 'kick' };
const LOG_LINES = 500;
export const MAX_PIECE = 16 * 1024 * 1024;
// The start of a line the server itself wrote. Player chat comes after this, so it cannot copy it.
const OWN = String.raw`^\[[^\]]*\] \[[^\]]*/INFO\](?: \[[^\]]*\])?: `;
const READY = new RegExp(`${OWN}Done \\(`);
const SAVED = new RegExp(`${OWN}Saved the game$`);
const CAME_OR_WENT = new RegExp(`${OWN}([A-Za-z0-9_]{3,16}) (joined|left) the game$`);

const home = () => resolve(process.env.MINECRAFT_DIR ?? join(process.env.DATA_DIR ?? join(process.env.RAD_HOME ?? join(homedir(), '.radicle'), 'material-radicle'), 'minecraft'));

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

export function createManager({ dir, fetcher = fetch, java = { command: process.env.MINECRAFT_JAVA || 'java', prefix: [] }, forceAfter = 60_000, saveWait = 60_000 } = {}) {
  const root = () => dir ?? home();
  const at = (id, ...more) => join(root(), id, ...more);
  const MAX_RUNNING = 4;
  const running = new Map(); // id -> { child, state, log, since, players, stopAsked, waiting }
  const busy = new Map(); // id -> what is being done to its files

  async function write(path, text) {
    await writeFile(`${path}.tmp`, text);
    await rename(`${path}.tmp`, path);
  }
  const save = (meta) => write(at(meta.id, 'server.json'), JSON.stringify(meta, null, 1));

  async function meta(id) {
    if (!ID.test(id ?? '')) refuse('There is no such server.', '冇呢個伺服器。');
    try { return JSON.parse(await readFile(at(id, 'server.json'), 'utf8')); }
    catch { return refuse('There is no such server, or its description cannot be read.', '冇呢個伺服器，或者讀唔到佢嘅資料。'); }
  }

  /** Stopped only when we know. A process left from before the host restarted is "unknown". */
  async function state(id) {
    const r = running.get(id);
    if (r) return r.state;
    const pid = Number(await readFile(at(id, 'server.pid'), 'utf8').catch(() => 0));
    return pid > 0 && alive(pid) ? 'unknown' : 'stopped';
  }

  async function still(id) {
    const s = await state(id);
    if (s !== 'stopped') refuse('Stop the server first.', '要停咗個伺服器先。');
  }

  async function only(id, what, fn) {
    if (busy.has(id)) refuse('Something else is being done to this server. Wait for it to finish.', '呢個伺服器仲做緊第二樣嘢，等佢做完先。');
    busy.set(id, what);
    try { return await fn(); } finally { busy.delete(id); }
  }

  function javaVersion() {
    return new Promise((done) => execFile(java.command, [...java.prefix, '-version'], { timeout: 15_000, windowsHide: true }, (error, out, err) => {
      const m = /version "(\d+)(?:\.(\d+))?/.exec(`${err}\n${out}`);
      done(error || !m ? null : Number(m[1] === '1' ? m[2] : m[1]));
    }));
  }

  const summary = async (m) => ({ kind: 'vanilla', ...m, state: await state(m.id), downloaded: existsSync(at(m.id, 'files', 'server.jar')), busy: busy.get(m.id), players: [...(running.get(m.id)?.players ?? [])] });

  async function all() {
    const out = [];
    for (const id of await readdir(root()).catch(() => [])) if (ID.test(id)) { try { out.push(await summary(await meta(id))); } catch { /* an unfinished folder */ } }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  async function create({ name, version, kind = 'vanilla', port = 25565, memoryMb = 2048 }) {
    if (!catalogue.KINDS.includes(kind)) refuse('Choose a kind of server.', '揀一種伺服器。');
    if (typeof name !== 'string' || !name.trim() || name.length > 60 || /[\0\r\n]/.test(name)) refuse('Give the server a name of up to 60 characters.', '幫個伺服器改個名，最多 60 個字。');
    if (typeof version !== 'string' || !/^[A-Za-z0-9 ._-]{1,40}$/.test(version)) refuse('Choose a version.', '揀個版本。');
    if (!(Number.isInteger(port) && port >= 1024 && port <= 65535)) refuse('The port is a number from 1024 to 65535.', '埠號要喺 1024 至 65535 之間。');
    if ([8080, 8081, 8776].includes(port)) refuse(`Port ${port} is used by Material Radicle itself. Choose another one.`, `${port} 號埠 Material Radicle 自己用緊，揀過第二個。`);
    if (!(Number.isInteger(memoryMb) && memoryMb >= 512 && memoryMb <= 65536)) refuse('Memory is from 512 to 65536 MB.', '記憶體要喺 512 至 65536 MB 之間。');
    const m = { id: randomBytes(6).toString('hex'), name: name.trim(), version, kind, port, memoryMb, java: null, eula: false, created: new Date().toISOString() };
    await mkdir(at(m.id, 'files'), { recursive: true });
    await write(at(m.id, 'files', 'server.properties'), `server-port=${port}\n`);
    await save(m);
    return summary(m);
  }

  const fetchFile = (id) => only(id, 'download', async () => {
    const m = await meta(id);
    await still(id);
    const jar = at(id, 'files', 'server.jar');
    const got = m.kind === 'paper' ? await catalogue.paper(m.version, jar, fetcher)
      : m.kind === 'fabric' ? await catalogue.fabric(m.version, jar, at(id, 'files', 'libraries', 'fabric'), fetcher)
        : await catalogue.download(m.version, jar, fetcher);
    await save({ ...m, java: got.java, build: got.build, loader: got.loader, classpath: got.classpath });
    return got;
  });

  /** Only the owner's own press gets here. Nothing else writes eula=true. */
  const accept = (id, yes) => only(id, 'licence', async () => {
    const m = await meta(id);
    await still(id);
    if (yes !== true) refuse('The licence was not accepted.', '未同意授權條款。');
    await write(at(id, 'files', 'eula.txt'), 'eula=true\n');
    await save({ ...m, eula: true });
  });

  const start = (id) => only(id, 'start', async () => {
    const m = await meta(id);
    const s = await state(id);
    if (s === 'unknown') refuse('A copy from before may still be running. Stop that process on the host first; a second copy would damage the world.', '之前嗰個程序可能仲行緊。喺主機停咗佢先，開多一個會整壞個世界。');
    if (s !== 'stopped') refuse('The server is already running.', '伺服器已經行緊。');
    if (!existsSync(at(id, 'files', 'server.jar'))) refuse('Download the server file first.', '要下載咗伺服器檔先。');
    if (!m.eula) refuse('Read and accept the Minecraft licence first.', '要睇同同意 Minecraft 授權條款先。');
    const have = await javaVersion();
    if (have === null) refuse(`Java was not found on the host. Install Java ${m.java} or newer, then start again.`, `主機搵唔到 Java。裝 Java ${m.java} 或以上再開。`);
    if (m.java && have < m.java) refuse(`This version needs Java ${m.java}, and the host has Java ${have}. Install the newer one, then start again.`, `呢個版本要 Java ${m.java}，主機得 Java ${have}。裝返新版再開。`);
    const what = m.kind === 'fabric'
      ? ['-Dfabric.gameJarPath=server.jar', '-cp', (m.classpath ?? []).map((f) => join('libraries', 'fabric', f)).join(delimiter), catalogue.FABRIC_MAIN]
      : ['-jar', 'server.jar'];
    // Memory: all running servers together keep at least a quarter of the host's memory free.
    const inUse = [...running.keys()].length ? (await Promise.all([...running.keys()].map((k) => meta(k).then((x) => x.memoryMb, () => 0)))).reduce((a, b) => a + b, 0) : 0;
    if (running.size >= MAX_RUNNING) refuse(`At most ${MAX_RUNNING} servers can run at once. Stop one first.`, `最多同時行 ${MAX_RUNNING} 個伺服器，停咗一個先。`);
    if ((inUse + m.memoryMb) * 1024 * 1024 > totalmem() * 0.75) refuse('The host does not have enough memory for this server next to the ones already running. Stop one, or give this one less memory.', '主機記憶體唔夠同時行埋呢個伺服器。停咗一個，或者畀少啲記憶體佢。');
    // Add-ons are other people's code: the game gets no keys, sign-in or app settings from the host.
    const env = { PATH: process.env.PATH ?? '', HOME: at(id, 'files'), USERPROFILE: at(id, 'files'), TMPDIR: at(id, 'files'), TEMP: at(id, 'files'), TMP: at(id, 'files'), ...(process.env.JAVA_HOME ? { JAVA_HOME: process.env.JAVA_HOME } : {}), ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}), LANG: 'C.UTF-8' };
    const child = spawn(java.command, [...java.prefix, `-Xmx${m.memoryMb}M`, ...what, 'nogui'], { cwd: at(id, 'files'), stdio: 'pipe', windowsHide: true, env });
    const r = { child, state: 'starting', log: [], since: new Date().toISOString(), players: new Set(), waiting: [] };
    running.set(id, r);
    const reader = () => { let rest = ''; return (chunk) => {
      const lines = (rest + chunk).split(/\r?\n/);
      rest = lines.pop().slice(-4000);
      for (const line of lines) {
        r.log.push(line.slice(0, 2000));
        if (READY.test(line)) r.state = r.state === 'starting' ? 'running' : r.state;
        const join_ = CAME_OR_WENT.exec(line);
        if (join_) r.players[join_[2] === 'joined' ? 'add' : 'delete'](join_[1]);
        for (const w of [...r.waiting]) if (w.match.test(line)) { r.waiting.splice(r.waiting.indexOf(w), 1); w.done(true); }
      }
      if (r.log.length > LOG_LINES) r.log.splice(0, r.log.length - LOG_LINES);
    }; };
    child.stdout.setEncoding('utf8').on('data', reader());
    child.stderr.setEncoding('utf8').on('data', reader());
    child.stdin.on('error', () => {});
    r.gone = new Promise((done) => {
      const end = (code) => {
        if (running.get(id) === r) running.delete(id);
        for (const w of r.waiting.splice(0)) w.done(false);
        r.ended = { code, asked: Boolean(r.stopAsked), log: r.log };
        last.set(id, r.ended);
        rm(at(id, 'server.pid'), { force: true }).finally(done);
      };
      child.once('error', (e) => { r.log.push(e.message); end(-1); });
      child.once('close', (code) => end(code));
    });
    last.delete(id);
    if (child.pid) await write(at(id, 'server.pid'), String(child.pid));
  });
  const last = new Map();

  const live = (id) => running.get(id) ?? refuse('The server is not running.', '伺服器冇行緊。');

  function send(id, command) {
    const r = live(id);
    if (typeof command !== 'string' || !command.trim() || command.length > 1000 || /[\0\r\n]/.test(command)) refuse('Type one command on one line.', '打一句指令，唔好分行。');
    r.child.stdin.write(`${command.trim().replace(/^\//, '')}\n`);
  }

  /** Asks the server to save and stop. Ending it at once is allowed only after a wait. */
  async function stop(id, force = false) {
    await meta(id);
    const r = live(id);
    if (force) {
      if (!r.stopAsked || Date.now() - r.stopAsked < forceAfter) refuse(`Ask it to stop first, and give it ${forceAfter / 1000} seconds to save.`, `先叫佢停，畀 ${forceAfter / 1000} 秒佢儲存。`);
      r.child.kill('SIGKILL');
      await r.gone;
      return;
    }
    r.stopAsked ??= Date.now();
    r.state = 'stopping';
    r.child.stdin.write('stop\n');
  }

  async function restart(id) {
    const r = live(id);
    // Stopping and then finding the start refused would leave the server off.
    if (busy.has(id)) refuse('Something else is being done to this server. Wait for it to finish.', '呢個伺服器仲做緊第二樣嘢，等佢做完先。');
    await stop(id);
    const late = await Promise.race([r.gone.then(() => false), new Promise((d) => setTimeout(d, forceAfter, true).unref())]);
    if (late) refuse('The server is still saving. Start it again when it has stopped.', '伺服器仲儲存緊，停咗先再開。');
    await start(id);
  }

  async function view(id) {
    const m = await meta(id);
    const r = running.get(id);
    const ended = r ? undefined : last.get(id);
    return { ...(await summary(m)), since: r?.since, stopAsked: r?.stopAsked, forceAfter, crashed: Boolean(ended && !ended.asked && ended.code !== 0), log: (r?.log ?? ended?.log ?? []).slice(-200) };
  }

  async function properties(id) {
    await meta(id);
    const path = at(id, 'files', 'server.properties');
    try { return { text: await readFile(path, 'utf8'), path }; }
    catch (e) {
      if (e.code === 'ENOENT') return { text: '', path };
      return refuse('The settings file cannot be read, so it will not be written.', '讀唔到設定檔，所以唔會寫落去。');
    }
  }
  const settings = async (id) => ({ values: parse((await properties(id)).text), known: KNOWN, running: (await state(id)) !== 'stopped' });
  const setSettings = (id, values) => only(id, 'settings', async () => {
    // A running server writes this file itself and would undo the change.
    await still(id);
    if (!values || typeof values !== 'object' || Array.isArray(values)) refuse('There is nothing to change.', '冇嘢要改。');
    const { text, path } = await properties(id);
    const next = change(text, values);
    await write(path, next);
    const port = Number(parse(next)['server-port']);
    if (port) await save({ ...(await meta(id)), port });
    return settings(id);
  });

  async function players(id) {
    await meta(id);
    const names = async (file) => {
      try { return JSON.parse(await readFile(at(id, 'files', file), 'utf8')).map((p) => p.name).filter(Boolean); }
      catch { return []; }
    };
    return { online: [...(running.get(id)?.players ?? [])], allowed: await names('whitelist.json'), ops: await names('ops.json'), banned: await names('banned-players.json') };
  }

  /** The server itself looks the name up and writes its lists, so it has to be running. */
  function player(id, action, name) {
    if (!Object.hasOwn(PLAYER_ACTIONS, action)) refuse('That is not a player action.', '冇呢個玩家動作。');
    if (!PLAYER.test(name ?? '')) refuse('A player name is 3 to 16 letters, digits or underscores.', '玩家名係 3 至 16 個英文字母、數字或者底線。');
    if (running.get(id)?.state !== 'running') refuse('Start the server first: it keeps the player lists.', '要開咗伺服器先，玩家名單係佢管嘅。');
    send(id, `${PLAYER_ACTIONS[action]} ${name}`);
  }

  const backupNow = (id, why) => only(id, 'backup', async () => {
    await meta(id);
    const level = parse((await properties(id)).text)['level-name'];
    if (level && !worldInside(level)) refuse('The world folder named in the settings is not inside what a backup copies, so no backup was made.', '設定入面個世界資料夾唔喺備份會抄嘅範圍，所以冇做備份。');
    const s = await state(id);
    if (s !== 'stopped' && s !== 'running') refuse('Back up when the server is fully running or stopped.', '伺服器行定或者停咗先好備份。');
    if (s === 'stopped') return backup.make(at(id, 'files'), at(id, 'backups'), new Date(), why);
    const r = live(id);
    const saved = new Promise((done) => {
      const w = { match: SAVED, done };
      r.waiting.push(w);
      setTimeout(done, saveWait, false).unref();
    });
    try {
      send(id, 'save-off');
      send(id, 'save-all flush');
      if (!(await saved)) refuse('The server did not say the game was saved, so no backup was made.', '伺服器冇話儲存好，所以冇做備份。');
      return await backup.make(at(id, 'files'), at(id, 'backups'), new Date(), why);
    } finally { if (running.get(id) === r) send(id, 'save-on'); }
  });

  const restore = (id, name) => only(id, 'restore', async () => {
    await meta(id);
    await still(id);
    return backup.restore(at(id, 'files'), at(id, 'backups'), name);
  });

  /** A change to the worlds: the server is stopped and a checked backup is made before anything moves. `prepare` refuses what cannot be done, then gives the change itself. */
  const changeWorlds = (id, prepare) => only(id, 'worlds', async () => {
    await meta(id);
    await still(id);
    const level = (await levelName(id));
    if (!worldInside(level)) refuse('The world folder named in the settings is not inside what a backup copies, so nothing was changed.', '設定入面個世界資料夾唔喺備份會抄嘅範圍，所以乜都冇改。');
    const apply = await prepare(level);
    const saved = await backup.make(at(id, 'files'), at(id, 'backups'));
    await apply();
    return { backup: saved.name };
  });
  const levelName = async (id) => parse((await properties(id)).text)['level-name'] || 'world';
  async function setLevel(id, name) {
    const { text, path } = await properties(id);
    await write(path, change(text, { 'level-name': name }));
  }

  async function worldList(id) {
    await meta(id);
    return worlds.list(at(id, 'files'), await levelName(id));
  }

  const useWorld = (id, name) => changeWorlds(id, () => {
    worlds.existing(at(id, 'files'), name);
    return () => setLevel(id, name);
  });

  const renameWorld = (id, from, to) => changeWorlds(id, async (level) => {
    await worlds.check(at(id, 'files'), from, to);
    return async () => {
      await worlds.move(at(id, 'files'), from, to);
      if (from === level) await setLevel(id, to);
    };
  });

  /** Add-ons change like worlds do: server stopped, everything checked, a backup, then the change. */
  const changeAddons = (id, prepare) => only(id, 'add-ons', async () => {
    const m = await meta(id);
    await still(id);
    const apply = await prepare(m);
    const saved = await backup.make(at(id, 'files'), at(id, 'backups'));
    return { backup: saved.name, changed: await apply() };
  });

  /** One piece of a world ZIP, written where the host's own copy ends. A piece at 0 starts again. */
  const receive = (id, offset, data) => only(id, 'upload', async () => {
    await meta(id);
    const path = at(id, 'incoming.zip');
    const have = offset === 0 ? 0 : (await stat(path).catch(() => ({ size: 0 }))).size;
    if (offset !== have) refuse('The upload lost its place. Choose the file again.', '上載斷咗位，再揀過個檔。');
    const fh = await open(path, offset === 0 ? 'w' : 'r+');
    let end = offset;
    try {
      for await (const chunk of data instanceof Uint8Array ? [data] : data) {
        if (end + chunk.length - offset > MAX_PIECE || end + chunk.length >= 0xffffffff) refuse('That world ZIP is too large.', '個世界 ZIP 太大。');
        await fh.write(chunk, 0, chunk.length, end);
        end += chunk.length;
      }
    } finally { await fh.close(); }
    return { received: end };
  });

  const addWorld = (id, name) => {
    const work = at(id, 'incoming');
    return changeWorlds(id, async () => {
      const zipped = at(id, 'incoming.zip');
      if (!existsSync(zipped)) refuse('Choose a ZIP file first.', '要揀咗 ZIP 檔先。');
      let parts;
      try { parts = await worlds.open(at(id, 'files'), zipped, name, work); } finally { await rm(zipped, { force: true }); }
      return async () => { for (const part of parts) await rename(join(work, part), at(id, 'files', part)); };
    // The id is checked inside, so the folder is only cleared for a server that exists.
    }).finally(() => (ID.test(id ?? '') ? rm(work, { recursive: true, force: true }) : undefined));
  };

  const downloads = new Map(); // one-use download tickets: token -> { path, name, until }
  const exportWorld = (id, name) => only(id, 'pack', async () => {
    await meta(id);
    await still(id);
    worlds.existing(at(id, 'files'), name);
    const path = at(id, 'exports', `${name}.zip`);
    await mkdir(at(id, 'exports'), { recursive: true });
    await worlds.pack(at(id, 'files'), name, path);
    const token = randomBytes(24).toString('base64url');
    for (const [k, v] of downloads) if (v.until < Date.now()) downloads.delete(k);
    downloads.set(token, { path, name: `${name}.zip`, until: Date.now() + 60_000 });
    return { url: `/bridge/minecraft-download/${token}`, name: `${name}.zip`, path };
  });

  async function scheduleView(id) {
    await meta(id);
    const { restartAt, backupAt, keep, last } = await schedule.read(at(id));
    return { restartAt, backupAt, keep, last, zone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  }
  const setSchedule = (id, choice) => only(id, 'schedule', async () => {
    await meta(id);
    await schedule.write(at(id), schedule.chosen(await schedule.read(at(id)), choice, new Date()));
  });

  const JOB = {
    // A server that is off stays off: the schedule restarts, it does not start.
    restart: async (id) => { if (running.get(id)?.state !== 'running') return false; await restart(id); },
    backup: async (id) => {
      await backupNow(id, 'schedule');
      await backup.prune(at(id, 'backups'), (await schedule.read(at(id))).keep);
    },
  };

  let ticking = false;
  /** Does what is due. A server that is busy is tried again at the next tick. */
  async function tick(now = new Date()) {
    if (ticking) return;
    ticking = true;
    try {
      for (const id of await readdir(root()).catch(() => [])) {
        if (!ID.test(id)) continue;
        // Backup first, so a restart at the same time does not get in its way.
        for (const job of ['backup', 'restart']) {
          if (busy.has(id) || !schedule.due(await schedule.read(at(id)), job, now)) continue;
          let result;
          try { result = (await JOB[job](id)) === false ? { ok: true, skipped: true } : { ok: true }; }
          catch (e) { result = { ok: false, error: e.message, errorZh: e.zh }; }
          const s = await schedule.read(at(id));
          schedule.mark(s, job, now);
          s.last[job] = { at: now.toISOString(), ...result };
          await schedule.write(at(id), s);
        }
      }
    } finally { ticking = false; }
  }
  let timer;

  async function run(op) {
    switch (op.op) {
      case 'mc-status': return { java: await javaVersion(), folder: root() };
      case 'mc-versions': return catalogue.listed(catalogue.KINDS.includes(op.kind) ? op.kind : 'vanilla', fetcher);
      case 'mc-list': return all();
      case 'mc-create': return create(op);
      case 'mc-download': return fetchFile(op.id);
      case 'mc-accept': return accept(op.id, op.accept);
      case 'mc-start': return start(op.id);
      case 'mc-stop': return stop(op.id, op.force === true);
      case 'mc-restart': return restart(op.id);
      case 'mc-view': return view(op.id);
      case 'mc-command': await meta(op.id); return send(op.id, op.command);
      case 'mc-settings': return settings(op.id);
      case 'mc-settings-set': return setSettings(op.id, op.values);
      case 'mc-players': return players(op.id);
      case 'mc-player': await meta(op.id); return player(op.id, op.action, op.name);
      case 'mc-worlds': return worldList(op.id);
      case 'mc-world-use': return useWorld(op.id, op.name);
      case 'mc-world-rename': return renameWorld(op.id, op.from, op.to);
      // World pieces are bytes: JSON from a page can't carry them, so only the desktop pipe's bytes are taken.
      case 'mc-world-piece':
        if (!(op.data instanceof Uint8Array) || !Number.isSafeInteger(op.offset) || op.offset < 0) refuse('Send that piece as bytes, with where it starts.', '用位元組傳呢一段，講埋由邊度開始。');
        return receive(op.id, op.offset, op.data);
      case 'mc-world-add': return addWorld(op.id, op.name);
      case 'mc-world-export': return exportWorld(op.id, op.name);
      case 'mc-addons': return addons.list(await meta(op.id), at(op.id));
      case 'mc-addon-search': return addons.search(await meta(op.id), op.query, fetcher);
      case 'mc-addon-install': return changeAddons(op.id, (m) => addons.plan(m, at(m.id), op.project, fetcher));
      case 'mc-addon-turn': return changeAddons(op.id, (m) => addons.turn(m, at(m.id), op.file, op.on === true));
      case 'mc-addon-remove': return changeAddons(op.id, (m) => addons.remove(m, at(m.id), op.file));
      case 'mc-schedule': return scheduleView(op.id);
      case 'mc-schedule-set': return setSchedule(op.id, op);
      case 'mc-backups': await meta(op.id); return backup.list(at(op.id, 'backups'));
      case 'mc-backup': return backupNow(op.id);
      case 'mc-restore': return restore(op.id, op.backup);
      default: return refuse('That action is not allowed.', '唔准做呢個動作。');
    }
  }

  return {
    async action(op) {
      try { return { ok: true, output: JSON.stringify((await run(op)) ?? null) }; }
      catch (e) {
        if (e instanceof Refusal) return { ok: false, output: '', error: e.message, errorZh: e.zh };
        return { ok: false, output: '', error: e instanceof Error ? e.message : String(e) };
      }
    },
    running: () => running.size,
    tick,
    startSchedules(every = 30_000) {
      timer ??= setInterval(() => void tick().catch((e) => console.error(`Scheduled server jobs: ${e.message}`)), every);
      timer.unref();
    },
    piece: (id, offset, data) => receive(id, offset, data),
    /** Takes a download ticket (once), or null. */
    takeDownload(token) {
      const t = downloads.get(token);
      downloads.delete(token);
      return t && t.until >= Date.now() ? t : null;
    },
    /** When the host closes, ask every server to save and stop, and wait a while for them. */
    async shutdown() {
      clearInterval(timer);
      timer = undefined;
      const all_ = [...running.entries()];
      for (const [id] of all_) await stop(id).catch(() => {});
      await Promise.race([Promise.all(all_.map(([, r]) => r.gone)), new Promise((d) => setTimeout(d, 30_000).unref())]);
    },
  };
}

let shared;
export const hostMinecraft = () => (shared ??= createManager());
