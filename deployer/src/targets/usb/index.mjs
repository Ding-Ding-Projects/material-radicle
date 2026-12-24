// Writes the appliance to a removable drive that starts a 64-bit PC as a Material Radicle host.
import { L } from '../../core/text.mjs';
import { diskFields, drives, planFlash, writeImage, recordFor, driveName, hostCalls, hostActions, hostRemoval, flashPreview } from './common.mjs';

export const id = 'usb';
export const title = L('USB drive', 'USB 手指');
export const summary = L('Write the appliance to a USB drive that starts another computer.', '將裝置映像寫入 USB 手指，用嚟開另一部電腦。');

// The unpacked image is about 12.9 GB.
const MIN_BYTES = 12 * 2 ** 30;

export async function detect(ctx) {
  if (ctx.platform !== 'win32') return { available: false, why: L('Writing drives works on Windows only.', '淨係 Windows 先寫到磁碟。'), facts: [] };
  const usable = (await drives(ctx, MIN_BYTES)).filter((d) => !d.refusal);
  return {
    available: true,
    why: usable.length
      ? L(`${usable.length} removable ${usable.length === 1 ? 'drive' : 'drives'} can be written.`, `有 ${usable.length} 個可移除磁碟寫得。`)
      : L('Plug in a USB drive of 16 GB or more. Everything on it will be erased.', '插入 16 GB 或以上嘅 USB 手指。上面所有資料會清除。'),
    facts: [],
  };
}

export const fields = () => diskFields();
export const calls = { ...hostCalls, list: (ctx) => drives(ctx, MIN_BYTES) };
export const plan = (ctx, values) => planFlash(ctx, values, { minBytes: MIN_BYTES, arch: 'x86_64' });

export async function deploy(ctx, thePlan) {
  const image = await writeImage(ctx, thePlan, { minBytes: MIN_BYTES, arch: 'x86_64' });
  const { disk } = thePlan.data;
  return {
    title: L('The drive is ready', '手指整好喇'),
    record: recordFor(disk, image),
    notes: [
      L(`${driveName(disk)} is written and verified. You can unplug it.`, `${driveName(disk)} 已寫好同核對咗，可以拔出嚟。`),
      L('Start a 64-bit PC from it with a network cable plugged in. Its screen shows the address to open.', '插上網絡線，用呢隻手指開一部 64 位元電腦。螢幕會顯示要開嘅地址。'),
      L('Open that address and create the first account right away: it becomes the owner.', '開嗰個地址，即刻建立第一個帳戶：佢就係擁有者。'),
    ],
  };
}

export const actions = hostActions;
export const removal = hostRemoval;
export const preview = (ctx, values) => flashPreview(ctx, values, {
  minBytes: MIN_BYTES, what: L('Writes to', '寫入'),
  opens: L('The address on the PC screen', '電腦螢幕上嘅地址'), after: L('After the PC starts from the drive', '電腦由手指開機之後'),
});
