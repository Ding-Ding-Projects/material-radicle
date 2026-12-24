// What the USB drive and Raspberry Pi targets share: choosing a drive, writing it through the
// elevated writer, and finding the finished host on the network.
import { getImage } from '../../appliance/index.mjs';
import { StepError, CancelledError, throwIfCancelled } from '../../core/errors.mjs';
import { L } from '../../core/text.mjs';
import { listDisks, flash, diskKey, protectedLetters } from './flash.mjs';

export const gb = (bytes) => (bytes < 1e8 ? `${(bytes / 1e6).toFixed(1)} MB` : `${(bytes / 1e9).toFixed(bytes < 1e10 ? 1 : 0)} GB`);
export const serialTail = (disk) => String(disk.serial ?? '').slice(-4) || '????';
export const driveName = (disk) => `Disk ${disk.number}, ${disk.model}`;
export const confirmWords = (disk) => `disk ${disk.number}`;

export const REFUSALS = {
  'built-in': L('Built into this computer', '電腦內置'),
  system: L('Holds Windows', '裝住 Windows'),
  fixed: L('A fixed disk, not a removable drive', '固定磁碟，唔係可移除手指'),
  protected: L('In use: Windows, the page file or the downloaded image is on it', '使用緊：上面有 Windows、分頁檔或者下載咗嘅映像'),
  'read-only': L('Write protected', '防寫'),
  'too-small': L('Too small', '太細'),
};

export const diskFields = () => [
  { name: 'disk', type: 'hidden', label: L('Drive', '磁碟'), required: true },
  { name: 'confirm', type: 'hidden', label: L('Confirmation', '確認'), required: true },
];

// Drives built into the computer are never shown: there is nothing the person could do with them.
export async function drives(ctx, minBytes) {
  if (ctx.platform !== 'win32') throw new StepError(L('Writing drives works on Windows only.', '淨係 Windows 先寫到磁碟。'));
  const all = await listDisks(ctx, { protect: protectedLetters(ctx), minBytes });
  return all.filter((d) => d.refusal !== 'built-in' && d.refusal !== 'system').map((d) => ({ ...d, key: diskKey(d), tail: serialTail(d) }));
}

async function chosenDisk(ctx, key, minBytes) {
  const disk = (await drives(ctx, minBytes)).find((d) => d.key === key);
  if (!disk) {
    throw new StepError(L('The chosen drive is no longer there, or it changed. Nothing was erased.', '揀咗嘅磁碟唔見咗或者變咗。冇清除任何嘢。'), {
      recovery: [L('Press Look again and choose the drive once more.', '按「再搵一次」，重新揀磁碟。')],
    });
  }
  if (disk.refusal) throw new StepError(L(`This drive cannot be used: ${REFUSALS[disk.refusal]?.en ?? disk.refusal}.`, `用唔到呢個磁碟：${REFUSALS[disk.refusal]?.['zh-HK'] ?? disk.refusal}。`));
  return disk;
}

const losses = (disk) => disk.volumes.map((v) => `${v.label || 'no name'}${v.letter ? ` (${v.letter}:)` : ''}, ${gb(v.used)} used`).join('; ');

export async function planFlash(ctx, values, { minBytes, arch, extraSteps = [] }) {
  const disk = await chosenDisk(ctx, values.disk, minBytes);
  if (values.confirm.toLowerCase().replace(/\s+/g, ' ') !== confirmWords(disk)) {
    throw new StepError(L(`Type "${confirmWords(disk)}" in the confirmation box to erase that drive.`, `喺確認欄打「${confirmWords(disk)}」先可以清除呢個磁碟。`));
  }
  const name = `${driveName(disk)}, ${gb(disk.size)}, serial ending ${serialTail(disk)}`;
  return {
    steps: [
      { id: 'download', title: L('Get the appliance image', '攞裝置映像'), detail: L(`The newest published ${arch} image, checked against its published SHA-256`, `最新發佈嘅 ${arch} 映像，按公佈嘅 SHA-256 校驗`) },
      { id: 'check', title: L('Check the drive again', '再檢查磁碟'), detail: L('Same number, serial, size and connection as you chose', '編號、序號、容量同連接方式要同你揀嘅一樣') },
      { id: 'write', title: L('Erase and write', '清除並寫入'), detail: L('Windows asks for administrator permission first', 'Windows 會先問你攞系統管理員權限') },
      { id: 'verify', title: L('Read back and compare', '讀返出嚟核對'), detail: L('Every byte of the image', '映像嘅每一個位元組') },
      ...extraSteps,
    ],
    creates: [{ kind: L('Erased and rewritten drive', '清除並重寫嘅磁碟'), name }],
    warnings: [
      L(`Everything on ${name} will be erased and cannot be brought back.${disk.volumes.length ? ` You lose: ${losses(disk)}.` : ''}`, `${name} 上面所有資料會清除，冇得攞返。${disk.volumes.length ? `你會失去：${losses(disk)}。` : ''}`),
      L('If Windows later offers to format the drive, press Cancel: it cannot read the Linux partition.', '之後如果 Windows 問你要唔要格式化，請按取消：佢只係讀唔到 Linux 分割區。'),
    ],
    changeMind: L('Cancelling before the erase leaves the drive as it was. After the erase starts, the drive is unfinished until it is written again.', '清除之前取消，磁碟保持原狀。開始清除之後取消，就要重新寫入先用得。'),
    deployLabel: L(`Erase disk ${disk.number} and write`, `清除磁碟 ${disk.number} 並寫入`),
    danger: true,
    data: { disk },
  };
}

