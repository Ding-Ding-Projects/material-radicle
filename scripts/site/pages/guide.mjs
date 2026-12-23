// "How a patch travels": an illustration in seven steps with three peers. guide.js moves it.
import { icon, t } from '../lib/html.mjs';

const [A, B, C] = [0, 1, 2];
// What each peer holds: [main branch, patch, review]. 0 not yet, 1 has it, 2 just arrived.
export const STEPS = [
  { t: 'Everyone starts with the same copy', d: 'Alice, Bo and Chen each keep the whole repository: files, history, issues and patches. Nobody has the main copy, because all three are complete.', has: [[1, 0, 0], [1, 0, 0], [1, 0, 0]], hop: [], shot: 'source', cmd: 'rad clone rad:z3demo…Zr4L' },
  { t: 'Alice opens a patch', d: 'She commits on a branch and sends it for review. It is signed with her key and saved in her own copy first, so this works with no connection at all.', has: [[1, 2, 0], [1, 0, 0], [1, 0, 0]], hop: [], shot: 'git-changes', cmd: 'git push rad HEAD:refs/patches' },
  { t: 'The other nodes fetch it', d: 'Alice’s node announces that something changed. Bo’s and Chen’s nodes seed the repository, so they ask for the new part and check her signature.', has: [[1, 1, 0], [1, 2, 0], [1, 2, 0]], hop: [[A, B], [A, C]], shot: 'network', cmd: 'rad sync', away: { t: 'The other nodes fetch it, just in time', d: 'Both nodes fetch the patch before Alice closes her laptop. From now on she is not needed for it: any peer that has the patch can hand it on.' } },
  { t: 'Bo accepts it', d: 'He reads the diff on his own machine and writes a review. The review is stored next to the patch, signed by him.', has: [[1, 1, 0], [1, 1, 2], [1, 1, 0]], hop: [], shot: 'crop-revision', cmd: 'rad patch review p1a2b3c --accept', away: { has: [[1, 1, 0], [1, 1, 2], [1, 1, 0]] } },
  { t: 'The review reaches the others', d: 'Same trip, other direction. Reviews, comments and issues travel exactly like commits do.', has: [[1, 1, 2], [1, 1, 1], [1, 1, 2]], hop: [[B, A], [B, C]], shot: 'patch-alice', cmd: 'rad sync', away: { t: 'Chen gets the review, Alice will get it later', d: 'Bo’s node sends the review to Chen. Alice is away, so her copy waits. Nothing is lost.', has: [[1, 1, 0], [1, 1, 1], [1, 1, 2]], hop: [[B, C]] } },
  { t: 'Alice merges it', d: 'She is a delegate, so her signature can move the main branch. She merges the patch into main in her own copy and pushes.', has: [[2, 1, 1], [1, 1, 1], [1, 1, 1]], hop: [], shot: 'git-history', cmd: 'git push rad main', away: { t: 'Bo merges it instead', d: 'Bo is a delegate too, and this repository needs only one of them. The project does not stop because one laptop is closed.', has: [[1, 1, 0], [2, 1, 1], [1, 1, 1]] } },
  { t: 'Everyone has the new version', d: 'The other nodes fetch the new main branch. All three copies are complete again, and the patch is marked merged on each of them.', has: [[1, 1, 1], [2, 1, 1], [2, 1, 1]], hop: [[A, B], [A, C]], shot: 'git-history', cmd: 'rad sync', away: { t: 'Alice comes back and catches up', d: 'Her node asks its peers what it missed. Bo or Chen can answer, because both have everything. She gets the review and the new main branch in one go.', has: [[2, 1, 2], [1, 1, 1], [2, 1, 1]], hop: [[B, A], [B, C]] } },
];
const ALT = { source: 'The source page of the sample repository', 'git-changes': 'The Git page with a staged file and the Open a patch button', network: 'The Network tab with the Sync button and the seeding scope', 'crop-revision': 'A review by demo-bo: accepted, Ship it once the wording matches', 'patch-alice': 'The patch page showing the review', 'git-history': 'The history graph with the merged branch' };
const LABEL = [['Main branch', 'Old version', 'New version'], ['Patch', 'Not here yet', 'Add the seeding policy screen'], ['Bo’s review', 'Not here yet', 'Accepted']];
const PEERS = [['alice', 'Alice'], ['bo', 'Bo'], ['chen', 'Chen']];

