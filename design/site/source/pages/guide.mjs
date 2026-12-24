import { icon } from '../parts.mjs';

// What each peer holds: [main, patch, review]. 0 nothing, 1 has it, 2 just arrived. `hop`: who sends to whom.
const A = 0, B = 1, C = 2;
const STEPS = [
  { t: 'Everyone starts with the same copy', d: 'Alice, Bo and Chen each keep the whole repository: files, history, issues and patches. Nobody has the main copy, because all three are complete.', has: [[1, 0, 0], [1, 0, 0], [1, 0, 0]], hop: [], shot: 'source', cmd: 'rad clone rad:z3demo…Zr4L' },
  { t: 'Alice opens a patch', d: 'She commits on a branch and sends it for review. It is signed with her key and saved in her own copy first, so this works with no connection at all.', has: [[1, 2, 0], [1, 0, 0], [1, 0, 0]], hop: [], shot: 'git-changes', cmd: 'git push rad HEAD:refs/patches' },
  { t: 'The other nodes fetch it', d: 'Alice’s node announces that something changed. Bo’s and Chen’s nodes seed the repository, so they ask for the new part and check her signature.', has: [[1, 1, 0], [1, 2, 0], [1, 2, 0]], hop: [[A, B], [A, C]], shot: 'network', cmd: 'rad sync', away: ['The other nodes fetch it, just in time', 'Both nodes fetch the patch before Alice closes her laptop. From now on she is not needed for it: any peer that has the patch can hand it on.'] },
  { t: 'Bo accepts it', d: 'He reads the diff on his own machine and writes a review. The review is stored next to the patch, signed by him.', has: [[1, 1, 0], [1, 1, 2], [1, 1, 0]], hop: [], shot: 'crop-revision', cmd: 'rad patch review p1a2b3c --accept' },
  { t: 'The review reaches the others', d: 'Same trip, other direction. Reviews, comments and issues travel exactly like commits do.', has: [[1, 1, 2], [1, 1, 1], [1, 1, 2]], hop: [[B, A], [B, C]], shot: 'patch-alice', cmd: 'rad sync', away: ['Chen gets the review, Alice will get it later', 'Bo’s node sends the review to Chen. Alice is away, so her copy waits. Nothing is lost.'] },
  { t: 'Alice merges it', d: 'She is a delegate, so her signature can move the main branch. She merges the patch into main in her own copy and pushes.', has: [[2, 1, 1], [1, 1, 1], [1, 1, 1]], hop: [], shot: 'git-history', cmd: 'git push rad main', away: ['Bo merges it instead', 'Bo is a delegate too, and this repository needs only one of them. The project does not stop because one laptop is closed.'] },
  { t: 'Everyone has the new version', d: 'The other nodes fetch the new main branch. All three copies are complete again, and the patch is marked merged on each of them.', has: [[1, 1, 1], [2, 1, 1], [2, 1, 1]], hop: [[A, B], [A, C]], shot: 'git-history', cmd: 'rad sync', away: ['Alice comes back and catches up', 'Her node asks its peers what it missed. Bo or Chen can answer, because both have everything. She gets the review and the new main branch in one go.'] },
];
const AWAY = { 3: [[1, 1, 0], [1, 1, 2], [1, 1, 0]], 4: [[1, 1, 0], [1, 1, 1], [1, 1, 2]], 5: [[1, 1, 0], [2, 1, 1], [1, 1, 1]], 6: [[2, 1, 2], [1, 1, 1], [2, 1, 1]] };
const AWAYHOP = { 4: [[B, C]], 6: [[B, A], [B, C]] };
const pct = (i) => ['0%', '33.33%', '66.66%'][i];
const data = STEPS.map((s, i) => ({ t: s.t, d: s.d, at: s.away?.[0] ?? s.t, ad: s.away?.[1] ?? s.d, has: s.has, ahas: AWAY[i] ?? s.has, hop: s.hop, ahop: AWAYHOP[i] ?? s.hop, cmd: s.cmd, shot: s.shot }));
const NAMES = [['alice', 'Alice'], ['bo', 'Bo'], ['chen', 'Chen']];
const SHOTS = { source: ['The source page of the sample repository', 1280, 860], 'git-changes': ['The Git page with a staged file and the Open a patch button', 1280, 860], network: ['The Network tab with the Sync button and the seeding scope', 1280, 860], 'crop-revision': ['A review by demo-bo: accepted, Ship it once the wording matches', 719, 306], 'patch-alice': ['The patch page showing the review', 1280, 860], 'git-history': ['The history graph with the merged branch', 1280, 860] };

