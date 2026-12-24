import { icon } from '../parts.mjs';
import { searchBox, searchMethods, searchState, searchVals } from '../search.mjs';
import { GROUPS } from './docs.mjs';

const STEPS = [['find', 'Find the patch'], ['read', 'Read the changes'], ['try', 'Try it on your own copy'], ['say', 'Say what you think'], ['merge', 'Merge it']];
const cmd = (text) => `<div class="cmd"><code>${text}</code></div>`;
const both = (app, cli) => `<sc-if value="{{inApp}}" hint-placeholder-val="{{ true }}">${app}</sc-if><sc-if value="{{inCli}}" hint-placeholder-val="{{ false }}">${cli}</sc-if>`;
const step = (i, body) => `<section id="${STEPS[i][0]}"><h2>${STEPS[i][1]}</h2>${body}<div><button class="tick" type="button" aria-pressed="{{done${i}}}" onClick="{{mark${i}}}"><b>${icon.check}</b>Done</button></div></section>`;
const shot = (name, alt, w, h, cap, little) => `<figure><div class="win"><img${little ? ' class="big"' : ''} src="./shots/${name}.webp" alt="${alt}" width="${w}" height="${h}">${little ? `<img class="little" src="./shots/${name}-phone.webp" alt="${alt}" width="${little[0]}" height="${little[1]}">` : ''}</div>${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`;

const INDEX = [...STEPS.map(([id, t]) => ({ t, d: 'In this guide', href: `#${id}` })), ...GROUPS.flatMap(([g, rows]) => rows.map(([t, d, href]) => ({ t, d: g, href, more: d })))];

export const article = {
  title: 'Review a patch: Material Radicle documentation', current: 'Docs',
  methods: searchMethods,
  state: `${searchState}, ` + 'way: 0, toc: false, done: [true, false, false, false, false]',
  vals: `...(() => {
const find = this.finder();
const all = ${JSON.stringify(INDEX)}.filter((r) => find.test(r.t + ' ' + r.d + ' ' + (r.more ?? '')));
return { hits: s.q.trim() ? all.slice(0, 6) : [], showHits: !!s.q.trim() && !find.bad, ${searchVals('all.length', 'result', 'Search every guide.')} };
})(),
inApp: s.way === 0, inCli: s.way === 1, wayApp: () => this.setState({ way: 0 }), wayCli: () => this.setState({ way: 1 }),
tocClass: s.toc ? '' : 'shut', tocOpen: s.toc, toggleToc: () => this.setState({ toc: !this.state.toc }),
count: s.done.filter(Boolean).length + ' of ${STEPS.length} steps done. Kept on this device.',
${STEPS.map((_, i) => `done${i}: s.done[${i}], li${i}: s.done[${i}] ? 'done' : '', mark${i}: () => this.setState({ done: this.state.done.map((d, j) => j === ${i} ? !d : d) }),`).join('\n')}`,
  body: `
<main>
<div class="wrap"><div class="bench"><a class="crumb" href="Docs.dc.html">${icon.back}All guides</a><div style="flex: 1 1 280px; min-width: 0; max-width: 560px">${searchBox('Search every guide', 'Search every guide')}<sc-if value="{{showHits}}" hint-placeholder-val="{{ false }}"><div class="hits"><sc-for list="{{hits}}" as="r" hint-placeholder-count="2"><a href="{{r.href}}"><strong>{{r.t}}</strong><span>{{r.d}}</span></a></sc-for><p class="small muted">{{status}}</p></div></sc-if></div></div></div>
<div class="wrap read">
<nav class="toc" aria-label="On this page">
<button class="fold" type="button" aria-expanded="{{tocOpen}}" onClick="{{toggleToc}}">On this page${icon.menu}</button>
<div class="{{tocClass}}"><h2>On this page</h2><ol>${STEPS.map(([id, t], i) => `<li class="{{li${i}}}"><a href="#${id}"><i></i>${t}</a></li>`).join('')}</ol><p class="count small muted" role="status">{{count}}</p></div></nav>
<article class="prose">
<h1 class="page">Review a patch</h1>
<p class="lead">Someone proposed a change to a repository you have. Read it, run it, and tell them yes or no. Your answer is signed with your key and travels with the repository.</p>
<div class="switch" role="group" aria-label="Show the steps for"><button type="button" aria-pressed="{{inApp}}" onClick="{{wayApp}}">In the app</button><button type="button" aria-pressed="{{inCli}}" onClick="{{wayCli}}">Command line</button></div>
${step(0, both('<p>Open the repository and choose <strong>Patches</strong>. The list shows open patches first, with the author and how many people accepted each one. New patches also land in your <strong>Inbox</strong>.</p>', '<p>Run this inside your checkout. Every patch has a short id in the first column.</p>' + cmd('rad patch list')))}
${step(1, `<p>Start with the description and any earlier review, then read the diff. A patch can have several revisions, and the newest one is shown.</p>${both(shot('crop-diff', 'A diff in the app: one line removed and three lines added in src/site.rs', 767, 300, 'Removed lines are red and start with a minus. Added lines are green and start with a plus.', [471, 300]), cmd('rad patch show p1a2b3c --patch'))}<p>Notes that other people left on a line are shown on that line. You can read them here but not add one yet, because the Radicle tool has no command for it. Put your note in the review or in a comment.</p>`)}
${step(2, `<p>You already have the patch, so there is nothing to download. Checking it out makes a branch with the change on it, and your own work stays where it is.</p>${both('<p>Press <strong>Check out</strong> beside the patch, then open the <strong>Git</strong> page to see the branch.</p>', cmd('rad patch checkout p1a2b3c'))}`)}
${step(3, both(`<div class="two"><div style="display: grid; gap: 18px"><p>Write a short summary, then press <strong>Accept</strong> or <strong>Reject</strong>. The summary is optional, but a rejection without one leaves the author guessing.</p><p>You can change your mind. A new review on the same revision replaces your last one, and the author can answer with a new revision.</p><p>If the buttons are grey, the app is connected to a node that is not yours. Reading works anywhere, but signing needs your own identity.</p></div>${shot('crop-review', 'The side panel of a patch, with a review summary box, Accept, Reject and Check out', 320, 942, '')}</div>`, cmd('rad patch review p1a2b3c --accept --message "Ship it once the wording matches."') + '<p>Use <code>--reject</code> to say no.</p>'))}
${step(4, `<p>Only a delegate can move the main branch. If you are one, merge the patch branch into the main branch and push. Radicle sees that the patch is in and marks it merged for everyone.</p>${both('<p>On the <strong>Git</strong> page, open <strong>Branches</strong>, switch to the main branch, merge the patch branch, then press <strong>Push to Radicle</strong>.</p>', cmd('git switch main<br>git merge patch/p1a2b3c<br>git push rad main'))}`)}
</article></div>
<section class="next"><div class="wrap"><h2>What next?</h2><div class="tasks">
<a href="Article.dc.html"><strong>Update a patch after a review</strong><span>You are the author and someone asked for a change.</span>${icon.arrow}</a>
<a href="Guide.dc.html"><strong>See how your review reaches the others</strong><span>An interactive picture of three peers.</span>${icon.arrow}</a>
</div></div></section>
</main>`,
};
