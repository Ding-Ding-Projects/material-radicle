// Everything the virtual machine targets share. A driver supplies the hypervisor commands:
//   id, name, find(ctx), version(ctx, tool), fields(ctx, tool, values), check(ctx, tool, values),
//   mac(), create(ctx, tool, record), start, powerOff(ctx, tool, record, { hard }), running,
//   setSystemDisk(ctx, tool, record, file), unregister, guestIps, publish, unpublish
import { readdir, readFile, writeFile, mkdir, rm, rmdir, stat, statfs, open } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, isAbsolute } from 'node:path';
import { L } from '../core/text.mjs';
import { StepError, sleep, throwIfCancelled } from '../core/errors.mjs';
import { isPublicList } from '../core/docker.mjs';
import { writeVmdk, qcow2ToVmdk } from './vmdk.mjs';
import { seedImage } from './seed.mjs';
import { matchingAppliance, fetchImage, percentLogger } from './release.mjs';
import { latestAppliance } from '../core/appliance.mjs';
import { consoleAddress, consoleData, stripAnsi } from './address.mjs';

export const OWNER_FILE = 'material-radicle-deploy.json';
export const CONSOLE = 'console.log';
export const SEED = 'seed.iso';
export const DATA_DISK = 'data.vmdk';
const GIB = 1024 ** 3;
const TAG = /^appliance-\d+-[0-9a-f]{12}$/;
// Both programs, so the options screen can show which of them is installed.
const drivers = new Map();

const OWNER_NOTE = L(
  'Open the link and create your account right away. The first account created on a new host becomes its owner.',
  '請即刻開條連結建立帳戶。新主機上第一個建立嘅帳戶會成為擁有人。',
);

export const hexMac = (prefix, bytes, limit = 255) => [...prefix, ...[...randomBytes(bytes)].map((b, i) => (i === 0 ? b % (limit + 1) : b))].map((b) => b.toString(16).padStart(2, '0')).join(':');

export const forwardedPorts = (ctx) => ctx.registry.list().filter((r) => r.forwarded || r.published).flatMap((r) => [r.webPort, r.peerPort]).filter(Boolean);

export const systemDisk = (tag) => `system-${tag}.vmdk`;
const exists = (path) => stat(path).then(() => true, () => false);
const vmKind = L('Virtual machine', '虛擬機');
const folderKind = L('Folder', '資料夾');
const diskKind = L('Data disk', '資料磁碟');

async function mustFind(ctx, driver) {
  const tool = await driver.find(ctx);
  if (!tool) throw new StepError(L(`${driver.name} was not found on this computer.`, `呢部電腦搵唔到 ${driver.name}。`), { recovery: [L(`Install ${driver.name}, then check again.`, `安裝 ${driver.name}，然後再檢查。`)] });
  return tool;
}

// Nothing in a folder is touched unless the app's own note in it names this instance.
async function assertOwned(record) {
  let note;
  try { note = JSON.parse(await readFile(join(record.folder, OWNER_FILE), 'utf8')); } catch { /* missing or unreadable */ }
  if (note?.id !== record.id) {
    throw new StepError(L(`The folder ${record.folder} is not marked as made by this app for this instance, so nothing in it was touched.`, `資料夾 ${record.folder} 冇本程式為呢個實例留低嘅標記，所以乜都冇郁過。`), { recovery: [L('If the folder was moved or deleted, delete the machine yourself in the virtual machine program.', '如果資料夾已搬走或刪除，請自行喺虛擬機程式刪除部機。')] });
  }
}

const readText = (path) => readFile(path, 'utf8').catch(() => '');

async function consoleTail(folder, bytes = 256 * 1024) {
  let handle;
  try {
    handle = await open(join(folder, CONSOLE), 'r');
    const { size } = await handle.stat();
    const out = Buffer.alloc(Math.min(size, bytes));
    await handle.read(out, 0, out.length, size - out.length);
    return out.toString('utf8');
  } catch {
    return '';
  } finally {
    await handle?.close();
  }
}

const hostUrls = (ctx, record) => {
  const lan = record.shareForward ? ctx.lan().map((a) => a.address) : [];
  return [...lan, '127.0.0.1'].map((a) => `http://${a}:${record.webPort}`);
};

