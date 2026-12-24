// "How a patch travels": an illustration in seven steps with three peers. guide.js moves it.
import { icon, t } from '../lib/html.mjs';

const [A, B, C] = [0, 1, 2];
// What each peer holds: [main branch, patch, review]. 0 not yet, 1 has it, 2 just arrived.
export const STEPS = [
  { t: ['Everyone starts with the same copy', '開始嗰陣，人人份副本一樣'], d: ['Alice, Bo and Chen each keep the whole repository: files, history, issues and patches. Nobody has the main copy, because all three are complete.', 'Alice、Bo 同 Chen 都有齊成個倉庫：檔案、歷史、議題同補丁。三份都完整，所以冇邊份係「正本」。'], has: [[1, 0, 0], [1, 0, 0], [1, 0, 0]], hop: [], shot: 'source', cmd: 'rad clone rad:z3demo…Zr4L' },
  { t: ['Alice opens a patch', 'Alice 開一個補丁'], d: ['She commits on a branch and sends it for review. It is signed with her key and saved in her own copy first, so this works with no connection at all.', '佢喺分支提交，再交出嚟俾人審。補丁用佢條 key 簽名，先存落自己份副本，所以斷網都做得。'], has: [[1, 2, 0], [1, 0, 0], [1, 0, 0]], hop: [], shot: 'git-changes', cmd: 'git push rad HEAD:refs/patches' },
  { t: ['The other nodes fetch it', '其他節點擷取返去'], d: ['Alice’s node announces that something changed. Bo’s and Chen’s nodes seed the repository, so they ask for the new part and check her signature.', 'Alice 嘅節點通知大家有嘢變咗。Bo 同 Chen 嘅節點有做種呢個倉庫，所以攞新嗰部分，再核對佢嘅簽名。'], has: [[1, 1, 0], [1, 2, 0], [1, 2, 0]], hop: [[A, B], [A, C]], shot: 'network', cmd: 'rad sync', away: { t: ['The other nodes fetch it, just in time', '其他節點及時攞到'], d: ['Both nodes fetch the patch before Alice closes her laptop. From now on she is not needed for it: any peer that has the patch can hand it on.', 'Alice 合埋部電腦之前，兩個節點已經攞到補丁。之後唔使靠佢：邊個同伴有，邊個都可以傳落去。'] } },
  { t: ['Bo accepts it', 'Bo 接受'], d: ['He reads the diff on his own machine and writes a review. The review is stored next to the patch, signed by him.', '佢喺自己部機睇 diff，寫低審閱意見。意見同補丁放埋一齊，有佢簽名。'], has: [[1, 1, 0], [1, 1, 2], [1, 1, 0]], hop: [], shot: 'crop-revision', cmd: 'rad patch review p1a2b3c --accept', away: { has: [[1, 1, 0], [1, 1, 2], [1, 1, 0]] } },
  { t: ['The review reaches the others', '審閱意見傳到其他人'], d: ['Same trip, other direction. Reviews, comments and issues travel exactly like commits do.', '同一條路，反方向行。審閱、留言同議題，傳法同 commit 一模一樣。'], has: [[1, 1, 2], [1, 1, 1], [1, 1, 2]], hop: [[B, A], [B, C]], shot: 'patch-alice', cmd: 'rad sync', away: { t: ['Chen gets the review, Alice will get it later', 'Chen 收到先，Alice 遲啲收'], d: ['Bo’s node sends the review to Chen. Alice is away, so her copy waits. Nothing is lost.', 'Bo 嘅節點將審閱傳俾 Chen。Alice 唔喺度，佢份副本等住先，冇嘢會唔見。'], has: [[1, 1, 0], [1, 1, 1], [1, 1, 2]], hop: [[B, C]] } },
  { t: ['Alice merges it', 'Alice 合併'], d: ['She is a delegate, so her signature can move the main branch. She merges the patch into main in her own copy and pushes.', '佢係代表（delegate），簽名可以郁主分支。佢喺自己份副本將補丁併入 main，再推送。'], has: [[2, 1, 1], [1, 1, 1], [1, 1, 1]], hop: [], shot: 'git-history', cmd: 'git push rad main', away: { t: ['Bo merges it instead', '改由 Bo 合併'], d: ['Bo is a delegate too, and this repository needs only one of them. The project does not stop because one laptop is closed.', 'Bo 都係代表，呢個倉庫一個就夠。唔會因為一部電腦合埋咗，成個項目就停。'], has: [[1, 1, 0], [2, 1, 1], [1, 1, 1]] } },
  { t: ['Everyone has the new version', '人人都有新版本'], d: ['The other nodes fetch the new main branch. All three copies are complete again, and the patch is marked merged on each of them.', '其他節點攞返新嘅主分支。三份副本又齊全，個補丁喺每一份都標明已合併。'], has: [[1, 1, 1], [2, 1, 1], [2, 1, 1]], hop: [[A, B], [A, C]], shot: 'git-history', cmd: 'rad sync', away: { t: ['Alice comes back and catches up', 'Alice 返嚟追返進度'], d: ['Her node asks its peers what it missed. Bo or Chen can answer, because both have everything. She gets the review and the new main branch in one go.', '佢嘅節點問同伴錯過咗乜。Bo 同 Chen 都有齊，邊個答都得。佢一次過攞到審閱同新嘅主分支。'], has: [[2, 1, 2], [1, 1, 1], [2, 1, 1]], hop: [[B, A], [B, C]] } },
];
const ALT = { source: 'The source page of the sample repository', 'git-changes': 'The Git page with a staged file and the Open a patch button', network: 'The Network tab with the Sync button and the seeding scope', 'crop-revision': 'A review by demo-bo: accepted, Ship it once the wording matches', 'patch-alice': 'The patch page showing the review', 'git-history': 'The history graph with the merged branch' };
const LABEL = [[t('Main branch', '主分支'), t('Old version', '舊版本'), t('New version', '新版本')], [t('Patch', '補丁'), t('Not here yet', '未到'), 'Add the seeding policy screen'], [t('Bo’s review', 'Bo 嘅審閱'), t('Not here yet', '未到'), t('Accepted', '已接受')]];
const WORDS = { count: [t('Step', 'Step'), t('of', 'of')], play: t('Play', '播放'), pause: t('Pause', '暫停'), away: t('away', '唔喺度') };
const say = (x) => x && { ...x, ...(x.t && { t: t(...x.t) }), ...(x.d && { d: t(...x.d) }) };
const counted = (n) => t(`Step ${n} of ${STEPS.length}`, `第 ${n} 步，共 ${STEPS.length} 步`);
const PEERS = [['alice', 'Alice'], ['bo', 'Bo'], ['chen', 'Chen']];

