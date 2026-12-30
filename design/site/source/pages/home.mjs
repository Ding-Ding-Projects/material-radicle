import { DOCKER, areas, done, features, icon } from '../parts.mjs';

const steps = [
  ['Alice pushes a patch', 'She commits in the Git page and presses Open a patch. No fork, no account on anyone’s server.', '--alice'],
  ['Bo reads it on his own copy', 'His node fetches the patch. He reads the diff, then accepts or rejects it with a note.', '--bo'],
  ['The merge reaches everyone', 'Alice merges and pushes. Every peer that seeds the repository fetches the result.', '--chen'],
];
const rows = [
  ['In your browser', 'The app with sample repositories. Nothing to install and no real repository is touched.', 'no', 'Sample data, no node', '<a class="go" href="https://ding-ding-projects.github.io/material-radicle/app/">Try the app ' + icon.arrow + '</a>'],
  ['Docker host', 'One container with a Radicle node, its HTTP service and the app.', 'yes', 'Runs a real node', '<a class="go" href="Host.dc.html">Set it up ' + icon.arrow + '</a>'],
  ['Appliance', 'A disk image for a virtual machine or a USB stick that starts straight into the app.', 'yes', 'Runs a real node', '<a class="go" href="Download.dc.html">Get the image ' + icon.arrow + '</a>'],
  ['Windows app', 'An installer or a single portable file. Radicle has no Windows node, so point it at one.', 'no', 'Connects to a node', '<a class="go" href="Download.dc.html">Download ' + icon.arrow + '</a>'],
];
const partial = features.filter((f) => f.state === 'partial');

