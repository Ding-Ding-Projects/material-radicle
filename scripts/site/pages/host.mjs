// Host it yourself: the Docker command writes itself from three choices.
import { IMAGE, REPO, icon, t } from '../lib/html.mjs';

const START = ['docker run -d --name material-radicle', '-e RAD_ALIAS=my-node', '-p 127.0.0.1:8080:8080', '-p 8776:8776', '-v radicle-home:/radicle', '--restart unless-stopped', IMAGE];

export function host({ base, link }) {
  const seg = (name, label, options) => `<div class="field"><span>${label}</span><div class="switch" role="group" aria-label="${name}">${options.map(([v, text], i) => `<button type="button" data-host="${name}" data-value="${v}" aria-pressed="${i === 0}">${text}</button>`).join('')}</div>`;
  return {
    scripts: ['host.js'],
    body: `<div class="wrap"><div class="head-page"><h1 class="page">${t('Keep a copy online', '長期留一份喺線上')}</h1><p class="lead">${t('Run a node and the repositories you seed stay reachable, also when their author is asleep. You need a computer with Docker that stays on.', '開個節點，你做種嘅倉庫就一直搵到，作者瞓咗都得。要一部長開、裝咗 Docker 嘅機。')}</p></div>
<div class="maker"><div class="form">
<div class="field"><label for="alias">What should peers call your node?</label><input id="alias" type="text" maxlength="32" autocomplete="off" spellcheck="false" value="my-node"><p>Letters, numbers, dots, dashes and underscores.</p></div>
${seg('open', 'Who can open the app?', [['here', 'This computer'], ['network', 'My network']])}<p data-when="here">Open it at http://localhost:8080 on the same computer.</p><div class="warn" data-when="network" hidden><strong>Create the owner account first</strong><p>The first account that registers becomes the owner, so open the Account page before anyone else can. The app speaks plain HTTP: use a network you trust, and never put this port on the internet.</p></div></div>
${seg('peers', 'Can other nodes connect to yours?', [['yes', 'Yes'], ['no', 'No']])}<p data-when="yes">Uses port 8776. For peers outside your home, forward that port in your router.</p><p data-when="no" hidden>Your node still connects out and fetches. It only stops accepting calls.</p></div>
</div>
<div class="paper"><pre id="host-cmd" data-copy-text="${START.join(' ')}" tabindex="0">${START.map((l, i) => `<span>${i ? '  ' : ''}${l}</span>`).join('\n')}</pre><div class="foot2"><span>Copied as one line, for any shell.</span><button class="btn" type="button" data-copy="host-cmd">${icon.copy}<span aria-live="polite">${t('Copy the command', '抄指令')}</span></button></div></div></div></div>
<section class="after"><div class="wrap"><div><h2>${t('What happens next', '跟住會點')}</h2><ol>
<li><h3>It makes an identity</h3><p>The first start creates a Radicle key with the name you chose.</p></li>
<li><h3>You create the owner account</h3><p>Open the app and use the Account page. Actions need the owner to be signed in.</p></li>
<li><h3>You seed something</h3><p>The Nodes page says whether the node is running. Then open a repository and press Seed.</p></li></ol></div>
<div class="shotbox"><div class="win"><img src="${base}shots/nodes.webp" alt="The Nodes page of the app on sample data" loading="lazy"></div></div></div></section>
<section class="keep"><div class="wrap"><h2>${t('Looking after it', '點樣打理')}</h2><div class="qa">
<div><h3>Update it</h3><p class="muted">Get the new image, remove the old container and run your command again. Your data is in the volume, not in the container.</p><div class="cmd"><code>docker pull ${IMAGE}<br>docker rm -f material-radicle</code></div></div>
<div><h3>Back it up</h3><p class="muted">The volume <code>radicle-home</code> holds your key and every repository. Without the key you cannot be the same person again, so keep a copy somewhere safe.</p></div>
<div><h3>Protect the key</h3><p class="muted">Set <code>RAD_PASSPHRASE</code> in your shell and add <code>-e RAD_PASSPHRASE</code> to the command. The first start encrypts the key, and every new container needs the same passphrase.</p></div>
<div><h3>Prefer a file?</h3><p class="muted">The repository has a Compose file that opens the app to your network, so read the warning above first.</p><a class="go" href="${REPO}/blob/main/docker/docker-compose.yml">docker-compose.yml ${icon.arrow}</a></div>
<div><h3>Every setting</h3><p class="muted">Variables, ports, what can go wrong and security.</p><a class="go" href="${link('docs').replace('index.html', 'docker-host.html')}">${t('Read the guide', '睇指南')} ${icon.arrow}</a></div>
<div><h3>One click instead</h3><p class="muted">A Windows app that does all of this for you is being built. It is not released yet.</p></div>
</div></div></section>`,
  };
}
