// Host it yourself: the Docker command writes itself from three choices.
import { IMAGE, REPO, icon, t } from '../lib/html.mjs';

const START = ['docker run -d --name material-radicle', '-e RAD_ALIAS=my-node', '-p 127.0.0.1:8080:8080', '-p 8776:8776', '-v radicle-home:/radicle', '--restart unless-stopped', IMAGE];

export function host({ base, link }) {
  const seg = (name, label, options) => `<div class="field"><span>${label}</span><div class="switch" role="group" aria-label="${name === 'open' ? 'Who can open the app? 邊個開得到' : 'Can other nodes connect? 其他節點連唔連得入'}">${options.map(([v, text], i) => `<button type="button" data-host="${name}" data-value="${v}" aria-pressed="${i === 0}">${text}</button>`).join('')}</div>`;
  return {
    scripts: ['host.js'],
    body: `<div class="wrap"><div class="head-page"><h1 class="page">${t('Keep a copy online', '長期留一份喺線上')}</h1><p class="lead">${t('Run a node and the repositories you seed stay reachable, also when their author is asleep. You need a computer with Docker that stays on.', '開個節點，你做種嘅倉庫就一直搵到，作者瞓咗都得。要一部長開、裝咗 Docker 嘅機。')}</p></div>
<div class="maker"><div class="form">
<div class="field"><label for="alias">${t('What should peers call your node?', '同伴點稱呼你個節點？')}</label><input id="alias" type="text" maxlength="32" autocomplete="off" spellcheck="false" value="my-node"><p>${t('Letters, numbers, dots, dashes and underscores.', '字母、數字、點、連字號同底線。')}</p></div>
${seg('open', t('Who can open the app?', '邊個開得到個程式？'), [['here', t('This computer', '呢部電腦')], ['network', t('My network', '我個網絡')]])}<p data-when="here">${t('Open it at http://localhost:8080 on the same computer.', '喺同一部機開 http://localhost:8080。')}</p><div class="warn" data-when="network" hidden><strong>${t('Create the owner account first', '先開擁有人戶口')}</strong><p>${t('The first account that registers becomes the owner, so open the Account page before anyone else can. The app speaks plain HTTP: use a network you trust, and never put this port on the internet.', '第一個登記嘅戶口就係擁有人，所以要快過人哋開 Account 頁。個程式行普通 HTTP：只喺信得過嘅網絡用，千祈唔好將呢個埠開出互聯網。')}</p></div></div>
${seg('peers', t('Can other nodes connect to yours?', '其他節點連唔連得入嚟？'), [['yes', t('Yes', '可以')], ['no', t('No', '唔可以')]])}<p data-when="yes">${t('Uses port 8776. For peers outside your home, forward that port in your router.', '用 8776 埠。屋企以外嘅同伴要連入嚟，就喺路由器轉發呢個埠。')}</p><p data-when="no" hidden>${t('Your node still connects out and fetches. It only stops accepting calls.', '你個節點照樣可以連出去擷取，只係唔再接受人哋連入嚟。')}</p></div>
</div>
<div class="paper"><pre id="host-cmd" data-copy-text="${START.join(' ')}" tabindex="0">${START.map((l, i) => `<span>${i ? '  ' : ''}${l}</span>`).join('\n')}</pre><div class="foot2"><span>${t('Copied as one line, for any shell.', '抄出嚟係一行，邊個 shell 都用得。')}</span><button class="btn" type="button" data-copy="host-cmd">${icon.copy}<span aria-live="polite">${t('Copy the command', '抄指令')}</span></button></div></div></div></div>
<section class="after"><div class="wrap"><div><h2>${t('What happens next', '跟住會點')}</h2><ol>
<li><h3>${t('It makes an identity', '佢會開一個身分')}</h3><p>${t('The first start creates a Radicle key with the name you chose.', '第一次開機會用你揀嘅名開一條 Radicle key。')}</p></li>
<li><h3>${t('You create the owner account', '你開擁有人戶口')}</h3><p>${t('Open the app and use the Account page. Actions need the owner to be signed in.', '打開程式，去 Account 頁。要擁有人登入咗先做到操作。')}</p></li>
<li><h3>${t('You seed something', '你做種')}</h3><p>${t('The Nodes page says whether the node is running. Then open a repository and press Seed.', 'Nodes 頁會話你知節點有冇行緊。跟住開個倉庫，撳 Seed。')}</p></li></ol></div>
<div class="shotbox"><div class="win"><img src="${base}shots/nodes.webp" alt="The Nodes page of the app on sample data" data-yue-alt="程式嘅節點頁，用緊範例資料" loading="lazy"></div></div></div></section>
<section class="keep"><div class="wrap"><h2>${t('Looking after it', '點樣打理')}</h2><div class="qa">
<div><h3>${t('Update it', '更新')}</h3><p class="muted">${t('Get the new image, remove the old container and run your command again. Your data is in the volume, not in the container.', '攞新映像，刪舊容器，再行一次你條指令。啲資料喺 volume，唔喺容器入面。')}</p><div class="cmd"><code>docker pull ${IMAGE}<br>docker rm -f material-radicle</code></div></div>
<div><h3>${t('Back it up', '備份')}</h3><p class="muted">${t('The volume <code>radicle-home</code> holds your key and every repository. Without the key you cannot be the same person again, so keep a copy somewhere safe.', 'volume <code>radicle-home</code> 裝住你條 key 同所有倉庫。冇咗條 key，你就做唔返同一個人，所以要擺份副本喺安全地方。')}</p></div>
<div><h3>${t('Protect the key', '保護條 key')}</h3><p class="muted">${t('Set <code>RAD_PASSPHRASE</code> in your shell and add <code>-e RAD_PASSPHRASE</code> to the command. The first start encrypts the key, and every new container needs the same passphrase.', '喺 shell 設定 <code>RAD_PASSPHRASE</code>，指令加 <code>-e RAD_PASSPHRASE</code>。第一次開機會將條 key 加密，之後每個新容器都要用同一個密碼。')}</p></div>
<div><h3>${t('Prefer a file?', '想用檔案？')}</h3><p class="muted">${t('The repository has a Compose file that opens the app to your network, so read the warning above first.', '倉庫有個 Compose 檔，會將程式開放俾你個網絡，所以要先睇上面嘅警告。')}</p><a class="go" href="${REPO}/blob/main/docker/docker-compose.yml">docker-compose.yml ${icon.arrow}</a></div>
<div><h3>${t('Every setting', '全部設定')}</h3><p class="muted">${t('Variables, ports, what can go wrong and security.', '變數、埠、會出乜事同保安。')}</p><a class="go" href="${link('docs').replace('index.html', 'docker-host.html')}">${t('Read the guide', '睇指南')} ${icon.arrow}</a></div>
<div><h3>${t('One click instead', '想一撳搞掂？')}</h3><p class="muted">${t('Material Radicle Deploy, a separate Windows app, does this for you with Docker on this computer or over SSH.', 'Material Radicle Deploy 係另一個 Windows 程式，幫你喺呢部機或者經 SSH 用 Docker 搞掂。')}</p><a class="go" href="${link('download', '#deploy')}">${t('Get the deploy app', '下載部署程式')} ${icon.arrow}</a></div>
</div></div></section>`,
  };
}
