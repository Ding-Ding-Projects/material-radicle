// Download: ask what the reader has, give one file, and say how to check it.
import { DEMO, IMAGE, REPO, esc, icon, t } from '../lib/html.mjs';

const mb = (bytes) => (bytes < 104858 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
const ALL = `${REPO}/releases`;

export function download(releases) {
  const find = (release, test) => release?.assets.find((a) => test(a.name));
  const installer = find(releases.desktop, (n) => /^Material-Radicle-[\d.]+-Setup\.exe$/.test(n));
  const portable = find(releases.desktop, (n) => /^Material-Radicle-[\d.]+-portable\.exe$/.test(n));
  const deb = find(releases.linux, (n) => /^Material-Radicle-[\d.]+-linux-amd64\.deb$/.test(n));
  const appimage = find(releases.linux, (n) => /^Material-Radicle-[\d.]+-linux-x86_64\.AppImage$/.test(n));
  const rpm = find(releases.linux, (n) => /^Material-Radicle-[\d.]+-linux-x86_64\.rpm$/.test(n));
  const disk = find(releases.appliance, (n) => n.endsWith('.qcow2'));
  const usb = find(releases.appliance, (n) => n.endsWith('.img.zst'));
  const button = (file, text, id = '') => (file ? `<a class="btn fill"${id} href="${esc(file.url)}">${icon.down}${text}</a>` : `<a class="btn fill" href="${ALL}">${icon.down}${t('Open the releases page', '去發佈頁')}</a>`);
  const facts = (release, file, more) => [
    ...(file ? [[t('File', '檔案'), `<code>${esc(file.name)}</code>`], [t('Size', '大細'), mb(file.size)], [t('Version', '版本'), `${esc(release.tag)}, ${release.date}`], ...(file.sha256 ? [['SHA-256', `<code class="sha">${file.sha256}</code>`]] : [])] : [[t('File', '檔案'), t('See the releases page. The list could not be read when this site was built.', '請睇發佈頁。建置網站嗰陣讀唔到清單。')]]),
    ...more,
  ];
  return ({ link }) => {
    const host = link('host');
    const options = [
      ['win', t('A Windows PC', 'Windows 電腦'), t('The Windows app', 'Windows 程式'), t('An installer for your user account. Radicle has no Windows node, so point the app at a node such as the Docker host.', '安裝喺你個使用者帳戶。Radicle 冇 Windows 節點，所以要指向一個節點，例如 Docker 主機。'), button(installer, t('Download the installer', '下載安裝版'), ' id="dl-main"') + '<span class="small muted" id="dl-version" aria-live="polite"></span>' + (portable ? `<a class="go" href="${esc(portable.url)}">${t('Or one portable file', '或者免安裝版')} (${mb(portable.size)})</a>` : ''), facts(releases.desktop, installer, [[t('Signed', '簽名'), t('No. Windows may warn you before it opens. Check the file first.', '冇。Windows 開之前可能會警告你，先核對個檔。')], [t('Tested', '測試'), t('Built and released automatically. Not yet tried on a real Windows PC.', '自動建置同發佈，未喺真 Windows 機試過。')]])],
      ['linux', t('A Linux PC', 'Linux 電腦'), t('The Linux app', 'Linux 程式'), t('A .deb for Ubuntu and Debian, an .rpm for Fedora, or an AppImage that runs anywhere. Radicle comes inside, and the app offers a newer Git if yours is too old.', 'Ubuntu 同 Debian 用 .deb，Fedora 用 .rpm，或者用 AppImage 喺邊度都行。Radicle 已經包埋，Git 太舊程式會幫你裝新版。'), button(deb, t('Download the .deb', '下載 .deb')) + (rpm ? `<a class="go" href="${esc(rpm.url)}">${t('Or the .rpm', '或者 .rpm')} (${mb(rpm.size)})</a>` : '') + (appimage ? `<a class="go" href="${esc(appimage.url)}">${t('Or the AppImage', '或者 AppImage')} (${mb(appimage.size)})</a>` : ''), facts(releases.linux, deb, [[t('Signed', '簽名'), t('No. Check the SHA-256 value.', '冇，請核對 SHA-256。')], [t('Tested', '測試'), t('Built and released automatically. Not yet tried on a real Linux desktop.', '自動建置同發佈，未喺真 Linux 桌面試過。')]])],
      ['docker', t('A computer with Docker', '有 Docker 嘅機'), t('The Docker host', 'Docker 主機'), t('One container with a Radicle node, its HTTP service and the app.', '一個容器，有齊 Radicle 節點、HTTP 服務同個程式。'), `<a class="btn fill" href="${host}">${t('Set up the Docker host', '開 Docker 主機')}</a>`, [[t('Image', '映像'), `<code>${IMAGE}</code>`], [t('Tested', '測試'), t('Every image is started and must answer from its node before it is published.', '每個映像發佈前都會開一次，節點有回應先算。')]]],
      ['vm', t('A virtual machine', '虛擬機'), t('The appliance disk', '開機磁碟'), t('Attach it as the disk of a new machine and start it. The console then shows the address to open.', '掛落一部新虛擬機做磁碟再開機，主控台會顯示要開嘅網址。'), button(disk, t('Download the disk image', '下載磁碟映像')), facts(releases.appliance, disk, [[t('Signed', '簽名'), t('No. Check the SHA-256 value.', '冇，請核對 SHA-256。')], [t('Tested', '測試'), t('Booted in a virtual machine before it is published.', '發佈前喺虛擬機開過機。')]])],
      ['usb', t('A spare computer', '閒置電腦'), t('The appliance on a USB stick', 'USB 手指版'), t('Unpack the file and write it to a whole USB stick or disk, then start the computer from it. Everything on that stick is replaced.', '解壓之後寫落成隻 USB 手指或者硬碟，再用佢開機。手指原本啲嘢會全部冇晒。'), button(usb, t('Download the USB image', '下載 USB 映像')), facts(releases.appliance, usb, [[t('Signed', '簽名'), t('No. Check the SHA-256 value.', '冇，請核對 SHA-256。')], [t('Tested', '測試'), t('The same system as the virtual disk. The USB route itself has not been tried on a real computer.', '同虛擬磁碟係同一個系統，USB 呢條路未喺真機試過。')]])],
    ];
    const files = [releases.desktop, releases.linux, releases.appliance].filter(Boolean).flatMap((r) => r.assets.map((a) => ({ ...a, tag: r.tag })));
    return {
      scripts: ['choose.js'],
      body: `<div class="wrap"><div class="head-page"><h1 class="page">${t('What do you have?', '你有啲乜？')}</h1><p class="lead">${t(`Pick one and get one file. Or <a href="${DEMO}">try the app in this browser</a> first, with sample data.`, `揀一樣，攞一個檔。或者先<a href="${DEMO}">喺瀏覽器試下</a>，用示範資料。`)}</p></div>
<div class="pick"><div class="opts" role="group" aria-label="What do you have?" data-yue-aria-label="你有乜嘢？">${options.map(([id, label], i) => `<button type="button" data-choose="${id}" aria-pressed="${i === 0}"><i></i>${label}</button>`).join('')}</div>
<div aria-live="polite" class="answers">${options.map(([id, , title, text, action, list]) => `<div class="answer" data-answer="${id}"><h2>${title}</h2><p>${text}</p><div class="acts">${action}</div><dl>${list.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`).join('\n')}</div></div></div>
<section class="check"><div class="wrap"><div><h2>${t('Check the file before you open it', '開之前先核對個檔')}</h2><p class="lead">${t('The files are not code signed. A checksum tells you that you got exactly what was published.', '啲檔案冇簽名。checksum 話到你知攞到嘅係咪原裝。')}</p></div>
<div><p>${t('Windows, in the folder with the file:', 'Windows，喺放住個檔嘅資料夾：')}</p><div class="cmd"><code>certutil -hashfile FILE SHA256</code></div><p>${t('Linux and macOS:', 'Linux 同 macOS：')}</p><div class="cmd"><code>sha256sum FILE</code></div>
<p>${t('Compare the result with the SHA-256 value on this page, or with the checksum file published beside the download. If one character is different, delete the file.', '將結果同呢頁嘅 SHA-256，或者下載旁邊嘅 checksum 檔比較。有一個字唔同就刪咗個檔。')}</p></div></div></section>
<section class="run"><div class="wrap"><h2>${t('Every file of the newest releases', '最新版本嘅全部檔案')}</h2>
${files.length ? `<div class="tablewrap" tabindex="0" role="region" aria-label="Files" data-yue-aria-label="檔案"><table class="files"><thead><tr><th scope="col">${t('File and SHA-256', '檔案同 SHA-256')}</th><th scope="col">${t('Size', '大小')}</th></tr></thead><tbody>${files.map((f) => `<tr><td><a href="${esc(f.url)}">${esc(f.name)}</a>${f.sha256 ? `<code class="sha">${f.sha256}</code>` : ''}</td><td>${mb(f.size)}</td></tr>`).join('')}</tbody></table></div>` : ''}
<p class="small muted" id="deploy">${t('Material Radicle Deploy is a separate Windows app that sets up a host for you, with Docker on this computer or over SSH, or with the appliance in VMware or VirtualBox. It can also create the owner account for a Docker host in advance. The virtual machine route is tested with stand-in tools only, USB, Raspberry Pi and AWS are not built yet, and it has not been tried on a real Windows PC. Its files are the ones with Deploy in the name.', 'Material Radicle Deploy 係另一個 Windows 程式，幫你喺呢部機或者經 SSH 用 Docker 開主機，又或者喺 VMware、VirtualBox 開虛擬機。仲可以預先開定 Docker 主機嘅擁有人戶口。虛擬機嗰條路只係用假工具測過；USB、Raspberry Pi 同 AWS 未整好；亦未喺真 Windows 機試過。檔名有 Deploy 嗰啲就係佢。')} <a href="${ALL}">${t('All releases', '全部發佈版本')}</a></p></div></section>`,
    };
  };
}
