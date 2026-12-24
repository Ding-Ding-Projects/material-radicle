// Writes the published arm64 appliance to a card for a Raspberry Pi 4 or 5.
import { publishedImage } from '../../appliance/index.mjs';
import { L } from '../../core/text.mjs';
import { StepError } from '../../core/errors.mjs';
import { diskFields, drives, planFlash, writeImage, recordFor, hostCalls, hostActions, hostRemoval, flashPreview } from '../usb/common.mjs';
import { hardwareKey } from '../usb/flash.mjs';
import { writeCard } from './card.mjs';

export const id = 'raspberry-pi';
export const title = L('Raspberry Pi', 'Raspberry Pi');
export const summary = L('Make an SD card that starts a Raspberry Pi 4 or 5 as a host.', '整一張 SD 卡，令 Raspberry Pi 4 或 5 做主機。');

// Sold as "16 GB or more"; real cards of that size hold a little less than 16 billion bytes.
const MIN_BYTES = 14e9;

export async function detect(ctx) {
  if (ctx.platform !== 'win32') return { available: false, why: L('Writing cards works on Windows only.', '淨係 Windows 先寫到記憶卡。'), facts: [] };
  let release;
  try {
    release = await publishedImage({ arch: 'arm64', fetchImpl: ctx.fetch, signal: AbortSignal.timeout(10_000) });
  } catch {
    return { available: false, why: L('Could not ask GitHub for the Raspberry Pi image. Check the internet connection, then check again.', '問唔到 GitHub 有冇 Raspberry Pi 映像。檢查網絡再試。'), facts: [] };
  }
  if (!release) return { available: false, why: L('No Raspberry Pi image has been published yet.', '仲未發佈 Raspberry Pi 映像。'), facts: [] };
  return { available: true, why: L('Needs an SD card or USB drive of 16 GB or more. Everything on it will be erased.', '要一張 16 GB 或以上嘅 SD 卡或者 USB 手指。上面所有資料會清除。'), facts: [[L('Image', '映像'), release.tag]] };
}

export const fields = () => [
  { name: 'name', type: 'text', label: L('Name', '名稱'), default: 'material-radicle', required: true, pattern: '[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?', patternHelp: L('use small letters, digits and hyphens.', '只可以用細楷字母、數字同連字號。'), help: L('Becomes its address on your network: name.local', '會成為佢喺你網絡嘅地址：名稱.local') },
  { name: 'network', type: 'select', label: L('Network', '網絡'), default: 'cable', options: [{ value: 'cable', label: L('Network cable (simplest)', '網絡線（最簡單）') }, { value: 'wifi', label: L('Wi-Fi', 'Wi-Fi') }] },
  { name: 'ssid', type: 'text', label: L('Wi-Fi name', 'Wi-Fi 名稱'), required: true, showIf: { name: 'network', equals: 'wifi' } },
  { name: 'wifiPassword', type: 'secret', label: L('Wi-Fi password', 'Wi-Fi 密碼'), required: true, pattern: '.{8,63}', patternHelp: L('needs 8 to 63 characters.', '要 8 至 63 個字元。'), help: L('Saved on the card only. This app does not keep it.', '只會存喺張卡度，呢個程式唔會保留。'), showIf: { name: 'network', equals: 'wifi' } },
  ...diskFields(),
];

export const calls = { ...hostCalls, list: (ctx) => drives(ctx, MIN_BYTES) };

export async function plan(ctx, values) {
  const made = await planFlash(ctx, values, {
    minBytes: MIN_BYTES, arch: 'arm64',
    extraSteps: [{ id: 'setup', title: L('Save the name and network on the card', '將名稱同網絡存入卡'), detail: L(`${values.name}, ${values.network === 'wifi' ? `Wi-Fi ${values.ssid}` : 'network cable'}`, `${values.name}，${values.network === 'wifi' ? `Wi-Fi ${values.ssid}` : '網絡線'}`) }],
  });
  made.warnings.push(L('The image was checked in an emulator, not on a real Raspberry Pi, before it was published.', '呢個映像發佈之前只喺模擬器測試過，未喺真 Raspberry Pi 上面試。'));
  // The password stays out of the plan that goes to the page.
  made.data.card = { name: values.name, network: values.network, ssid: values.ssid };
  return made;
}

export async function deploy(ctx, thePlan, values) {
  const image = await writeImage(ctx, thePlan, { minBytes: MIN_BYTES, arch: 'arm64' });
  const { disk, card } = thePlan.data;
  ctx.step('setup', 'running');
  try {
    await writeCard(ctx, async () => (await drives(ctx, MIN_BYTES)).find((d) => hardwareKey(d) === hardwareKey(disk))?.volumes ?? [], { ...card, wifiPassword: values.wifiPassword });
  } catch (error) {
    if (error instanceof StepError) ctx.left('card', L('The card holds a verified image with the default name and no Wi-Fi.', '張卡有核對咗嘅映像，但用緊預設名、冇 Wi-Fi。'));
    throw error;
  }
  ctx.step('setup', 'done');
  return {
    title: L('The card is ready', '張卡整好喇'),
    record: recordFor(disk, image, { hostName: card.name }),
    notes: [
      L('Unplug the card, put it in the Raspberry Pi and connect power. The first start takes several minutes.', '拔出張卡，插入 Raspberry Pi 再接電。第一次啟動要幾分鐘。'),
      L('Then open the address and create the first account right away: it becomes the owner.', '之後開個地址，即刻建立第一個帳戶：佢就係擁有者。'),
    ],
  };
}

export const actions = hostActions;
export const removal = hostRemoval;
export const preview = (ctx, values) => flashPreview(ctx, values, {
  minBytes: MIN_BYTES, what: L('Card', '記憶卡'),
  opens: `http://${values.name || 'material-radicle'}.local:8080`, after: L('A link once it answers', '回應咗先變連結'),
});