// Addresses worth a health check, best first. A forwarded machine is reached through this computer.
async function candidates(ctx, driver, tool, record) {
  if (record.forwarded) return hostUrls(ctx, record);
  const ip = consoleAddress(await consoleTail(record.folder));
  const found = ip ? [ip] : await driver.guestIps(ctx, tool, record);
  return found.map((a) => `http://${a}:8080`);
}

const pollMs = (ctx) => (ctx.env.MRD_POLL_MS ? Number(ctx.env.MRD_POLL_MS) : 3000);
const waitMs = (ctx) => (ctx.env.MRD_WAIT_MS ? Number(ctx.env.MRD_WAIT_MS) : 15 * 60_000);

// Waits, bounded, until the machine answers its health address.
export async function waitForMachine(ctx, driver, tool, record) {
  const end = Date.now() + waitMs(ctx);
  let last = 'no address yet';
  let said = '';
  for (;;) {
    throwIfCancelled(ctx.signal);
    // The service is held back when the data disk fails, so waiting for an answer is no use.
    const serial = await consoleTail(record.folder, 4 * 1024 * 1024);
    if (consoleData(serial) === 'failed') throw new StepError(L('The data disk could not be prepared inside the machine.', '部機入面準備唔到資料磁碟。'), { tail: tailLines(serial, 20) });
    for (const url of await candidates(ctx, driver, tool, record)) {
      const found = await ctx.health.check(url, { timeout: 4000 });
      if (found.ok) {
        return { url, data: consoleData(await consoleTail(record.folder, 4 * 1024 * 1024)) };
      }
      last = `${url}: ${found.detail}`;
      if (said !== url) { said = url; ctx.log(`Trying ${url}`); }
    }
    const running = await driver.running(ctx, tool, record);
    if (!running || Date.now() > end) {
      throw new StepError(
        running
          ? L(`The machine did not answer within ${Math.round(waitMs(ctx) / 60_000)} minutes (${last}).`, `部機喺 ${Math.round(waitMs(ctx) / 60_000)} 分鐘內冇回應（${last}）。`)
          : L('The machine stopped before it answered.', '部機未回應就已經停咗。'),
        { tail: tailLines(await consoleTail(record.folder), 20), recovery: [L('Open the logs for this instance to see what happened inside the machine.', '喺呢個實例開日誌，睇下部機入面發生乜事。'), record.network === 'bridged' ? L('With a bridged network, some networks refuse new machines. Try again with the "This computer only" network.', '用橋接網絡時，有啲網絡唔收新機。可以改用「只限呢部電腦」再試。') : L('Start the instance again from Instances.', '喺「實例」再啟動一次。')] },
      );
    }
    await sleep(pollMs(ctx), ctx.signal);
  }
}

// The same context with Cancel switched off, for putting things back.
const calmly = (ctx) => ({ ...ctx, signal: undefined, run: (tool, args, options) => ctx.run(tool, args, { ...options, signal: null }), confirm: ctx.confirm });

const tailLines = (text, count) => stripAnsi(text).split('\n').map((l) => l.trimEnd()).filter(Boolean).slice(-count);

async function startMachine(ctx, driver, tool, record) {
  // A fresh console log, so an old address can never be read back.
  await rm(join(record.folder, CONSOLE), { force: true });
  await driver.start(ctx, tool, record);
}

// Clean shut down first; power off only when the user agrees.
export async function stopMachine(ctx, driver, tool, record) {
  if (!(await driver.running(ctx, tool, record))) return;
  if (await driver.powerOff(ctx, tool, record, { hard: false })) return;
  const yes = await ctx.confirm({
    title: L('Power the machine off?', '要直接熄機？'),
    body: L('It did not shut down when asked. Powering it off is like pulling the plug; unsaved work inside it can be lost.', '叫佢關機但冇反應。直接熄機就好似掹電源，入面未儲存嘅嘢可能會冇咗。'),
    facts: [record.name],
    confirmLabel: L('Power off', '熄機'),
  });
  if (!yes || !(await driver.powerOff(ctx, tool, record, { hard: true }))) {
    throw new StepError(L(`${record.name} is still running.`, `${record.name} 仲喺度行緊。`), { recovery: [L(`Shut it down in ${driver.name}, then try again.`, `喺 ${driver.name} 關機，然後再試。`)] });
  }
}

const GB = (n) => (n / 1e9).toFixed(n < 1e10 ? 1 : 0);

