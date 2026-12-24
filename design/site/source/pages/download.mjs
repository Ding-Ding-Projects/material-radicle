import { REPO, icon } from '../parts.mjs';

// Read from the releases when the boards were drawn. The site reads them again at build time.
const RELEASE = { desktop: 'desktop-v0.1.0-59-2c5572d0c4ec', appliance: 'appliance-48-d5b5f09ba36c', day: '2026-12-23' };
const url = (tag, file) => `${REPO}/releases/download/${tag}/${file}`;
const FILES = [
  ['Material-Radicle-0.1.0-Setup.exe', 'Windows installer', '119.2 MB', RELEASE.desktop],
  ['Material-Radicle-0.1.0-portable.exe', 'Windows, no installation', '76.2 MB', RELEASE.desktop],
  ['material-radicle-appliance.qcow2', 'Virtual machine disk', '663.7 MB', RELEASE.appliance],
  ['material-radicle-appliance.img.zst', 'USB stick or whole disk', '451.8 MB', RELEASE.appliance],
  ['Material-Radicle-Deploy-0.1.0-Setup.exe', 'Deploy app, installer', '130.8 MB', RELEASE.desktop],
  ['Material-Radicle-Deploy-0.1.0-portable.exe', 'Deploy app, no installation', '88.0 MB', RELEASE.desktop],
];
const button = (i, text) => `<a class="btn fill" href="${url(FILES[i][3], FILES[i][0])}">${icon.down}${text}</a>`;
const OPTS = [
  ['A Windows PC', 'The Windows app', 'Installs for your user account and opens from the Start menu. Radicle has no Windows node, so tell the app which node to use in Settings, Connect to a node.', button(0, 'Download the installer') + `<a class="go" href="${url(FILES[1][3], FILES[1][0])}">Or one portable file</a>`, [['Size', FILES[0][2]], ['Version', '0.1.0, build 59, ' + RELEASE.day], ['Signed', 'No. Windows may warn you before it opens. Check the file first.'], ['Tested', 'Built and released automatically. Not yet tried on a real Windows PC.']]],
  ['A computer with Docker', 'The Docker host', 'One container with a Radicle node, its HTTP service and the app. Set it up on the next page, where you choose who can open it.', `<a class="btn fill" href="Host.dc.html">Set up the Docker host</a>`, [['Image', 'ghcr.io/ding-ding-projects/material-radicle'], ['Tested', 'Every image is started and must answer from its node before it is published.']]],
  ['A virtual machine', 'The appliance disk', 'Attach it as the disk of a new machine and start it. After a while the console shows the address to open.', button(2, 'Download the disk image'), [['Size', FILES[2][2]], ['Needs', '2 processors and 2 GB of memory'], ['Works in', 'QEMU, Proxmox and virt-manager. Convert it for Hyper-V.'], ['Tested', 'Booted in a virtual machine before it is published.']]],
  ['A spare computer', 'The appliance on a USB stick', 'Unpack the file and write it to a whole USB stick or disk, then start the computer from it. Everything on that stick is replaced.', button(3, 'Download the USB image'), [['Size', FILES[3][2] + ', packed'], ['Needs', '2 processors and 2 GB of memory'], ['Tested', 'The same system as the virtual disk. The USB route itself has not been tried on a real computer.']]],
];

export const download = {
  title: 'Download: Material Radicle', current: 'Download',
  state: 'have: 0, file: 0',
  vals: OPTS.map((_, i) => `o${i}: s.have === ${i}, pickO${i}: () => this.setState({ have: ${i}, file: ${[0, 0, 2, 3][i]} }),`).join('\n') + FILES.slice(0, 4).map((_, i) => `\nf${i}: s.file === ${i}, pickF${i}: () => this.setState({ file: ${i} }),`).join('') + `
hash: ${JSON.stringify(FILES.map(([f]) => (f.endsWith('.exe') ? `certutil -hashfile ${f} SHA256` : `sha256sum ${f}`)))}[s.file], sums: ${JSON.stringify(FILES.map((f) => (f[3] === RELEASE.desktop ? 'SHA256SUMS.txt' : 'APPLIANCE-SHA256SUMS.txt')))}[s.file],`,
  body: `
<main><div class="wrap">
<div class="head-page"><h1 class="page">What do you have?</h1><p class="lead">Pick one and get one file. Or <a href="https://ding-ding-projects.github.io/material-radicle/app/">try the app in this browser</a> first, with sample data.</p></div>
<div class="pick"><div class="opts" role="group" aria-label="What do you have?">${OPTS.map(([t], i) => `<button type="button" aria-pressed="{{o${i}}}" onClick="{{pickO${i}}}"><i></i>${t}</button>`).join('')}</div>
<div aria-live="polite" style="min-width: 0">${OPTS.map(([, h, d, act, facts], i) => `<sc-if value="{{o${i}}}" hint-placeholder-val="{{ ${i === 0} }}"><div class="answer"><h2>${h}</h2><p style="font-size: 18px; max-width: 34em">${d}</p><div style="display: flex; flex-wrap: wrap; gap: 8px 24px; align-items: center">${act}</div><dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div></sc-if>`).join('')}</div></div>
</div>
<section class="check"><div class="wrap"><div style="display: grid; gap: 20px; align-content: start"><h2>Check the file before you open it</h2><p class="lead">The files are not signed yet. A checksum tells you that you got exactly what was published.</p></div>
<div style="display: grid; gap: 24px; min-width: 0"><div class="chips" role="group" aria-label="File">${['Installer', 'Portable', 'Virtual disk', 'USB image'].map((t, i) => `<button class="chip pale" type="button" aria-pressed="{{f${i}}}" onClick="{{pickF${i}}}">${t}</button>`).join('')}</div>
<div class="stepcmd"><p>Run this in the folder with the file</p><div class="cmd"><code>{{hash}}</code></div></div>
<p>Compare the result with the line for that file in <code>{{sums}}</code>, published beside it on the <a href="${REPO}/releases">releases page</a>. If one character is different, delete the file.</p></div></div></section>
<section class="run"><div class="wrap"><h2>Every file</h2>
<table class="files"><thead><tr><th scope="col">File</th><th scope="col" class="opt">For</th><th scope="col">Size</th></tr></thead><tbody>${FILES.map(([f, d, z, tag]) => `<tr><td><a href="${url(tag, f)}">${f}</a></td><td class="opt">${d}</td><td>${z}</td></tr>`).join('')}</tbody></table>
<p class="small muted" style="margin-top: 20px; max-width: 60em">Material Radicle Deploy is a separate Windows app that sets up a host for you with Docker on this computer or over SSH, or with the appliance in VMware or VirtualBox. The virtual machine route is tested with stand-in tools only, and USB, Raspberry Pi and AWS are not built yet, and it has not been tried on a real Windows PC. <a href="${REPO}/releases">All releases</a></p></div></section>
</main>`,
};