const PROBLEMS = {
  changed: L('This is not the drive you chose any more.', '呢個唔再係你揀嘅磁碟。'),
  refused: L('The writer refused this drive.', '寫入程式拒絕寫呢個磁碟。'),
  locked: L('A program is using the drive.', '有程式用緊呢個磁碟。'),
  image: L('The image file is missing or damaged.', '映像檔案唔見咗或者壞咗。'),
  write: L('Writing to the drive failed.', '寫入磁碟失敗。'),
  read: L('The drive could not be read back.', '讀唔返磁碟上面嘅資料。'),
  mismatch: L('What was read back differs from the image. The drive may be faulty or counterfeit.', '讀返出嚟同映像唔一樣。個磁碟可能壞咗或者係假貨。'),
  silent: L('The writer stopped without saying why.', '寫入程式冇講原因就停咗。'),
};

const RECOVERY = {
  locked: [L('Close File Explorer windows and programs that use the drive, then try again.', '閂咗用緊呢個磁碟嘅檔案總管視窗同程式，再試。')],
  image: [L('Delete the downloaded image in the download folder and try again.', '喺下載資料夾刪除映像再試。')],
  mismatch: [L('Use another drive or card.', '換另一隻手指或者記憶卡。')],
};

const moved = (done, total) => `${gb(done)} of ${gb(total)}`;

// Gets the image, checks the drive, then writes and verifies it. Returns the image used.
export async function writeImage(ctx, thePlan, { arch, minBytes }) {
  const { disk } = thePlan.data;
  let last = 0;
  ctx.step('download', 'running');
  const image = await getImage({
    arch, folder: ctx.settings.downloads, signal: ctx.signal, fetchImpl: ctx.fetch,
    onProgress: (done, total, stage) => {
      if (Date.now() - last < 400 && done < total) return;
      last = Date.now();
      ctx.step('download', 'running', L(`${stage === 'unpack' ? 'Unpacking' : 'Downloading'}: ${moved(done, total)}`, `${stage === 'unpack' ? '解壓緊' : '下載緊'}：${moved(done, total)}`), total ? done / total : undefined);
    },
  });
  ctx.step('download', 'done', L(`${image.version}, ${gb(image.bytes)}, checksum matched`, `${image.version}，${gb(image.bytes)}，校驗吻合`));

  ctx.step('check', 'running');
  await chosenDisk(ctx, disk.key, minBytes);
  throwIfCancelled(ctx.signal);
  ctx.step('check', 'done', `${driveName(disk)}, ${serialTail(disk)}`);

  ctx.step('write', 'running', L('Waiting for your answer to the Windows permission question', '等你回答 Windows 嘅權限問題'));
  const started = {};
  const speed = (stage, done) => {
    started[stage] ??= { at: Date.now(), done };
    const seconds = (Date.now() - started[stage].at) / 1000;
    return seconds > 1 ? ` · ${Math.round((done - started[stage].done) / 1e6 / seconds)} MB/s` : '';
  };
  const out = await flash(ctx, {
    image: { path: image.path, sha256: image.sha256, bytes: image.bytes },
    target: { kind: 'disk', number: disk.number, serial: disk.serial, size: disk.size, bus: disk.bus, model: disk.model, table: disk.table ?? '' },
    minBytes,
    protect: protectedLetters(ctx),
  }, {
    onMessage: (m) => {
      if (m.type === 'stage') {
        ctx.log(`writer: ${m.name}`);
        if (m.name === 'locking') ctx.step('write', 'running', L('Locking the drive', '鎖定磁碟'));
        if (m.name === 'erasing') ctx.left('disk', L(`${driveName(disk)} is erased and incomplete. It will not start a computer until it is written again.`, `${driveName(disk)} 已清除但未寫完。要重新寫入先可以開機。`));
        if (m.name === 'verifying') { ctx.step('write', 'done', L(gb(image.bytes), gb(image.bytes))); ctx.step('verify', 'running'); }
      } else if (m.type === 'progress' && (m.stage === 'writing' || m.stage === 'verifying')) {
        const id = m.stage === 'writing' ? 'write' : 'verify';
        const detail = `${moved(m.done, m.total)}${speed(id, m.done)}`;
        ctx.step(id, 'running', L(detail, detail), m.total ? m.done / m.total : undefined);
      }
    },
  });

  if (out.status === 'denied') {
    throw new StepError(L('Windows permission was not given. Nothing was erased.', '冇俾 Windows 權限。冇清除任何嘢。'), {
      code: out.exit, tail: out.message ? [out.message] : [], recovery: [L('Try again and answer Yes to the Windows question.', '再試一次，喺 Windows 問嘅時候答「是」。')],
    });
  }
  if (out.status === 'cancelled') throw new CancelledError();
  if (out.status !== 'done') {
    const erased = out.erased ? L('The drive is erased and incomplete.', '磁碟已清除但未完成。') : L('Nothing was erased.', '冇清除任何嘢。');
    if (out.erased) ctx.left('disk', L(`${driveName(disk)} is erased and incomplete.`, `${driveName(disk)} 已清除但未寫完。`));
    const what = PROBLEMS[out.code] ?? PROBLEMS.silent;
    throw new StepError(L(`${what.en} ${erased.en}`, `${what['zh-HK']}${erased['zh-HK']}`), {
      code: out.exit, tail: out.message ? [out.message] : [],
      recovery: RECOVERY[out.code] ?? [L('Check the drive is plugged in firmly, then write it again.', '檢查磁碟插實，再寫一次。')],
    });
  }
  ctx.left('disk', null);
  ctx.step('verify', 'done', L(`Read back ${gb(image.bytes)}: identical`, `讀返 ${gb(image.bytes)}：完全一樣`));
  return image;
}

