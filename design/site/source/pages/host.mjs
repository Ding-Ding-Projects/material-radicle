import { REPO, icon } from '../parts.mjs';

export const host = {
  title: 'Host it yourself: Material Radicle', current: 'Host',
  state: "alias: 'my-node', open: 0, peers: true, copied: false",
  vals: `...(() => {
const alias = s.alias.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 32) || 'material-radicle';
const app = s.open === 0 ? '127.0.0.1:8080:8080' : '8080:8080';
const lines = ['docker run -d --name material-radicle', '-e RAD_ALIAS=' + alias, '-p ' + app, ...(s.peers ? ['-p 8776:8776'] : []), '-v radicle-home:/radicle', '--restart unless-stopped', 'ghcr.io/ding-ding-projects/material-radicle:latest'];
return { lines: lines.map((t, i) => ({ t: (i ? '  ' : '') + t })),
copy: () => { navigator.clipboard?.writeText(lines.join(' ')).catch(() => {}); this.setState({ copied: true }); setTimeout(() => this.setState({ copied: false }), 2000); } };
})(),
alias: s.alias, onAlias: (e) => this.setState({ alias: e.target.value }),
here: s.open === 0, net: s.open === 1, pickHere: () => this.setState({ open: 0 }), pickNet: () => this.setState({ open: 1 }),
peers: s.peers, alone: !s.peers, pickPeers: () => this.setState({ peers: true }), pickAlone: () => this.setState({ peers: false }),
copyLabel: s.copied ? 'Copied' : 'Copy the command',`,
  body: `
<main><div class="wrap">
<div class="head-page"><h1 class="page">Keep a copy online</h1><p class="lead">Run a node and the repositories you seed stay reachable, also when their author is asleep. You need a computer with Docker that stays on.</p></div>
<div class="maker"><div class="form">
<div class="field"><label for="alias">What should peers call your node?</label><input id="alias" type="text" maxlength="32" autocomplete="off" spellcheck="false" value="{{alias}}" onChange="{{onAlias}}"><p>Letters, numbers, dots and dashes. You can change it later in the app.</p></div>
<div class="field"><span>Who can open the app?</span><div class="switch" style="justify-self: start" role="group" aria-label="Who can open the app?"><button type="button" aria-pressed="{{here}}" onClick="{{pickHere}}">This computer</button><button type="button" aria-pressed="{{net}}" onClick="{{pickNet}}">My network</button></div>
<sc-if value="{{here}}" hint-placeholder-val="{{ true }}"><p>Open it at http://localhost:8080 on the same computer.</p></sc-if>
<sc-if value="{{net}}" hint-placeholder-val="{{ false }}"><div class="warn"><strong>Create the owner account first</strong><p>The first account that registers becomes the owner, so open the Account page before anyone else can. The app speaks plain HTTP: use a network you trust, and never put this port on the internet.</p></div></sc-if></div>
<div class="field"><span>Can other nodes connect to yours?</span><div class="switch" style="justify-self: start" role="group" aria-label="Can other nodes connect to yours?"><button type="button" aria-pressed="{{peers}}" onClick="{{pickPeers}}">Yes</button><button type="button" aria-pressed="{{alone}}" onClick="{{pickAlone}}">No</button></div>
<sc-if value="{{peers}}" hint-placeholder-val="{{ true }}"><p>Uses port 8776. For peers outside your home, forward that port in your router.</p></sc-if><sc-if value="{{alone}}" hint-placeholder-val="{{ false }}"><p>Your node still connects out and fetches. It only stops accepting calls.</p></sc-if></div>
</div>
<div class="paper"><pre aria-live="polite"><sc-for list="{{lines}}" as="l" hint-placeholder-count="7"><div>{{l.t}}</div></sc-for></pre><div class="foot2"><span>Copied as one line, for any shell.</span><button class="btn" type="button" onClick="{{copy}}">${icon.copy}<span aria-live="polite">{{copyLabel}}</span></button></div></div></div>
</div>
<section class="after"><div class="wrap"><div><h2 style="margin-bottom: 36px">What happens next</h2><ol>
<li><h3>It makes an identity</h3><p>The first start creates a Radicle key with the name you chose.</p></li>
<li><h3>The node starts</h3><p>It announces itself, finds peers and waits for something to seed.</p></li>
<li><h3>You open the app</h3><p>The Nodes page says whether the node is running. Then open a repository and press Seed.</p></li></ol></div>
<div class="shotbox"><div class="win"><img src="./shots/nodes.webp" alt="The Nodes page of the app, showing a running node and its connected peers. Sample data." width="1280" height="860"></div></div></div></section>
<section class="keep"><div class="wrap"><h2>Looking after it</h2><div class="qa">
<div><h3>Update it</h3><p class="muted">Get the new image, remove the old container and run your command again. Your data is in the volume, not in the container.</p><div class="cmd"><code>docker pull ghcr.io/ding-ding-projects/material-radicle:latest<br>docker rm -f material-radicle</code></div></div>
<div><h3>Back it up</h3><p class="muted">The volume <code>radicle-home</code> holds your key and every repository. Without the key you cannot be the same person again, so keep a copy somewhere safe.</p></div>
<div><h3>Protect the key</h3><p class="muted">Set <code>RAD_PASSPHRASE</code> in your shell and add <code>-e RAD_PASSPHRASE</code> to the command. The first start encrypts the key, and every new container needs the same passphrase.</p></div>
<div><h3>Prefer a file?</h3><p class="muted">The repository has a ready Compose file that opens the app to your network, so read the warning above first.</p><a class="go" href="${REPO}/blob/main/docker/docker-compose.yml">docker-compose.yml ${icon.arrow}</a></div>
<div><h3>No Docker?</h3><p class="muted">The appliance is a whole small system that starts the same node.</p><a class="go" href="Download.dc.html">Get the appliance ${icon.arrow}</a></div>
<div><h3>One click instead</h3><p class="muted">Material Radicle Deploy, a separate Windows app, does this for you with Docker on this computer or over SSH.</p></div>
</div></div></section>
</main>`,
};