export const guide = {
  title: 'How a patch travels: Material Radicle', current: 'Guide',
  state: 'at: 2, away: false',
  vals: `...(() => {
const STEPS = ${JSON.stringify(data)};
const now = STEPS[s.at], away = s.away, has = away ? now.ahas : now.has, hop = away ? now.ahop : now.hop;
const LABEL = [['Main branch', 'Old version', 'New version'], ['Patch', 'Not here yet', 'Add the seeding policy screen'], ['Bo’s review', 'Not here yet', 'Accepted']];
const moved = s.at >= 5;
const rows = (p) => LABEL.map(([name, no, yes], i) => { const v = has[p][i], fresh = i === 0 ? v === 2 || s.at === 6 : v > 0; return { name, note: fresh ? yes : no, cls: (v ? 'has' : '') + (v === 2 ? ' new' : '') }; });
const off = away && s.at >= 3 && s.at <= 5, C = ['var(--alice)', 'var(--bo)', 'var(--chen)'], P = ['calc(0% + 21px)', 'calc(33.33% + 21px)', 'calc(66.66% + 21px)'];
return {
title: away ? now.at : now.t, text: away ? now.ad : now.d, cmd: now.cmd, step: 'Step ' + (s.at + 1) + ' of ' + STEPS.length,
rows0: rows(0), rows1: rows(1), rows2: rows(2), peer0: 'copy alice' + (off ? ' off' : ''), aliceNote: off ? 'away' : '',
hops: moving ? hop.map(([a, b]) => ({ style: '--from: ' + P[a] + '; --to: ' + P[b] + '; --c: ' + C[a] })) : [],
sends: hop.length ? hop.map(([a, b]) => ['Alice', 'Bo', 'Chen'][a] + ' sends to ' + ['Alice', 'Bo', 'Chen'][b]).join('. ') + '.' : '',
first: s.at === 0, last: s.at === STEPS.length - 1, back: () => this.setState({ at: Math.max(0, this.state.at - 1) }), next: () => this.setState({ at: Math.min(STEPS.length - 1, this.state.at + 1) }), nextLabel: s.at === STEPS.length - 1 ? 'That is the whole trip' : 'Next: ' + (away ? STEPS[s.at + 1].at : STEPS[s.at + 1].t),
${Object.keys(SHOTS).map((k) => `'s_${k.replace(/-/g, '_')}': now.shot === '${k}',`).join(' ')}
};
})(),
away: s.away, here: !s.away, stay: () => this.setState({ away: false }), leave: () => this.setState({ away: true }),
${STEPS.map((_, i) => `cur${i}: s.at === ${i} ? 'step' : null, go${i}: () => this.setState({ at: ${i} }),`).join('\n')}`,
  body: `
<main style="overflow: hidden"><div class="wrap">
<div class="head-page"><h1 class="page">How a patch travels</h1>
<div style="display: flex; flex-wrap: wrap; gap: 20px 40px; align-items: center; justify-content: space-between"><p class="lead" style="max-width: 30em">Three people, three full copies, no server. Step through one change and watch what each of them has.</p>
<div class="switch" role="group" aria-label="What Alice does after opening the patch"><button type="button" aria-pressed="{{here}}" onClick="{{stay}}">Alice stays online</button><button type="button" aria-pressed="{{away}}" onClick="{{leave}}">Alice goes offline</button></div></div></div>
<section class="net" aria-label="What each peer has now"><div class="line"></div>
<div class="cols"><sc-for list="{{hops}}" as="h" hint-placeholder-count="2"><i class="dot" style="{{h.style}}"></i></sc-for>
${NAMES.map(([c, n], i) => `<div class="${i ? `copy ${c}` : '{{peer0}}'}"><span class="tag"><i></i>${n}${i ? '' : ' <em>{{aliceNote}}</em>'}</span><ul><sc-for list="{{rows${i}}}" as="r" hint-placeholder-count="3"><li class="{{r.cls}}"><strong>{{r.name}}</strong><span>{{r.note}}</span></li></sc-for></ul></div>`).join('')}</div></section>
<section class="play"><div class="txt" aria-live="polite"><p class="small muted">{{step}} <span class="sr">{{sends}}</span></p><h2>{{title}}</h2><p style="font-size: 19px; text-wrap: pretty">{{text}}</p>
<div class="stop"><button class="btn line" type="button" disabled="{{first}}" onClick="{{back}}">Back</button><button class="btn fill" type="button" disabled="{{last}}" onClick="{{next}}">Next step ${icon.arrow}</button></div>
<div class="dots" role="group" aria-label="Steps">${STEPS.map((s, i) => `<button type="button" aria-label="Step ${i + 1}: ${s.t}" aria-current="{{cur${i}}}" onClick="{{go${i}}}"><i></i></button>`).join('')}</div>
<div style="display: grid; gap: 12px; margin-top: 8px"><p class="small muted">On the command line</p><div class="cmd"><code>{{cmd}}</code></div></div></div>
<div style="min-width: 0; display: grid; gap: 16px; align-content: start"><p class="small muted">The same step in the app</p><div class="shot">${Object.entries(SHOTS).map(([k, [alt, w, h]]) => `<sc-if value="{{s_${k.replace(/-/g, '_')}}}" hint-placeholder-val="{{ ${k === 'network'} }}"><div class="win${k.startsWith('crop') ? ' crop' : ''}"><img src="./shots/${k}.webp" alt="${alt}" width="${w}" height="${h}"></div></sc-if>`).join('')}</div>
</div></section>
<p class="note" style="margin-block: 48px 0">The names and the repository are sample data. This page draws the steps; it does not run a node.</p>
</div>
<section class="next" style="margin-top: 64px"><div class="wrap"><h2>Try it yourself</h2><div class="tasks">
<a href="Article.dc.html"><strong>Review a patch</strong><span>What Bo did, with every button named.</span>${icon.arrow}</a>
<a href="Host.dc.html"><strong>Run a node of your own</strong><span>Then you are the fourth copy.</span>${icon.arrow}</a></div></div></section>
</main>`,
};
