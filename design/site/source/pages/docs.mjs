import { icon } from '../parts.mjs';
import { searchBox, searchMethods, searchState, searchVals } from '../search.mjs';

export const GROUPS = [
  ['Work on a repository', [
    ['Review a patch', 'Read the changes, try them, accept or reject.', 'Article.dc.html'],
    ['Open a patch from a branch', 'Commit on the Git page, then send the branch for review.', 'Article.dc.html'],
    ['Update a patch after a review', 'Push a new revision to the same patch.', 'Article.dc.html'],
    ['Answer, label or close an issue', 'Discussions live inside the repository and sync with it.', 'Article.dc.html'],
    ['Get a repository by its id', 'Clone it, check it out and start working.', 'Article.dc.html'],
  ]],
  ['Put your code on the network', [
    ['Create an identity', 'A key on your machine. There is no account to register.', 'Article.dc.html'],
    ['Share an existing Git repository', 'Turn a local folder into a Radicle repository.', 'Article.dc.html'],
    ['Choose what your node keeps', 'Seed repositories, and pick whose changes to fetch.', 'Article.dc.html'],
    ['Fetch and announce changes', 'Sync now instead of waiting for the network.', 'Article.dc.html'],
    ['Follow or block a person', 'Decide whose work reaches your copy.', 'Article.dc.html'],
  ]],
  ['Run it', [
    ['Start the Docker host', 'One command for a node, its service and the app.', 'Host.dc.html'],
    ['Boot the appliance', 'A disk image for a virtual machine or a USB stick.', 'Download.dc.html'],
    ['Connect the Windows app to a node', 'Radicle has no Windows node, so point the app at one.', 'Download.dc.html'],
    ['Keep a node private', 'Leave the peer port closed.', 'Host.dc.html'],
    ['See what your node is doing', 'Peers, sessions, routing, live events and logs.', 'Article.dc.html'],
  ]],
];
const WORDS = [
  ['peer', 'Another person’s node. Peers talk to each other directly and pass repositories along, so there is no central server.'],
  ['seed', 'To keep a full copy of a repository and hand it to anyone who asks. A repository stays online while at least one peer seeds it.'],
  ['patch', 'A proposed change, like a pull request. It is stored in the repository itself, signed by its author, and can have several revisions.'],
  ['delegate', 'A person whose signature counts for the main branch. A repository can have several, and a threshold says how many must agree.'],
  ['repository id', 'A name that starts with rad: and never changes. It finds the repository on any peer that has it, wherever that peer is.'],
];

export const docs = {
  title: 'Documentation: Material Radicle', current: 'Docs',
  state: `${searchState}, word: 0`,
  methods: searchMethods,
  vals: `...(() => {
const find = this.finder();
const groups = ${JSON.stringify(GROUPS.map(([name, rows], i) => ({ name, peek0: i === 0, peek1: i === 1, peek2: i === 2, rows: rows.map(([t, d, href]) => ({ t, d, href })) })))}.map((g) => ({ ...g, rows: g.rows.filter((r) => find.test(g.name + ' ' + r.t + ' ' + r.d)) })).filter((g) => g.rows.length);
const n = groups.reduce((a, g) => a + g.rows.length, 0);
return { groups, ${searchVals('n', 'guide', 'Type what you are trying to do, for example: review, seed, private.')} };
})(),
${WORDS.map((_, i) => `w${i}: s.word === ${i}, pickW${i}: () => this.setState({ word: ${i} }),`).join('\n')}
means: ${JSON.stringify(WORDS.map((w) => w[1]))}[s.word],`,
  body: `
<main>
<div class="wrap"><div class="head-page"><h1 class="page">What are you trying to do?</h1>${searchBox('Search the documentation', 'Search the guides')}</div>
<sc-for list="{{groups}}" as="g" hint-placeholder-count="3"><section class="group"><div><h2>{{g.name}}</h2><sc-if value="{{g.peek0}}" hint-placeholder-val="{{ true }}"><div class="peek"><div class="win"><img src="./shots/patch-alice.webp" alt="" width="1280" height="860" style="--x: -90px; --y: -262px"></div></div></sc-if><sc-if value="{{g.peek1}}" hint-placeholder-val="{{ false }}"><div class="peek"><div class="win"><img src="./shots/network.webp" alt="" width="1280" height="860" style="--x: -90px; --y: -262px"></div></div></sc-if><sc-if value="{{g.peek2}}" hint-placeholder-val="{{ false }}"><div class="peek"><div class="win"><img src="./shots/nodes.webp" alt="" width="1280" height="860" style="--x: -90px; --y: -119px"></div></div></sc-if></div><ul class="tasks"><sc-for list="{{g.rows}}" as="r" hint-placeholder-count="5"><li><a href="{{r.href}}"><strong>{{r.t}}</strong><span>{{r.d}}</span>${icon.arrow}</a></li></sc-for></ul></section></sc-for>
</div>
<section class="words"><div class="wrap"><h2 style="font-size: clamp(20px, 1.9cqi, 27px); font-stretch: 104%; letter-spacing: -.01em">Five words you will meet</h2>
<div class="row">${WORDS.map(([w], i) => `<button type="button" aria-pressed="{{w${i}}}" onClick="{{pickW${i}}}">${w}</button>`).join('')}</div>
<p class="means" aria-live="polite">{{means}}</p>
<p><a class="go" href="Guide.dc.html">See them work together ${icon.arrow}</a></p></div></section>
</main>`,
};
