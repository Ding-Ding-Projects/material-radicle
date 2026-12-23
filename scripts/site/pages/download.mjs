// Download: ask what the reader has, give one file, and say how to check it.
import { DEMO, IMAGE, REPO, esc, icon, t } from '../lib/html.mjs';

const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
const ALL = `${REPO}/releases`;

export function download(releases) {
  const find = (release, test) => release?.assets.find((a) => test(a.name));
  const installer = find(releases.desktop, (n) => /Setup\.exe$/i.test(n));
  const portable = find(releases.desktop, (n) => /portable\.exe$/i.test(n));
  const disk = find(releases.appliance, (n) => n.endsWith('.qcow2'));
  const usb = find(releases.appliance, (n) => n.endsWith('.img.zst'));
  const button = (file, text) => (file ? `<a class="btn fill" href="${esc(file.url)}">${icon.down}${text}</a>` : `<a class="btn fill" href="${ALL}">${icon.down}${t('Open the releases page', '去發佈頁')}</a>`);
  const facts = (release, file, more) => [
    ...(file ? [['File', `<code>${esc(file.name)}</code>`], ['Size', mb(file.size)], ['Version', `${esc(release.tag)}, ${release.date}`], ...(file.sha256 ? [['SHA-256', `<code class="sha">${file.sha256}</code>`]] : [])] : [['File', 'See the releases page. The list could not be read when this site was built.']]),
    ...more,
  ];
  return ({ link }) => {
    const host = link('host');
    const options = [
      ['win', t('A Windows PC', 'Windows 電腦'), 'The Windows app', 'An installer for your user account. Radicle has no Windows node, so point the app at a node such as the Docker host.', button(installer, t('Download the installer', '下載安裝版')) + (portable ? `<a class="go" href="${esc(portable.url)}">${t('Or one portable file', '或者免安裝版')} (${mb(portable.size)})</a>` : ''), facts(releases.desktop, installer, [['Signed', 'No. Windows may warn you before it opens. Check the file first.'], ['Tested', 'Built and released automatically. Not yet tried on a real Windows PC.']])],
      ['docker', t('A computer with Docker', '有 Docker 嘅機'), 'The Docker host', 'One container with a Radicle node, its HTTP service and the app.', `<a class="btn fill" href="${host}">${t('Set up the Docker host', '開 Docker 主機')}</a>`, [['Image', `<code>${IMAGE}</code>`], ['Tested', 'Every image is started and must answer from its node before it is published.']]],
      ['vm', t('A virtual machine', '虛擬機'), 'The appliance disk', 'Attach it as the disk of a new machine and start it. The console then shows the address to open.', button(disk, t('Download the disk image', '下載磁碟映像')), facts(releases.appliance, disk, [['Signed', 'No. Check the SHA-256 value.'], ['Tested', 'Booted in a virtual machine before it is published.']])],
      ['usb', t('A spare computer', '閒置電腦'), 'The appliance on a USB stick', 'Unpack the file and write it to a whole USB stick or disk, then start the computer from it. Everything on that stick is replaced.', button(usb, t('Download the USB image', '下載 USB 映像')), facts(releases.appliance, usb, [['Signed', 'No. Check the SHA-256 value.'], ['Tested', 'The same system as the virtual disk. The USB route itself has not been tried on a real computer.']])],
    ];
    const files = [releases.desktop, releases.appliance].filter(Boolean).flatMap((r) => r.assets.map((a) => ({ ...a, tag: r.tag })));
    return {
      scripts: ['choose.js'],
      body: `<div class="wrap"><div class="head-page"><h1 class="page">${t('What do you have?', '你有啲乜？')}</h1><p class="lead">${t(`Pick one and get one file. Or <a href="${DEMO}">try the app in this browser</a> first, with sample data.`, `揀一樣，攞一個檔。或者先<a href="${DEMO}">喺瀏覽器試下</a>，用示範資料。`)}</p></div>
<div class="pick"><div class="opts" role="group" aria-label="What do you have?">${options.map(([id, label], i) => `<button type="button" data-choose="${id}" aria-pressed="${i === 0}"><i></i>${label}</button>`).join('')}</div>
<div aria-live="polite" class="answers">${options.map(([id, , title, text, action, list]) => `<div class="answer" data-answer="${id}"><h2>${title}</h2><p>${text}</p><div class="acts">${action}</div><dl>${list.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`).join('\n')}</div></div></div>
<section class="check"><div class="wrap"><div><h2>${t('Check the file before you open it', '開之前先核對個檔')}</h2><p class="lead">${t('The files are not code signed. A checksum tells you that you got exactly what was published.', '啲檔案冇簽名。checksum 話到你知攞到嘅係咪原裝。')}</p></div>
<div><p>Windows, in the folder with the file:</p><div class="cmd"><code>certutil -hashfile FILE SHA256</code></div><p>Linux and macOS:</p><div class="cmd"><code>sha256sum FILE</code></div>
<p>Compare the result with the SHA-256 value on this page, or with the checksum file published beside the download. If one character is different, delete the file.</p></div></div></section>
<section class="run"><div class="wrap"><h2>${t('Every file of the newest releases', '最新版本嘅全部檔案')}</h2>
${files.length ? `<div class="tablewrap" tabindex="0" role="region" aria-label="Files"><table class="files"><thead><tr><th scope="col">File and SHA-256</th><th scope="col">Size</th></tr></thead><tbody>${files.map((f) => `<tr><td><a href="${esc(f.url)}">${esc(f.name)}</a>${f.sha256 ? `<code class="sha">${f.sha256}</code>` : ''}</td><td>${mb(f.size)}</td></tr>`).join('')}</tbody></table></div>` : ''}
<p class="small muted">A one-click app that sets up the Docker host for you is being built. It is not released yet, so it is not in this list. <a href="${ALL}">All releases</a></p></div></section>`,
    };
  };
}