export function guide({ base, link }) {
  const data = JSON.stringify({ steps: STEPS, labels: LABEL, alt: ALT, shots: `${base}shots/` }).replace(/</g, '\\u003c');
  const first = STEPS[0];
  return {
    scripts: ['guide.js'],
    body: `<div class="wrap" id="guide">
<div class="head-page"><h1 class="page">${t('How a patch travels', '補丁點樣傳開')}</h1>
<p class="lead">${t('Three people, three full copies, no server. Step through one change and watch what each of them has. This is an illustration with sample data; it does not run a node.', '三個人，三份完整副本，冇伺服器。一步步睇一個改動點樣傳。呢個係示意圖，用樣本資料，唔會開節點。')}</p>
<div class="switch" role="group" aria-label="What Alice does after opening the patch"><button type="button" data-away="false" aria-pressed="true">Alice stays online</button><button type="button" data-away="true" aria-pressed="false">Alice goes offline</button></div></div>
<section class="net" aria-label="What each peer has now"><div class="line"></div><div class="cols">
${PEERS.map(([c, n], p) => `<div class="copy ${c}" data-peer="${p}"><span class="tag"><i></i>${n} <em></em></span><ul>${LABEL.map(([name, no, yes], i) => `<li class="${first.has[p][i] ? 'has' : ''}" data-row="${i}"><strong>${name}</strong><span>${first.has[p][i] ? (i ? yes : no) : no}</span></li>`).join('')}</ul></div>`).join('\n')}
</div></section>
<section class="play"><div class="txt"><div aria-live="polite"><p class="small muted"><span data-count>Step 1 of ${STEPS.length}</span> <span class="sr" data-sends></span></p><h2 data-title>${first.t}</h2><p data-text>${first.d}</p></div>
<div class="stop"><button class="btn line" type="button" data-back disabled>Back</button><button class="btn fill" type="button" data-next>Next step ${icon.arrow}</button><button class="btn line" type="button" data-play aria-pressed="false">${icon.play}<span>Play</span></button><button class="btn line" type="button" data-replay>Start again</button></div>
<div class="dots" role="group" aria-label="Steps. The left and right arrow keys move between them.">${STEPS.map((s, i) => `<button type="button" data-step="${i}" aria-label="Step ${i + 1}: ${s.t}"${i ? '' : ' aria-current="step"'}><i></i></button>`).join('')}</div>
<p class="small muted">On the command line</p><div class="cmd"><code data-cmd>${first.cmd}</code></div></div>
<figure class="shot"><img data-shot src="${base}shots/${first.shot}.webp" alt="${ALT[first.shot]}"><figcaption class="small muted">The same step in the app</figcaption></figure></section>
<noscript><ol class="prose">${STEPS.map((s) => `<li><strong>${s.t}.</strong> ${s.d}</li>`).join('')}</ol></noscript>
<section class="next"><h2>${t('Try it yourself', '自己試下')}</h2><div class="tasks">
<a href="${link('docs').replace('index.html', 'patches.html')}"><strong>${t('Review a patch', '審閱一個補丁')}</strong><span>What Bo did, with every button named.</span>${icon.arrow}</a>
<a href="${link('host')}"><strong>${t('Run a node of your own', '開自己嘅節點')}</strong><span>Then you are the fourth copy.</span>${icon.arrow}</a></div></section>
<script type="application/json" id="guide-data">${data}</script></div>`,
  };
}
