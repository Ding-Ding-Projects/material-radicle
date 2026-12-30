// The front page, built from design/site (Main, HomePhone and HomeDark boards).
import { DEMO, IMAGE, esc, icon, t } from '../lib/html.mjs';
import { AREA_YUE } from '../lib/features.mjs';

export const DOCKER_RUN = `docker run -d --name material-radicle -p 127.0.0.1:8080:8080 -p 8776:8776 -v radicle-home:/radicle ${IMAGE}`;

export const home = (releases) => (ctx) => homePage(releases, ctx);

function homePage(releases, { link, data, base, size }) {
  const { features, areas, done } = data;
  const setup = releases.desktop?.assets.find((a) => /^Material-Radicle-[\d.]+-Setup\.exe$/.test(a.name));
  const partial = features.length - done;
  // Captures are taken at twice the size they are shown at.
  const shot = (name, alt, cls = '') => { const { width, height } = size(name); return `<img${cls ? ` class="${cls}"` : ''} src="${base}shots/${name}.webp" alt="${alt}" width="${width / 2}" height="${height / 2}"${cls ? ' loading="lazy"' : ''}>`; };
  const go = (key, label, hash) => `<a class="go" href="${link(key, hash)}">${label} ${icon.arrow}</a>`;
  const steps = [
    ['--alice', t('Alice pushes a patch', 'Alice 推一個補丁'), t('She commits in the Git page and presses Open a patch. No fork, no account on anyone’s server.', '佢喺 Git 頁提交，再撳 Open a patch。唔使分叉，唔使喺人哋伺服器開戶口。')],
    ['--bo', t('Bo reads it on his own copy', 'Bo 喺自己嗰份度睇'), t('His node fetches the patch. He reads the diff, then accepts or rejects it with a note.', '佢個節點攞到個補丁，佢睇完差異，再寫句說話接受或者拒絕。')],
    ['--chen', t('The merge reaches everyone', '合併之後人人都收到'), t('Alice merges and pushes. Every peer that seeds the repository fetches the result.', 'Alice 合併再推送，所有做緊種子嘅同伴都會攞到結果。')],
  ];
  const rows = [
    [t('In your browser', '瀏覽器入面'), t('The app with sample repositories. Nothing to install and no real repository is touched.', '程式配示範倉庫。唔使安裝，亦唔會掂任何真倉庫。'), 'no', t('Sample data, no node', '示範資料，冇節點'), `<a class="go" href="${DEMO}">${t('Try the app', '試用')} ${icon.arrow}</a>`],
    [t('Docker host', 'Docker 主機'), t('One container with a Radicle node, its HTTP service and the app, with an owner account to sign in.', '一個容器裝齊 Radicle 節點、HTTP 服務同程式，仲有擁有人戶口登入。'), 'yes', t('Runs a real node', '行真節點'), go('host', t('Set it up', '開始設定'))],
    [t('Appliance', '開機映像'), t('A disk image for a virtual machine or a USB stick that starts straight into the node and app.', '俾虛擬機或者 USB 手指用嘅磁碟映像，一開機就行節點同程式。'), 'yes', t('Runs a real node', '行真節點'), go('download', t('Get the image', '下載映像'))],
    [t('Windows app', 'Windows 程式'), t('An installer or a single portable file. Radicle has no Windows node, so point it at one.', '安裝程式或者單一免安裝檔。Radicle 冇 Windows 節點，所以要指向一個節點。'), 'no', t('Connects to a node', '連去節點'), go('download', t('Download', '下載'))],
  ];
  return `
<section class="hero">
<div class="wrap">
<h1 class="display">${t('Every peer keeps the whole repository.', '每個同伴，都有齊成個倉庫。')}</h1>
<div class="say">
<p class="lead">${t('Material Radicle is an app for Radicle, the peer-to-peer network for Git. Browse code, review patches and answer issues without a company in the middle.', 'Material Radicle 係 Radicle 嘅程式。Radicle 係點對點嘅 Git 網絡：睇代碼、審補丁、覆議題，中間唔使經任何公司。')}</p>
<div class="acts"><a class="btn fill dl-setup" href="${esc(setup?.url ?? link('download'))}">${icon.down}${t('Download for Windows', '下載 Windows 版')}</a><a class="btn line" href="${DEMO}">${t('Try it in your browser', '喺瀏覽器試下')}</a>${go('download', t('Linux, appliance and every file', 'Linux、開機映像同全部檔案'))}</div>
<p class="small muted dl-version" aria-live="polite">${setup ? `${t('Version', '版本')} ${esc(setup.name.match(/Material-Radicle-([\d.]+)-Setup/)[1])} · ${releases.desktop.date}` : ''}</p>
</div>
</div>
<div class="stage live" id="stage" role="img" aria-label="The same repository, demo-garden, open in Material Radicle on three peers: Alice and Bo on desktops, Chen on a phone. A patch Alice pushed is on all three." data-yue-aria-label="同一個倉庫 demo-garden，喺三個同伴嘅 Material Radicle 開住：Alice 同 Bo 用桌面電腦，Chen 用手機。Alice 推送嘅補丁三部機都有。">
<div class="wire"></div><i class="packet to-bo"></i><i class="packet to-chen"></i>
<div class="peer bo"><span class="stem"></span><span class="tag"><i></i>Bo <em>${t('fetched it', '攞到喇')}</em></span><div class="win">${shot('patch-bo', '')}</div></div>
<div class="peer alice"><span class="stem"></span><span class="tag"><i></i>Alice <em>${t('pushed a patch', '推咗補丁')}</em></span><div class="win">${shot('patch-alice', '')}</div></div>
<div class="peer chen"><span class="stem"></span><span class="tag"><i></i>Chen <em>${t('fetched it', '攞到喇')}</em></span><div class="win">${shot('patch-chen', '')}</div></div>
</div>
<div class="wrap"><div class="note"><span>${t('The real app on sample data. Each peer picked their own colour and theme.', '真程式，示範資料。每個同伴揀咗自己嘅顏色同主題。')}</span>
<button type="button" id="motion" aria-pressed="false" hidden><span class="m-pause">${icon.pause}${t('Pause motion', '暫停動畫')}</span><span class="m-play">${icon.play}${t('Play motion', '播放動畫')}</span></button></div></div>
</section>

<section class="story"><div class="wrap">
<div><h2>${t('A patch goes to people, not to a platform', '補丁交俾人，唔係交俾平台')}</h2>
<div class="steps" role="group" aria-label="Steps of a patch" data-yue-aria-label="補丁嘅步驟">${steps.map(([c, title, d], i) => `<button type="button" data-story="${i}" aria-pressed="${i === 0}" style="--c: var(${c})"><i></i><strong>${title}</strong><span>${d}</span></button>`).join('')}</div>
<p class="after-steps">${go('guide', t('Follow a patch step by step', '一步一步跟住個補丁行'))}</p></div>
<div class="show">
<figure class="on" data-fig="0"><div class="win">${shot('git-changes', 'The Git page of the app with one staged file, a commit box and an Open a patch button', 'whole')}</div></figure>
<figure data-fig="1"><div class="stack"><div class="win">${shot('crop-diff', 'The diff of a patch in the app: one line removed and three added in src/site.rs', 'big')}${shot('crop-diff-phone', 'The same diff on a phone', 'little')}</div><div class="win">${shot('crop-revision', 'Revision 1 by demo-alice, accepted by demo-bo with the note: Ship it once the wording matches', 'big')}${shot('crop-revision-phone', 'The same review on a phone', 'little')}</div></div></figure>
<figure data-fig="2"><div class="win">${shot('git-history', 'The history graph in the app, with the merged branch and the button Push to Radicle', 'whole')}</div></figure>
</div></div></section>

<section class="git"><div class="wrap">
<div class="head"><h2>${t('The Git you know, in the same window', '你識嘅 Git，同一個視窗入面')}</h2><div class="gitsay"><p class="lead">${t('Commit, branch and rebase a real checkout without leaving the app you review in.', '喺審補丁嗰個程式入面，直接對真嘅工作副本提交、開分支、變基。')}</p>
<p class="verbs">${['stage', 'commit', 'amend', 'branch', 'merge', 'rebase', 'stash', 'tag', 'cherry-pick', 'revert', 'blame', 'compare', 'worktree', 'submodule', 'push'].map((v) => `<span>${v}</span>`).join(' ')}</p></div></div>
<div class="win">${shot('git-history-dark', 'The app showing the history graph of a sample repository, with branches, authors and commit ids', 'whole')}</div>
</div></section>

<section class="run" id="run"><div class="wrap">
<h2>${t('Run it where you like', '鍾意喺邊度行都得')}</h2>
<ul class="ledger">${rows.map(([n, d, y, f, a]) => `<li><h3>${n}</h3><p class="muted">${d}</p><p class="fact ${y}"><i></i>${f}</p>${a}</li>`).join('')}
<li><h3>${t('One-click deploy', '一撳部署')}</h3><p class="muted">${t('A separate Windows app that sets up a host: Docker on this computer or over SSH, or the appliance in VMware or VirtualBox.', '另一個 Windows 程式，幫你開主機：喺呢部機或者經 SSH 用 Docker，又或者喺 VMware、VirtualBox 開虛擬機。')}</p><p class="fact no"><i></i>${t('USB, Raspberry Pi and AWS not built yet', 'USB、Raspberry Pi 同 AWS 未整好')}</p>${go('download', t('Get the deploy app', '下載部署程式'), '#deploy')}</li></ul>
<div class="cmd"><code id="home-cmd">${esc(DOCKER_RUN)}</code><button class="icon" type="button" data-copy="home-cmd">${icon.copy}<span aria-live="polite">${t('Copy', '複製')}</span></button></div>
<p class="small muted cmdnote">${t('This opens the app on the same computer only. The first account you create there becomes the owner.', '咁樣開，個程式只限本機。你喺度開嘅第一個戶口就係擁有人。')}</p>
</div></section>

<section class="tally"><div class="wrap">
<div class="say2"><h2>${t(`${done} of ${features.length} features work today`, `${features.length} 個功能入面，${done} 個今日用得`)}</h2>
<p class="lead">${t(`Each mark is one feature from the project’s checklist. Half marks work in part: ${partial} of them, and the list says what is missing.`, `每一粒係功能清單入面嘅一項。半粒代表做到一部分：有 ${partial} 項，清單寫明差啲乜。`)}</p>
${go('features', t('Search the whole list', '搜尋成張清單'))}</div>
<div class="tallies"><ul class="areas">${areas.map((a) => `<li><span>${AREA_YUE[a] && AREA_YUE[a] !== a ? t(a, AREA_YUE[a]) : a}</span><span class="marks">${features.filter((f) => f.area === a).map((f) => `<i${f.state === 'done' ? '' : ' class="half"'} title="${esc(f.name)}"></i>`).join('')}</span></li>`).join('')}</ul>
<p class="key small muted"><span class="marks"><i></i> ${t('Works', '用得')}</span><span class="marks"><i class="half"></i> ${t('Works in part', '部分用得')}</span></p></div>
</div></section>

<section class="meter-home"><div class="wrap"><h2>${t('Codex reset meter', 'Codex 重置計')}</h2>
<div class="companion" data-meter-card><p class="lead">${t('When the usage limits of Codex start again: the last global reset, an estimate, and your own two windows.', 'Codex 嘅用量上限幾時重新開始：上次全體重置、估計，同你自己嘅兩個時段。')}</p>
<p><a class="go" href="${link('settings')}#/meter">${t('Open the meter', '打開重置計')}</a> <span class="small muted">${t('Data', '資料')}: <a href="https://codex-reset.com/">codex-reset.com</a></span></p></div></div></section>

<section class="ask"><div class="wrap">
<h2>${t('What do you want to do?', '你想做乜？')}</h2>
<div class="tasks">
<a href="${link('docs', '') && link('docs').replace(/index\.html$/, 'patches.html')}"><strong>${t('Review a patch someone sent me', '審人哋交俾我嘅補丁')}</strong><span>${t('Read the diff, leave a note, accept or reject.', '睇差異、留言、接受或者拒絕。')}</span>${icon.arrow}</a>
<a href="${link('host')}"><strong>${t('Keep a copy of a repository online', '令一個倉庫長期喺線')}</strong><span>${t('Start a node and seed it, at home or on a server.', '喺屋企或者伺服器開節點做種子。')}</span>${icon.arrow}</a>
<a href="${link('docs', '') && link('docs').replace(/index\.html$/, 'repositories.html')}"><strong>${t('Put an existing Git repository on the network', '將現有 Git 倉庫放上網絡')}</strong><span>${t('Share a local folder with rad init, from the app.', '喺程式入面用 rad init 分享本機資料夾。')}</span>${icon.arrow}</a>
</div></div></section>`;
}