export function guide({ base, link }) {
  const steps = STEPS.map((s, i) => ({ ...say(s), ...(s.away && { away: say(s.away) }), count: counted(i + 1) }));
  const data = JSON.stringify({ steps, labels: LABEL, words: WORDS, alt: ALT, shots: `${base}shots/` }).replace(/</g, '\\u003c');
  const first = steps[0];
  return {
    scripts: ['guide.js'],
    body: `<div class="wrap" id="guide">
<div class="head-page"><h1 class="page">${t('How a patch travels', '補丁點樣傳開')}</h1>
<p class="lead">${t('Three people, three full copies, no server. Step through one change and watch what each of them has. This is an illustration with sample data; it does not run a node.', '三個人，三份完整副本，冇伺服器。一步步睇一個改動點樣傳。呢個係示意圖，用樣本資料，唔會開節點。')}</p>
<div class="switch" role="group" aria-label="What Alice does after opening the patch" data-yue-aria-label="Alice 開咗補丁之後做乜"><button type="button" data-away="false" aria-pressed="true">${t('Alice stays online', 'Alice 一直在線')}</button><button type="button" data-away="true" aria-pressed="false">${t('Alice goes offline', 'Alice 落線')}</button></div></div>
<section class="net" aria-label="What each peer has now" data-yue-aria-label="每個同伴而家有啲乜"><div class="line"></div><div class="cols">
${PEERS.map(([c, n], p) => `<div class="copy ${c}" data-peer="${p}"><span class="tag"><i></i>${n} <em></em></span><ul>${LABEL.map(([name, no, yes], i) => `<li class="${first.has[p][i] ? 'has' : ''}" data-row="${i}"><strong>${name}</strong><span>${first.has[p][i] ? (i ? yes : no) : no}</span></li>`).join('')}</ul></div>`).join('\n')}
</div></section>
<section class="play"><div class="txt"><div aria-live="polite"><p class="small muted"><span data-count>${first.count}</span> <span class="sr" data-sends></span></p><h2 data-title>${first.t}</h2><p data-text>${first.d}</p></div>
<div class="stop"><button class="btn line" type="button" data-back disabled>${t('Back', '上一步')}</button><button class="btn fill" type="button" data-next>${t('Next step', '下一步')} ${icon.arrow}</button><button class="btn line" type="button" data-play aria-pressed="false">${icon.play}<span>${WORDS.play}</span></button><button class="btn line" type="button" data-replay>${t('Start again', '由頭嚟過')}</button></div>
<div class="dots" role="group" aria-label="Steps. The left and right arrow keys move between them." data-yue-aria-label="步驟。用左右方向鍵轉換。">${STEPS.map((s, i) => `<button type="button" data-step="${i}" aria-label="Step ${i + 1}: ${s.t[0]} 第 ${i + 1} 步：${s.t[1]}"${i ? '' : ' aria-current="step"'}><i></i></button>`).join('')}</div>
<p class="small muted">${t('On the command line', '指令列')}</p><div class="cmd"><code data-cmd>${first.cmd}</code></div></div>
<figure class="shot"><img data-shot src="${base}shots/${first.shot}.webp" alt="${ALT[first.shot]}"><figcaption class="small muted">${t('The same step in the app', '程式入面嘅同一步')}</figcaption></figure></section>
<noscript><ol class="prose">${steps.map((s) => `<li><strong>${s.t}</strong> ${s.d}</li>`).join('')}</ol></noscript>
</div>
<section class="next"><div class="wrap"><h2>${t('Try it yourself', '自己試下')}</h2><div class="tasks">
<a href="${link('docs').replace('index.html', 'patches.html')}"><strong>${t('Review a patch', '審閱一個補丁')}</strong><span>${t('What Bo did, with every button named.', 'Bo 做過啲乜，每個掣都講明。')}</span>${icon.arrow}</a>
<a href="${link('host')}"><strong>${t('Run a node of your own', '開自己嘅節點')}</strong><span>${t('Then you are the fourth copy.', '咁你就係第四份副本。')}</span>${icon.arrow}</a></div></div></section>
<script type="application/json" id="guide-data">${data}</script>`,
  };
}