export function vmTarget(driver, { title, summary }) {
  const freeName = (ctx) => {
    const used = new Set(ctx.registry.list().map((r) => r.name));
    let name = 'material-radicle-vm';
    for (let i = 2; used.has(name); i++) name = `material-radicle-vm-${i}`;
    return name;
  };
  const publicLan = (ctx) => isPublicList(ctx.lan().map((a) => a.address));
  drivers.set(driver.id, driver);

  // The nearest folder that exists tells how much room the drive has.
  async function freeBytes(folder) {
    let volume = folder;
    while (!(await exists(volume)) && join(volume, '..') !== volume) volume = join(volume, '..');
    const space = await statfs(volume).catch(() => null);
    return space ? space.bavail * space.bsize : null;
  }

  // Room needed: the download, the converted system disk and some spare for the machine.
  const neededFor = (release) => {
    const download = release.assets.filter((a) => a.name.startsWith('material-radicle-appliance.qcow2')).reduce((sum, a) => sum + (a.size ?? 0), 0);
    return { download, needed: download * 5 + 2 * GIB };
  };

  const calls = {
    async programs(ctx) {
      return Promise.all([...drivers.values()].map(async (other) => {
        const tool = await other.find(ctx);
        return { id: other.id, name: tool?.label ?? other.name, found: Boolean(tool), version: tool ? await other.version(ctx, tool) : undefined, link: other.link };
      }));
    },
    async space(ctx, { folder } = {}) {
      if (folder !== undefined && typeof folder !== 'string') throw new StepError('The folder is not valid.');
      const where = folder && isAbsolute(folder) ? folder : join(ctx.dataDir, 'vms');
      const free = await freeBytes(where);
      const release = await matchingAppliance(ctx).catch(() => null);
      return { folder: where, free, ...(release ? { tag: release.tag, ...neededFor(release) } : {}) };
    },
  };

  async function detect(ctx) {
    const tool = await driver.find(ctx);
    if (!tool) return { available: false, why: L(`${driver.name} was not found on this computer.`, `呢部電腦搵唔到 ${driver.name}。`), facts: [], link: driver.link };
    const version = await driver.version(ctx, tool);
    return { available: true, why: L(`${driver.name} is installed.`, `已安裝 ${driver.name}。`), facts: [[L('Program', '程式'), tool.label], ...(version ? [[L('Version', '版本'), version]] : [])] };
  }

  async function fields(ctx, values = {}) {
    const tool = await driver.find(ctx);
    return [
      { name: 'name', type: 'text', label: L('Name', '名稱'), required: true, default: freeName(ctx), pattern: '[a-z0-9][a-z0-9-]{0,39}', patternHelp: L('Use small letters, digits and hyphens.', '只可以用細楷字母、數字同連字號。') },
      { name: 'cpus', type: 'select', label: L('Processors', '處理器'), default: '2', options: ['1', '2', '4'].map((v) => ({ value: v, label: v })) },
      { name: 'memory', type: 'select', label: L('Memory', '記憶體'), default: '2048', options: [['1024', '1 GB'], ['2048', '2 GB'], ['4096', '4 GB']].map(([value, label]) => ({ value, label })) },
      { name: 'network', type: 'select', label: L('Who can open it', '邊個開到'), default: 'bridged', options: [
        { value: 'bridged', label: L('Devices on my network (bridged)', '我網絡上嘅裝置（橋接）') },
        { value: 'nat', label: L('This computer only (NAT)', '只限呢部電腦（NAT）') },
      ], help: L('Bridged gives the machine its own address from your router. Anyone on that network can reach it, so create the owner account right away. NAT keeps it behind this computer.', '橋接會令部機喺路由器攞到自己嘅地址，同一網絡嘅人都開到，所以要即刻建立擁有人帳戶。NAT 就收埋喺呢部電腦後面。') },
      ...(await driver.fields(ctx, tool, values)),
      ...(publicLan(ctx) ? [{ name: 'publicOk', type: 'checkbox', label: L('This computer has a public internet address. Allow the machine to be reachable from the internet.', '呢部電腦有公開網絡地址。容許部機俾互聯網連到。'), required: true, showIf: { name: 'network', equals: 'bridged' } }] : []),
      { name: 'dataGb', type: 'number', label: L('Data disk size (GB)', '資料磁碟大小（GB）'), default: 20, min: 2, max: 500, required: true, help: L('Grows only as it is used.', '用幾多先佔幾多。') },
      { name: 'folder', type: 'folder', label: L('Folder (optional)', '資料夾（可留空）'), help: L('Where machines are kept. A new folder with the machine name is made inside it.', '虛擬機放嘅位置，入面會開一個以機名命名嘅新資料夾。') },
    ];
  }

  const folderFor = (ctx, values) => join(values.folder || join(ctx.dataDir, 'vms'), values.name);

  async function plan(ctx, values) {
    const tool = await mustFind(ctx, driver);
    if (values.folder && !isAbsolute(values.folder)) throw new StepError(L('The folder must be a full path.', '資料夾要用完整路徑。'));
    const folder = folderFor(ctx, values);
    if (ctx.registry.list().some((r) => r.name === values.name && r.target === driver.id)) throw new StepError(L(`An instance called ${values.name} is already in your list.`, `清單入面已經有叫 ${values.name} 嘅實例。`));
    if ((await readdir(folder).catch(() => [])).length) throw new StepError(L(`The folder ${folder} is not empty. Choose another name or folder.`, `資料夾 ${folder} 唔係空嘅，請揀另一個名或者資料夾。`));
    if (values.webPort && values.webPort === values.peerPort) throw new StepError(L('The web port and the peer port must be different.', '網頁連接埠同節點連接埠唔可以一樣。'));
    await driver.check(ctx, tool, values);
    const release = await matchingAppliance(ctx);
    const { download, needed } = neededFor(release);

    const warnings = [];
    if (values.network === 'bridged') warnings.push(L('The machine will be visible to everyone on your network. Create the owner account right after it starts.', '部機會俾網絡上所有人見到，啟動後請即刻建立擁有人帳戶。'));
    const free = await freeBytes(folder);
    if (free !== null && free < needed) warnings.push(L(`This drive has ${GB(free)} GB free. About ${GB(needed)} GB is needed.`, `呢個磁碟剩低 ${GB(free)} GB，大約需要 ${GB(needed)} GB。`));

    return {
      steps: [
        { id: 'download', title: L('Download the appliance', '下載裝置映像'), detail: `${release.tag}, ${GB(download)} GB` },
        { id: 'convert', title: L('Make the virtual disks', '整虛擬磁碟'), detail: L('System disk and an empty data disk', '系統磁碟同一個空嘅資料磁碟') },
        { id: 'create', title: L('Create the machine', '建立虛擬機'), detail: L(`${values.cpus} CPU, ${values.memory} MB, ${values.network === 'nat' ? 'this computer only' : 'bridged to your network'}`, `${values.cpus} 個處理器，${values.memory} MB，${values.network === 'nat' ? '只限呢部電腦' : '橋接到你嘅網絡'}`) },
        { id: 'start', title: L('Start without a window', '無視窗啟動'), detail: tool.label },
        { id: 'check', title: L('Wait until it answers', '等佢回應'), detail: L('Up to 15 minutes', '最多 15 分鐘') },
      ],
      creates: [
        { kind: vmKind, name: values.name },
        { kind: folderKind, name: folder },
        { kind: diskKind, name: `${join(folder, DATA_DISK)} (${values.dataGb} GB)` },
      ],
      warnings,
      data: { release, folder },
    };
  }

  async function deploy(ctx, thePlan, values) {
    const tool = await mustFind(ctx, driver);
    const { release, folder } = thePlan.data;
    if (!TAG.test(release.tag)) throw new StepError(L('The release name is not valid.', '發佈名稱無效。'));

    ctx.step('download', 'running');
    ctx.left('download', L(`Downloaded files stay in ${join(ctx.settings.downloads, release.tag)} and are used again next time.`, `下載咗嘅檔案留喺 ${join(ctx.settings.downloads, release.tag)}，下次再用。`));
    const image = await fetchImage(ctx, release);
    ctx.step('download', 'done');

    ctx.step('convert', 'running');
    if ((await readdir(folder).catch(() => [])).length) throw new StepError(L(`The folder ${folder} is no longer empty.`, `資料夾 ${folder} 已經唔係空嘅。`));
    const record = {
      id: ctx.newId(), name: values.name, target: driver.id, folder, network: values.network, mac: driver.mac(),
      cpus: Number(values.cpus), memory: Number(values.memory), dataGb: values.dataGb, adapter: values.adapter || '',
      webPort: values.webPort || undefined, peerPort: values.peerPort || undefined,
      forwarded: driver.forwards === true && values.network === 'nat', shareForward: values.shareForward === true,
      tag: release.tag, version: release.tag, commit: release.commit, system: systemDisk(release.tag), status: 'incomplete',
      creates: [{ kind: vmKind, name: values.name }, { kind: folderKind, name: folder }],
    };
    // Recorded before anything is made, so whatever is left can be removed from Instances.
    ctx.registry.add(record);
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, OWNER_FILE), JSON.stringify({ id: record.id, name: record.name }, null, 2));
    ctx.left('folder', L(`Folder ${folder} with the machine "${record.name}" (remove it from Instances).`, `資料夾 ${folder} 同虛擬機「${record.name}」（可喺「實例」移除）。`));
    await qcow2ToVmdk(image.path, join(folder, record.system), { signal: ctx.signal, onProgress: percentLogger(ctx, 'Convert') });
    await writeVmdk(join(folder, DATA_DISK), record.dataGb * GIB);
    await writeFile(join(folder, SEED), seedImage(record.id, record.name));
    ctx.step('convert', 'done');

    ctx.step('create', 'running');
    await driver.create(ctx, tool, record);
    ctx.step('create', 'done');

    ctx.step('start', 'running');
    throwIfCancelled(ctx.signal);
    ctx.left('running', L(`The machine "${record.name}" may still be running. Stop or remove it from Instances.`, `虛擬機「${record.name}」可能仲喺度行緊，可喺「實例」停止或移除。`));
    await startMachine(ctx, driver, tool, record);
    ctx.step('start', 'done');

    ctx.step('check', 'running');
    const up = await waitForMachine(ctx, driver, tool, record);
    ctx.step('check', 'done', up.url);
    for (const key of ['download', 'folder', 'running']) ctx.left(key, null);

    const notes = [OWNER_NOTE];
    if (record.forwarded) notes.push(record.shareForward ? L('This computer reached it; a firewall can still block other devices.', '呢部電腦連到；防火牆仍然可能擋住其他裝置。') : L('Only this computer can open it.', '只有呢部電腦開到。'));
    else if (record.network === 'nat') notes.push(L('Only this computer can open it.', '只有呢部電腦開到。'));
    else notes.push(L('The address comes from your router and can change later. The health check looks it up again.', '地址由路由器分配，之後可能會變，健康檢查會再搵一次。'));
    if (up.data !== 'mounted') notes.push(L('The machine did not report its data disk. Check the logs before you rely on updates keeping your data.', '部機冇回報資料磁碟狀態。靠更新保留資料之前，請先睇日誌。'));
    const published = await driver.publish?.(ctx, tool, record, up.url);
    if (published) notes.push(published.note);
    return { url: up.url, notes, record: { ...record, ...published?.record, url: up.url, dataMounted: up.data === 'mounted', status: 'ready' } };
  }

  const connect = async (ctx, record) => {
    const tool = await mustFind(ctx, driver);
    await assertOwned(record);
    return tool;
  };

  const check = async (ctx, tool, record) => {
    const up = await waitForMachine(ctx, driver, tool, record);
    const patch = { url: up.url, status: 'ready', ...(up.data === 'mounted' ? { dataMounted: true } : {}) };
    ctx.registry.update(record.id, patch);
    return { url: up.url, detail: L(`Answering at ${up.url}`, `${up.url} 有回應`), record: { ...record, ...patch } };
  };

  // Makes the machine again around a data disk that was kept when it was removed.
  async function rebuild(ctx, tool, record) {
    const release = await latestAppliance({ signal: ctx.signal });
    if (!TAG.test(release.tag)) throw new StepError(L('The release name is not valid.', '發佈名稱無效。'));
    const image = await fetchImage(ctx, release);
    const next = { ...record, system: systemDisk(release.tag), tag: release.tag, version: release.tag, commit: release.commit, status: 'incomplete' };
    ctx.registry.update(record.id, { ...next, status: 'data-kept' });
    await qcow2ToVmdk(image.path, join(record.folder, next.system), { signal: ctx.signal, onProgress: percentLogger(ctx, 'Convert') });
    await writeFile(join(record.folder, SEED), seedImage(record.id, record.name));
    // A machine left behind by an earlier try would block this one.
    await driver.unregister(ctx, tool, next);
    try {
      await driver.create(ctx, tool, next);
    } catch (error) {
      // This must run even after Cancel.
      await driver.unregister(calmly(ctx), tool, next).catch(() => {});
      throw error;
    }
    ctx.registry.update(record.id, { status: 'incomplete' });
    await startMachine(ctx, driver, tool, next);
    const done = await check(ctx, tool, next);
    // The port forwards were taken away with the old machine.
    const published = await driver.publish?.(ctx, tool, next, done.url);
    if (!published) return done;
    ctx.registry.update(record.id, published.record);
    return { ...done, detail: published.note, record: { ...done.record, ...published.record } };
  }

  const actions = {
    async health(ctx, record) {
      if (record.status === 'data-kept') return { ok: false, detail: L('Removed, data kept', '已移除，資料保留') };
      const tool = await connect(ctx, record);
      if (!(await driver.running(ctx, tool, record))) return { ok: false, detail: L('The machine is stopped.', '部機已停止。') };
      let last = L('No address was found yet.', '仲未搵到地址。');
      for (const url of await candidates(ctx, driver, tool, record)) {
        const found = await ctx.health.check(url);
        if (found.ok) {
          if (url !== record.url) ctx.registry.update(record.id, { url });
          return { ok: true, detail: found.detail, url };
        }
        last = `${url}: ${found.detail}`;
      }
      return { ok: false, detail: last, url: record.url };
    },
    async start(ctx, record) {
      const tool = await connect(ctx, record);
      if (record.status === 'data-kept') return rebuild(ctx, tool, record);
      if (!(await driver.running(ctx, tool, record))) await startMachine(ctx, driver, tool, record);
      return check(ctx, tool, record);
    },
    async stop(ctx, record) {
      const tool = await connect(ctx, record);
      await stopMachine(ctx, driver, tool, record);
      return { detail: L(`${record.name} is stopped.`, `${record.name} 已停止。`) };
    },
    async restart(ctx, record) {
      const tool = await connect(ctx, record);
      await stopMachine(ctx, driver, tool, record);
      await startMachine(ctx, driver, tool, record);
      return check(ctx, tool, record);
    },
    async logs(ctx, record) {
      await connect(ctx, record);
      const lines = tailLines(await consoleTail(record.folder), 200);
      return { text: lines.length ? lines.join('\n') : 'The machine has not written anything to its console since it was last started.' };
    },
    // Only the system disk is replaced. The data disk stays attached.
    async update(ctx, record) {
      const tool = await connect(ctx, record);
      if (!record.dataMounted) throw new StepError(L('This machine never reported a separate data disk, so replacing its system disk could lose everything. It was not updated.', '部機從未回報有獨立資料磁碟，換系統磁碟可能會冇晒資料，所以冇更新。'), { recovery: [L('Make a new instance and move your repositories to it.', '開一個新實例，將倉庫搬過去。')] });
      const release = await latestAppliance({ signal: ctx.signal });
      if (release.tag === record.tag) return { detail: L(`Already on ${record.tag}.`, `已經係 ${record.tag}。`) };
      if (!TAG.test(release.tag)) throw new StepError(L('The release name is not valid.', '發佈名稱無效。'));
      const yes = await ctx.confirm({
        title: L('Replace the system disk?', '換系統磁碟？'),
        body: L('Kept: the data disk with your identity, repositories and accounts. Lost: anything you changed by hand on the system disk. The machine restarts.', '保留：資料磁碟（身份、倉庫同帳戶）。會冇咗：你喺系統磁碟手動改過嘅嘢。部機會重新啟動。'),
        facts: [`${record.tag} -> ${release.tag}`],
        confirmLabel: L('Update', '更新'),
      });
      if (!yes) return { detail: L('Nothing was changed.', '冇改動任何嘢。') };
      const next = systemDisk(release.tag);
      const image = await fetchImage(ctx, release);
      await qcow2ToVmdk(image.path, join(record.folder, next), { signal: ctx.signal, onProgress: percentLogger(ctx, 'Convert') });
      const wasRunning = await driver.running(ctx, tool, record);
      try {
        await stopMachine(ctx, driver, tool, record);
      } catch (error) {
        await rm(join(record.folder, next), { force: true });
        throw error;
      }
      const updated = { ...record, system: next, tag: release.tag, version: release.tag, commit: release.commit };
      let up;
      try {
        await driver.setSystemDisk(ctx, tool, record, next);
        await startMachine(ctx, driver, tool, updated);
        up = await waitForMachine(ctx, driver, tool, updated);
      } catch (error) {
        // Put the old system disk back. This must run even after Cancel.
        const calm = calmly(ctx);
        if (await driver.running(calm, tool, updated)) await driver.powerOff(calm, tool, updated, { hard: true });
        await driver.setSystemDisk(calm, tool, updated, record.system);
        if (wasRunning) await startMachine(calm, driver, tool, record);
        await rm(join(record.folder, next), { force: true });
        ctx.left('rollback', L(`The previous version was put back${wasRunning ? ' and started' : ''}. The data disk was not replaced.`, `已換返舊版本${wasRunning ? '並啟動' : ''}，資料磁碟冇換過。`));
        throw error;
      }
      const done = { ...updated, url: up.url, status: 'ready' };
      ctx.registry.update(record.id, done);
      await rm(join(record.folder, record.system), { force: true });
      const detail = L(`Updated to ${release.tag}.`, `已更新至 ${release.tag}。`);
      if (!wasRunning) {
        try {
          await stopMachine(ctx, driver, tool, done);
        } catch (error) {
          if (!(error instanceof StepError)) throw error;
          return { detail: L(`${detail.en} The machine is still running.`, `${detail['zh-HK']}部機仲喺度行緊。`), record: done };
        }
      }
      return { detail, record: done };
    },
    async duplicate(ctx, record) {
      return { values: { name: `${record.name}-copy`.slice(0, 40), cpus: String(record.cpus), memory: String(record.memory), network: record.network, dataGb: record.dataGb } };
    },
    async remove(ctx, record, { deleteData } = {}) {
      // A folder that is already gone leaves only the list entry.
      if (!(await exists(record.folder))) {
        const tool = await driver.find(ctx);
        if (tool) await driver.unregister(ctx, tool, record).catch(() => {});
        return {};
      }
      // Nothing was made in it, not even the note, so only the list entry goes.
      if (!(await readdir(record.folder)).length) {
        await rmdir(record.folder);
        return {};
      }
      await assertOwned(record);
      if (record.status !== 'data-kept') {
        const tool = await mustFind(ctx, driver);
        await stopMachine(ctx, driver, tool, record);
        await driver.unpublish?.(ctx, tool, record);
        await driver.unregister(ctx, tool, record);
      } else {
        const tool = await driver.find(ctx);
        if (tool) await driver.unregister(ctx, tool, record);
      }
      const mine = (name) => [record.system, SEED, CONSOLE, `${DATA_DISK}.part`].includes(name) || /^(system-appliance-\d+-[0-9a-f]{12}\.vmdk(\.part)?|vmware(-\d+)?\.log|mks(-\d+)?\.log|.*\.(lck|vmem|vmss|vmsn))$/.test(name)
        || [`${record.name}.vmx`, `${record.name}.vmxf`, `${record.name}.vmsd`, `${record.name}.nvram`, `${record.name}.vmx~`, `${record.name}.vbox`, `${record.name}.vbox-prev`, `${record.name}.scoreboard`, `${record.name}.plist`, 'nvram', 'Logs'].includes(name)
        || (deleteData && (name === DATA_DISK || name === OWNER_FILE));
      for (const name of await readdir(record.folder)) {
        if (mine(name)) await rm(join(record.folder, name), { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
      }
      await rmdir(record.folder).catch(() => {}); // only succeeds when nothing is left
      if (!deleteData) {
        ctx.log(`The data disk was kept: ${join(record.folder, DATA_DISK)}`);
        return { forget: false, record: { ...record, status: 'data-kept', url: '' }, detail: L(`The machine was removed. The data disk was kept at ${join(record.folder, DATA_DISK)}.`, `虛擬機已移除，資料磁碟保留喺 ${join(record.folder, DATA_DISK)}。`) };
      }
      const rest = await readdir(record.folder).catch(() => []);
      return { detail: rest.length ? L(`Removed. Files this app did not make were left in ${record.folder}.`, `已移除。唔係本程式整嘅檔案仲喺 ${record.folder}。`) : L('Removed.', '已移除。') };
    },
  };

  function removal(ctx, record) {
    return {
      removes: record.status === 'data-kept' ? [] : [{ kind: vmKind, name: record.name }, { kind: L('System disk and settings', '系統磁碟同設定'), name: record.folder }],
      data: [{ kind: diskKind, name: join(record.folder, DATA_DISK) }],
    };
  }

  return { id: driver.id, title, summary, detect, fields, plan, deploy, actions, removal, calls };
}