export const recordFor = (disk, image, extra = {}) => ({
  name: `${disk.model} (${serialTail(disk)})`,
  version: image.version,
  drive: `${driveName(disk)}, ${gb(disk.size)}, serial ending ${serialTail(disk)}`,
  ...extra,
});

/* ---------- finding the written host ---------- */

// A full private IPv4 address, or a local name. A name of only digits, or starting 0x, is refused:
// it would be read as a number and could point anywhere on the internet.
const HOST = /^(?:10(?:\.\d{1,3}){3}|(?:192\.168|172\.(?:1[6-9]|2\d|3[01]))(?:\.\d{1,3}){2}|(?!0x)(?=[0-9-]*[a-z])[a-z0-9][a-z0-9-]{0,62}(?:\.local)?)$/i;
const PI_CARDS = /^(b8-27-eb|dc-a6-32|e4-5f-01|28-cd-c1|d8-3a-dd|2c-cf-67|88-a2-9e)/i;

// Tries one address the person typed or the app guessed. Found only when the host answers there.
export async function checkAddress(ctx, { address, id }) {
  const host = String(address ?? '').trim().replace(/^https?:\/\//i, '').replace(/(:8080)?\/?$/, '');
  if (!HOST.test(host)) throw new StepError(L('Type an address on your own network, such as 192.168.1.40 or name.local.', '打返你自己網絡入面嘅地址，例如 192.168.1.40 或者 name.local。'));
  const url = `http://${host.toLowerCase()}:8080`;
  const found = await ctx.health.check(url, { timeout: 4000 });
  if (found.ok && id && ctx.registry.get(String(id))) ctx.registry.update(String(id), { url });
  return { ok: found.ok, url, detail: found.detail };
}

// Devices this computer already knows about. Nothing is scanned.
export function raspberryPiNeighbours(text) {
  return [...String(text).matchAll(/^\s*(\d+\.\d+\.\d+\.\d+)\s+([0-9a-f]{2}(?:-[0-9a-f]{2}){5})\s/gim)].filter((m) => PI_CARDS.test(m[2])).map((m) => m[1]);
}

export const hostCalls = {
  check: checkAddress,
  async neighbours(ctx) {
    const out = await ctx.run('arp', ['-a'], { allowFail: true, quiet: true, timeout: 15_000 });
    return raspberryPiNeighbours(out.stdout);
  },
};

export const hostActions = {
  async health(ctx, record) {
    if (!record.url) return { ok: false, pending: true, detail: L('The address has not been found yet.', '仲未搵到地址。') };
    const found = await ctx.health.check(record.url);
    return { ok: found.ok, detail: found.detail, url: record.url };
  },
  // Removing only forgets the entry. The drive is not touched.
  async remove() { return {}; },
};

export const hostRemoval = (_ctx, record) => ({ removes: [{ kind: L('Entry in this list only; the drive is not touched', '淨係清單入面嘅紀錄；磁碟唔會郁'), name: record.name }], data: [] });

/* ---------- "what will be made", while still choosing ---------- */
export async function flashPreview(ctx, values, { minBytes, what, opens, after }) {
  const disk = values.disk ? (await drives(ctx, minBytes)).find((d) => d.key === values.disk) : null;
  return {
    suggested: {},
    stops: [
      { icon: 'album', label: L('Image', '映像'), value: L('Published appliance', '已發佈裝置映像'), detail: L('Checked against its published SHA-256', '按公佈嘅 SHA-256 校驗'), step: 'download' },
      { icon: 'usb', label: what, value: disk ? `${driveName(disk)}, ${gb(disk.size)}` : L('No drive chosen yet', '未揀磁碟'), detail: L('Everything on it is erased', '上面嘅資料全部清除'), step: 'write' },
      { icon: 'fact_check', label: L('Then', '跟住'), value: L('Reads it all back', '全部讀返出嚟'), detail: L('And compares every byte', '逐個位元組核對'), step: 'verify' },
      { icon: 'link', label: L('You open', '開啟位址'), value: opens, detail: after, step: 'address', pending: true },
    ],
  };
}
