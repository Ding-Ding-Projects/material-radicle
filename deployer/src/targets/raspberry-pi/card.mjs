// The first-boot settings written to the card's boot partition (cloud-init reads them there).
// No login account is created. JSON is valid YAML, so values never need escaping by hand.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { StepError, sleep } from '../../core/errors.mjs';
import { L } from '../../core/text.mjs';

export function cardFiles({ name, network, ssid, wifiPassword }) {
  const userData = { hostname: name, manage_etc_hosts: true, users: [], ssh_pwauth: false };
  const config = { version: 2, ethernets: { eth0: { dhcp4: true, optional: true } } };
  if (network === 'wifi') config.wifis = { wlan0: { dhcp4: true, optional: true, 'access-points': { [ssid]: { password: wifiPassword } } } };
  return { 'user-data': `#cloud-config\n${JSON.stringify(userData, null, 2)}\n`, 'network-config': `${JSON.stringify(config, null, 2)}\n` };
}

// Waits for Windows to open the new boot partition, writes both files and reads them back.
export async function writeCard(ctx, listVolumes, values, { tries = 30, delay = 1000 } = {}) {
  let root;
  for (let i = 0; i < tries && !root; i++) {
    const volume = (await listVolumes()).find((v) => v.label === 'system-boot' && v.letter);
    // config.txt is on every Raspberry Pi boot partition, so nothing else is ever written to.
    if (volume && existsSync(join(ctx.bootRoot(volume.letter), 'config.txt'))) root = ctx.bootRoot(volume.letter);
    else await sleep(delay, ctx.signal);
  }
  const failed = () => new StepError(L('The card was written and verified, but its name and network settings could not be saved on it.', '記憶卡寫好同核對咗，但名稱同網絡設定寫唔入去。'), {
    recovery: [L('Unplug the card, plug it in again and write it once more. Without the settings it starts as "material-radicle" on a network cable.', '拔出記憶卡再插返，再寫一次。冇設定嘅話，佢會用「material-radicle」呢個名、用網絡線啟動。')],
  });
  if (!root) throw failed();
  for (const [file, text] of Object.entries(cardFiles(values))) {
    await writeFile(join(root, file), text);
    if ((await readFile(join(root, file), 'utf8')) !== text) throw failed();
  }
}