export const home = {
  title: 'Material Radicle: every peer keeps the whole repository',
  current: '',
  state: "paused: false, step: 1, copied: false",
  vals: `live: moving && !s.paused, stageClass: 'stage' + (moving && !s.paused ? ' live' : ''),
paused: s.paused || !moving, playing: moving && !s.paused, motionOk: moving,
togglePause: () => this.setState({ paused: !this.state.paused }),
${[0, 1, 2].map((i) => `on${i}: s.step === ${i}, fig${i}: s.step === ${i} ? 'on' : '', pick${i}: () => this.setState({ step: ${i} }),`).join('\n')}
copy: () => { navigator.clipboard?.writeText('${DOCKER}').catch(() => {}); this.setState({ copied: true }); setTimeout(() => this.setState({ copied: false }), 2000); },
copyLabel: s.copied ? 'Copied' : 'Copy',`,
  body: `
<main>
<section class="hero">
<div class="wrap">
<h1 class="display">Every peer keeps the whole repository.</h1>
<div class="say">
<p class="lead">Material Radicle is an app for Radicle, the peer-to-peer network for Git. Browse code, review patches and answer issues without a company in the middle.</p>
<div class="acts"><a class="btn fill" href="https://ding-ding-projects.github.io/material-radicle/app/">Try it in your browser</a><a class="go" href="Host.dc.html">Run your own node ${icon.arrow}</a></div>
</div>
</div>
<div class="{{stageClass}}" role="img" aria-label="The same repository, demo-garden, open in Material Radicle on three peers: Alice on a desktop, Bo on a desktop in the dark theme, Chen on a phone. A patch Alice pushed is on all three.">
<div class="wire"></div><i class="packet to-bo"></i><i class="packet to-chen"></i>
<div class="peer bo"><span class="stem"></span><span class="tag"><i></i>Bo <em>fetched it</em></span><div class="win"><img src="./shots/patch-bo.webp" alt="" width="1280" height="860"></div></div>
<div class="peer alice"><span class="stem"></span><span class="tag"><i></i>Alice <em>pushed a patch</em></span><div class="win"><img src="./shots/patch-alice.webp" alt="" width="1280" height="860"></div></div>
<div class="peer chen"><span class="stem"></span><span class="tag"><i></i>Chen <em>fetched it</em></span><div class="win"><img src="./shots/patch-chen.webp" alt="" width="390" height="800"></div></div>
</div>
<div class="wrap"><div class="note"><span>The real app on sample data. Each peer picked their own colour and theme.</span>
<sc-if value="{{motionOk}}" hint-placeholder-val="{{ true }}"><button type="button" onClick="{{togglePause}}"><sc-if value="{{playing}}" hint-placeholder-val="{{ true }}">${icon.pause}<span>Pause motion</span></sc-if><sc-if value="{{paused}}" hint-placeholder-val="{{ false }}">${icon.play}<span>Play motion</span></sc-if></button></sc-if></div></div>
</section>

<section class="story"><div class="wrap">
<div><h2>A patch goes to people, not to a platform</h2>
<div class="steps">${steps.map(([t, d, c], i) => `<button type="button" aria-pressed="{{on${i}}}" onClick="{{pick${i}}}" style="--c: var(${c})"><i></i><strong>${t}</strong><span>${d}</span></button>`).join('')}</div>
<p style="margin-top: 24px"><a class="go" href="Guide.dc.html">Follow a patch step by step ${icon.arrow}</a></p></div>
<div class="show">
<figure class="{{fig0}}"><div class="win"><img src="./shots/git-changes.webp" alt="The Git page of the app with one staged file, a commit box and an Open a patch button" width="1280" height="860"></div></figure>
<figure class="{{fig1}}"><div class="stack"><div class="win"><img class="big" src="./shots/crop-diff.webp" alt="The diff of a patch in the app: one line removed and three added in src/site.rs" width="767" height="298"><img class="little" src="./shots/crop-diff-phone.webp" alt="The same diff on a phone" width="471" height="298"></div><div class="win"><img class="big" src="./shots/crop-revision.webp" alt="Revision 1 by demo-alice, accepted by demo-bo with the note: Ship it once the wording matches" width="719" height="306"><img class="little" src="./shots/crop-revision-phone.webp" alt="The same review on a phone" width="423" height="382"></div></div></figure>
<figure class="{{fig2}}"><div class="win"><img src="./shots/git-history.webp" alt="The history graph in the app, with the merged branch and the button Push to Radicle" width="1280" height="860"></div></figure>
</div></div></section>

<section class="git"><div class="wrap">
<div class="head"><h2>The Git you know, in the same window</h2><div style="display: grid; gap: 20px"><p class="lead">Commit, branch and rebase a real checkout without leaving the app you review in.</p>
<p class="verbs">${['stage', 'commit', 'amend', 'branch', 'merge', 'rebase', 'stash', 'tag', 'cherry-pick', 'revert', 'blame', 'compare', 'worktree', 'submodule', 'push'].map((v) => `<span>${v}</span>`).join(' ')}</p></div></div>
<div class="win"><img src="./shots/git-history-dark.webp" alt="The app showing the history graph of a sample repository, with branches, authors and commit ids" width="1280" height="860"></div>
</div></section>

<section class="run"><div class="wrap">
<h2>Run it where you like</h2>
<ul class="ledger">${rows.map(([n, d, y, f, a]) => `<li><h3>${n}</h3><p class="muted">${d}</p><p class="fact ${y}"><i></i>${f}</p>${a}</li>`).join('')}
<li><h3>One-click deploy</h3><p class="muted">A separate Windows app that sets up the Docker host, on this computer or on another machine over SSH.</p><p class="fact no"><i></i>More targets to come</p><a class="go" href="Download.dc.html">Get the deploy app ${icon.arrow}</a></li></ul>
<div class="cmd" style="margin-top: 32px"><code>${DOCKER}</code><button class="icon" type="button" onClick="{{copy}}">${icon.copy}<span aria-live="polite">{{copyLabel}}</span></button></div>
</div></section>

<section class="tally"><div class="wrap">
<div style="display: grid; gap: 20px; justify-items: start"><h2>${done} of ${features.length} features work today</h2>
<p class="lead">Each mark is one feature of Radicle or Git from the project’s checklist. Half marks work in part: ${partial.length} of them, and the list says what is missing.</p>
<a class="go" href="Features.dc.html">Search the whole list ${icon.arrow}</a></div>
<div style="display: grid; gap: 28px"><ul class="areas">${areas.map((a) => `<li><span>${a}</span><span class="marks">${features.filter((f) => f.area === a).map((f) => `<i${f.state === 'done' ? '' : ' class="half"'} title="${f.name.replace(/"/g, '&quot;')}"></i>`).join('')}</span></li>`).join('')}</ul>
<p class="key small muted"><span class="marks"><i></i> Works</span><span class="marks"><i class="half"></i> Works in part</span></p></div>
</div></section>

<section class="meter-home"><div class="wrap"><h2 style="margin-bottom:20px">Codex reset meter</h2>
<div style="max-width:640px;padding:20px 24px;border-radius:28px;background:var(--panel)"><p style="display:flex;justify-content:space-between;margin:14px 0 6px"><span>Last global reset</span><strong>4 h 53 min ago</strong></p><span style="display:block;height:8px;border-radius:4px;background:var(--chosen);overflow:hidden"><span style="display:block;width:100%;height:100%;border-radius:4px;background:var(--primary)"></span></span><p style="display:flex;justify-content:space-between;margin:14px 0 6px"><span>Your 5 hours</span><strong>1 h 40 min left</strong></p><span style="display:block;height:8px;border-radius:4px;background:var(--chosen);overflow:hidden"><span style="display:block;width:67%;height:100%;border-radius:4px;background:var(--primary)"></span></span><p style="display:flex;justify-content:space-between;margin:14px 0 6px"><span>Your week</span><strong>2 d 6 h left</strong></p><span style="display:block;height:8px;border-radius:4px;background:var(--chosen);overflow:hidden"><span style="display:block;width:68%;height:100%;border-radius:4px;background:var(--primary)"></span></span><p class="small muted" style="margin:14px 0">Sample numbers. An estimate: 12% within 24 hours, 25% within 48 hours. A community guess, not a word from OpenAI.</p><p class="small">Data: <a href="#">codex-reset.com</a></p></div></div></section>

<section class="ask"><div class="wrap">
<h2>What do you want to do?</h2>
<div class="tasks">
<a href="Article.dc.html"><strong>Review a patch someone sent me</strong><span>Read the diff, leave a note, accept or reject.</span>${icon.arrow}</a>
<a href="Host.dc.html"><strong>Keep a copy of a repository online</strong><span>Start a node and seed it, at home or on a server.</span>${icon.arrow}</a>
<a href="Docs.dc.html"><strong>Put an existing Git repository on the network</strong><span>Share a local folder with rad init, from the app.</span>${icon.arrow}</a>
</div></div></section>
</main>`,
};
