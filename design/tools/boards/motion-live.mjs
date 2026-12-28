// The Motion page, second part: the graph, the network, loading, the few big moments and the phone.
import { app, badge, btn, chip, code, facts, field, fieldBase, gitHead, head, help, ic, iconBtn, iff, mut, p, person, repoHead, row, v } from '../lib.mjs';
import { board, each, mpanel, num, pop, spec, stage, toast } from '../motion-parts.mjs';

const before = fieldBase(1200);
const LINE = `1px solid ${v('outline-variant')}`;
const ORANGE = '#b3541e', TEAL = '#0b7a75';

// Rows are 52px. Lanes are 20px apart. Lines run from the newest commit down.
const ROWS = [
  ['c1', 'c77e0b1', 'Explain what each scope keeps', 'demo-bo', '3 h', 1], ['c2', '9f01aa2', 'Add seeding policy screen', 'demo-bo', '2 days', 1],
  ['c0', 'd3m0be1', 'Render patch revisions side by side', 'demo-alice', '6 days', 0], ['c3', 'a40c9d7', 'Try a faster diff parser', 'demo-chen', '7 days', 2],
  ['c4', '7be2201', 'Read very long files in parts', 'demo-chen', '9 days', 0], ['c5', '1f6d0e3', 'Keep the focus ring in the dark theme', 'demo-bo', '12 days', 0], ['c6', '0a1b2c3', 'Initial commit', 'demo-alice', '3 weeks', 0],
];
const line = (d, c, extra) => `<path class="ln" pathLength="1" d="${d}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round" ${extra}></path>`;
const node = (x, y, c, extra) => `<circle class="nd" cx="${x}" cy="${y}" r="5.5" fill="${c}" stroke="${v('surface-container-low')}" stroke-width="2" ${extra}></circle>`;
const P = v('primary');
const graph = board({
  name: 'Motion-Graph', title: 'The commit graph draws, and a merge joins two lines',
  note: { shows: 'The history of a repository. The graph draws along its lines when the page opens, new commits push the rest down, and a merge draws one line into the other.', try: 'Press Replay, or Draw again and then Merge into main. Press Undo to take the merge back before it is pushed.', unbuilt: 'The graph draws once today, every lane at the same time. Lines that start from their parent, the joining of two lines and labels that move to the new commit are new.' },
  state: "{ merged: false, toast: '' }",
  css: `.gl>ul>.mrow:first-child{border-radius:11px 11px 0 0}.gl>ul>.mrow:last-child{border-radius:0 0 11px 11px}.gsvg{position:absolute!important;left:0;pointer-events:none;overflow:visible}.nd{transform-box:fill-box;transform-origin:center}.gring{position:absolute;left:3px;width:36px;height:36px;border-radius:99px;border:3px solid ${P};opacity:0;pointer-events:none}`,
  body: `${stage(`${app({ nav: 'Git', tabs: ['demo-garden (Git)'], tab: 'demo-garden (Git)' }, `${gitHead('History', btn('Draw again', { on: 'draw', icon: 'timeline' }) + btn('Merge into main', { kind: 'filled', icon: 'merge', on: 'merge', offIf: 'merged' }))}
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start"><div style="flex:3 1 600px;min-width:0">${mpanel('graph', '', `<div class="gl" style="position:relative;padding:1px 0"><ul style="padding-top:0">${each('rows', 'r', `<li class="mrow" data-row data-m="{{ r.k }}" style="min-height:52px;height:52px;flex-wrap:nowrap;padding-left:88px;border-top:0"><div style="flex:1;min-width:0;overflow:hidden"><strong data-g style="font-weight:600;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="{{ r.t }}">{{ r.t }}</strong><span data-g>${code('{{ r.id }}', 'font-size:12.5px')} ${mut('{{ r.who }}')}</span></div><sc-if value="{{ r.main }}" hint-placeholder-val="{{ false }}"><span data-m="label-main" style="display:inline-block;position:relative;z-index:3">${badge('main', 'open')}</span></sc-if><sc-if value="{{ r.patch }}" hint-placeholder-val="{{ false }}"><span data-m="label-patch" style="display:inline-block;position:relative">${badge('patch/p1a2b3c')}</span></sc-if><span data-g style="width:64px;text-align:right">${mut('{{ r.when }}')}</span></li>`, 7)}</ul>
<div data-m="lines" style="position:absolute;left:0;top:{{ top }};width:80px;height:364px;z-index:3;pointer-events:none"><svg class="gsvg" width="80" height="364" aria-hidden="true" style="top:0">${line('M20 130 V338', P, 'data-d="0" data-len="520"')}${line('M40 26 V78 C40 108 20 100 20 130', ORANGE, 'data-d="80" data-len="300"')}${line('M60 182 C60 208 20 204 20 234', TEAL, 'data-d="260" data-len="200"')}
${node(40, 26, ORANGE, 'data-d="60"')}${node(40, 78, ORANGE, 'data-d="200"')}${node(20, 130, P, 'data-d="0"')}${node(60, 182, TEAL, 'data-d="260"')}${node(20, 234, P, 'data-d="300"')}${node(20, 286, P, 'data-d="380"')}${node(20, 338, P, 'data-d="460"')}</svg></div>
${iff('merged', `<div style="position:absolute;left:0;top:0;width:80px;height:182px;z-index:3;pointer-events:none"><svg class="gsvg" width="80" height="182" aria-hidden="true" style="top:0">${line('M20 182 V26', P, 'data-j="140" data-len="380"')}${line('M40 78 C40 48 20 56 20 26', ORANGE, 'data-j="260" data-len="260"')}${node(20, 26, P, 'data-jn')}</svg><span class="gring" data-ring style="top:8px"></span></div>`, false)}</div>`)}</div>
<div style="flex:1 1 280px;min-width:0">${mpanel('about', '{{ aboutTitle }}', `<div style="padding:2px 16px 16px;display:grid;gap:12px">${p('{{ aboutText }}')}${facts([['Commit', code('{{ aboutId }}')], ['Lines joined', num('par', 'parents')], ['To push', num('push', 'push')]])}</div>`)}</div></div>`)}
${toast}`)}
${spec([
    ['Graph draws', 'The page opens, once per visit', '+Commit graph', '520 ms for main, 200 to 300 ms for a side line', 'The patch line at 80 ms, the other side line at 260 ms', 'Standard', 'Each line draws along itself from the newest commit down. A dot grows from nothing as its line reaches it, 160 ms, Spring.'],
    ['Words follow', 'With it', 'Lists', '200 ms', '35 ms each, 8 at most', 'Standard', 'Fades only. They can be read before the lines end.'],
    ['New commits', 'A fetch or a commit', '+Rows finding their place', '260 ms', 'None', 'Standard', 'The graph and every row slide down together by the height of the new rows, so lines never come apart.'],
    ['Two lines join', 'A merge is written', '+Commit graph', '940 ms in all: main 380 ms, the patch 260 ms, then the ring', 'Main at 140 ms, the patch at 260 ms', 'Standard', 'Main grows up from its last commit and the patch line bends in. Both arrive at 520 ms, the new dot lands with Spring and one ring opens to 2.2 times and fades, 420 ms.'],
    ['Label moves', 'With it', '+Rows finding their place', '260 ms', 'None', 'Standard', 'The label main leaves its old commit and stops on the new one.'],
    ['Undo', 'Undo, before it is pushed', '+Commit graph', '260 ms', 'None', 'Standard', 'The new row fades, the rest slide back and the label returns.'],
  ], 'Lines are drawn with their dash offset, the one place that is not position, size or opacity. Only lines on the screen are drawn, in one picture of 40 rows at most; scrolled in rows are already complete.')}`,
  methods: `  base = { merged: false, toast: '' };
  replay() { this.reset({ ...this.base }); this.run([[300, 'Draw again'], [1500, 'Merge into main'], [1900, 'Undo']]); }
  trace(el, delay, ms) { this.play(el, [{ strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 0 }, { opacity: 1, offset: 0.02 }, { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 1 }], ms, { delay, ease: this.ease.std }); }
  dot(el, delay) { this.play(el, [{ transform: 'scale(0)' }, { transform: 'none' }], 160, { delay, ease: this.ease.spring }); }
  drawAll() { this.root.querySelectorAll('.ln[data-d]').forEach((l) => this.trace(l, +l.dataset.d, +l.dataset.len)); this.root.querySelectorAll('.nd[data-d]').forEach((n) => this.dot(n, +n.dataset.d)); this.root.querySelectorAll('.ln[data-j],.nd[data-jn]').forEach((n) => this.play(n, [{ opacity: 0 }, { opacity: 1 }], 200)); [...this.root.querySelectorAll('.mrow')].forEach((r, i) => r.querySelectorAll('[data-g]').forEach((g) => this.play(g, [{ opacity: 0 }, { opacity: 1 }], 200, { delay: Math.min(i, 8) * 35 }))); }
  join() { this.root.querySelectorAll('.ln[data-j]').forEach((l) => this.trace(l, +l.dataset.j, +l.dataset.len)); this.dot(this.root.querySelector('[data-jn]'), 480); this.play(this.root.querySelector('[data-ring]'), [{ transform: 'scale(.3)', opacity: 0 }, { opacity: 0.9, offset: 0.1 }, { transform: 'scale(2.2)', opacity: 0 }], 420, { delay: 520 }); }
`,
  vals: `...(() => { const R = ${JSON.stringify(ROWS)}.map(([k, id, t, who, when]) => ({ k, id, t, who, when, main: k === 'c0' && !s.merged, patch: k === 'c1' }));
return { merged: s.merged, top: s.merged ? '52px' : '0px', rows: s.merged ? [{ k: 'cm', id: 'e90d114', t: 'Merge patch p1a2b3c: Add the seeding policy screen', who: 'demo-alice', when: 'Now', main: true, patch: false }, ...R] : R,
aboutTitle: s.merged ? 'Merged into main' : 'Ready to merge', aboutText: s.merged ? 'The seeding policy screen is part of main on this host. Nobody else has it until you push.' : 'The patch by demo-bo is accepted and has no conflicts with main.', aboutId: s.merged ? 'e90d114' : 'c77e0b1', parents: s.merged ? 2 : 1, push: s.merged ? 3 : 0,
draw: () => this.drawAll(), merge: () => { this.move({ merged: true, toast: 'Merged into main on this host.' }, { ms: 260, after: () => this.join() }); this.undoing = () => this.move({ merged: false, toast: '' }); }, replay: () => this.replay() }; })(),`,
});

// The map: place of every node in a 640 by 380 box.
const PEERS = [['seed', 'seed.example', 520, 70, 'Public seed'], ['friends', 'garden-friends', 560, 200, 'Community seed'], ['chen', 'demo-chen', 480, 320, 'Follows you'], ['bo', 'demo-bo', 90, 80, 'Delegate'], ['kit', 'demo-kit', 70, 290, 'Follows you']];
const ME = [310, 190];
const network = board({
  name: 'Motion-Network', title: 'A change travels to the peers that take it',
  note: { shows: 'Who has the newest version of a repository. When a peer really takes the commit, a small mark goes along the line to it. A peer that does not answer stops it halfway.', try: 'Press Replay. Then press Announce, and Fetch from demo-bo to see a change come the other way. Nothing moves while nothing happens.', unbuilt: 'The map and all movement on it are new. Today the page shows the output of the sync command. The marks need one event per peer from rad sync, which has not been tried with more than two nodes.' },
  state: "{ got: { bo: 1 }, going: '', busy: '', ahead: 0, said: 'Your last commit is on 1 of 5 peers shown.' }",
  css: `.mapn{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:4px;font-size:13px;white-space:nowrap}.mapn i{position:relative;width:40px;height:40px;border-radius:99px;display:grid;place-items:center;background:${v('surface-container-highest')};font-style:normal}.mapn i::after{content:'';position:absolute;inset:-4px;border-radius:99px;border:2.5px solid var(--add);opacity:0}.mapn[data-has="1"] i::after{opacity:1}.mapn[data-has="no"] i::after{opacity:1;border:2.5px dashed var(--del)}
.mark{border-radius:99px;background:${P};color:${v('on-primary')};font:600 12px/24px 'Google Sans Code',monospace;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.25)}.netbar{height:6px;border-radius:3px;background:${v('surface-container-highest')};overflow:hidden}.netbar>div{height:100%;transform-origin:0 0;border-radius:3px;background:var(--add);transition:transform .3s linear}`,
  body: `${stage(app({ nav: 'Repositories', tabs: ['demo-garden'], tab: 'demo-garden', busy: '{{ busyText }}' }, `${repoHead('Network', btn('Fetch from demo-bo', { icon: 'download', on: 'fetch', offIf: 'working' }) + btn('Announce c77e0b1', { kind: 'filled', icon: 'campaign', on: 'announce', offIf: 'working' }))}
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start"><div style="flex:2 1 600px;min-width:0">${mpanel('map', '', `<div style="overflow-x:auto"><div data-map style="position:relative;width:640px;height:380px;margin:0 auto" role="img" aria-label="garden-host in the middle with five peers around it"><svg width="640" height="380" aria-hidden="true" style="position:absolute;inset:0">${PEERS.map(([, , x, y]) => `<path d="M${ME[0]} ${ME[1]} L${x} ${y}" stroke="${v('outline-variant')}" stroke-width="2"></path>`).join('')}</svg>
<div class="mapn" data-node="me" data-has="1" style="left:${ME[0]}px;top:${ME[1]}px"><i style="width:56px;height:56px;background:${v('primary-container')};color:${v('on-primary-container')}">${ic('hub', 28)}</i><strong style="font-weight:600;background:${v('surface-container-low')};padding:0 4px">garden-host</strong></div>
${PEERS.map(([k, n, x, y]) => `<div class="mapn" data-node="${k}" data-has="{{ h_${k} }}" style="left:${x}px;top:${y + 10}px"><i>${ic(k === 'seed' || k === 'friends' ? 'dns' : 'person', 20)}</i><span style="background:${v('surface-container-low')};padding:0 4px">${n}</span></div>`).join('')}</div></div>`)}</div>
<div style="flex:1 1 340px;min-width:0;display:flex;flex-direction:column;gap:16px">${mpanel('reach', 'Newest commit', `<div style="padding:2px 16px 16px;display:grid;gap:10px"><div style="font-size:15px">${num('has', 'has')} of 5 peers have ${code('c77e0b1')}</div><div class="netbar" role="progressbar" aria-valuemin="0" aria-valuemax="5" aria-valuenow="{{ has }}" aria-label="Peers that have it"><div style="transform:scaleX({{ part }})"></div></div><span role="status" style="font-size:13px;line-height:1.45;color:${v('on-surface-variant')}">{{ said }}</span></div>`)}
${mpanel('peers', 'Peers', `<ul>${each('peers', 'r', `<li class="mrow row" data-row data-m="{{ r.k }}" style="min-height:48px"><div style="flex:1;min-width:0"><strong style="font-weight:600">{{ r.n }}</strong><br>${mut('{{ r.d }}')}</div><sc-if value="{{ r.ok }}" hint-placeholder-val="{{ false }}">${badge('Has it', 'ok', 'check')}</sc-if><sc-if value="{{ r.no }}" hint-placeholder-val="{{ false }}">${badge('No answer', 'bad', 'close')}</sc-if><sc-if value="{{ r.old }}" hint-placeholder-val="{{ true }}">${badge('Older version')}</sc-if></li>`, 5)}</ul>`)}</div></div>`))}
${spec([
    ['Change travels out', 'The peer says it has the commit', '+Between nodes', '520 ms', 'None. Peers that answer in the same 100 ms leave 60 ms apart', 'Emphasized', 'A mark with the first letters of the commit goes along the line. It is drawn when the answer has come, never as a guess.'],
    ['It lands', 'The mark arrives', '+Between nodes', '240 ms', 'None', 'Standard', 'The peer swells to 1.18 times and back, and its ring turns solid. Its row says Has it and moves up among those that do, 260 ms.'],
    ['Change travels in', 'A fetch brings a new commit', '+Between nodes', '520 ms', 'None', 'Emphasized', 'The same mark, from the peer to this node.'],
    ['No answer', 'The peer times out', '+Between nodes', '700 ms', 'None', 'Standard', 'The mark goes 45 percent of the way in 300 ms, stops for 120 ms, turns to the error colour and fades. The ring is dashed and the row says No answer.'],
    ['Count and bar', 'With each landing', '+Numbers, Progress', '200 ms and 300 ms', 'None', 'Linear', 'The number rolls by one and the bar goes on to the next fifth. The bar never runs ahead of the count.'],
  ], 'Nothing on the map moves on its own: no pulsing lines and no drifting nodes. More than 12 answers in one second become one mark with a number. With motion off the rings, rows and counts change at once and the words in the status line say the same.')}`,
  methods: `  base = { got: { bo: 1 }, busy: '', said: 'Your last commit is on 1 of 5 peers shown.' };
  replay() { this.reset({ ...this.base }); this.run([[400, 'Announce c77e0b1'], [4300, 'Fetch from demo-bo']]); }
  wait(ms) { return new Promise((r) => setTimeout(r, ms * this.tempo())); }
  mark(a, b, text, fail) {
    if (this.still()) return Promise.resolve();
    const at = (k) => { const r = this.root.querySelector('[data-node="' + k + '"] i').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = at(a), [X, Y] = at(b), m = document.createElement('i');
    m.className = 'mark'; m.textContent = text; m.style.fontStyle = 'normal'; this.place(m, { left: x - 26, top: y - 12, width: 52, height: 24 });
    const go = (f) => 'translate(' + (X - x) * f + 'px,' + (Y - y) * f + 'px)';
    return new Promise((done) => { const end = () => { m.remove(); done(); };
      if (fail) { setTimeout(() => { m.style.background = 'var(--del)'; m.style.color = '${v('surface')}'; }, 320 * this.tempo()); this.play(m, [{ transform: 'scale(.6)', opacity: 0 }, { transform: go(0.45), opacity: 1, offset: 0.43, easing: 'linear' }, { transform: go(0.45), opacity: 1, offset: 0.72 }, { transform: go(0.42) + ' scale(.8)', opacity: 0 }], 700, { id: 'mark', end }); }
      else this.play(m, [{ transform: 'scale(.6)', opacity: 0 }, { opacity: 1, offset: 0.12 }, { transform: go(0.9), opacity: 1, offset: 0.9 }, { transform: go(1) + ' scale(.6)', opacity: 0 }], 520, { id: 'mark', ease: this.ease.emph, end }); });
  }
  land(k) { const i = this.root.querySelector('[data-node="' + k + '"] i'); this.play(i, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.4 }, { transform: 'scale(1)' }], 240, { ease: this.ease.std }); }
  async send(list) {
    const job = (this.job = {}); this.setState({ busy: 'Announcing', got: { bo: 1 }, said: 'Waiting for the first answer.' });
    for (const [k, ms, ok] of list) { await this.wait(ms); if (this.job !== job) return; await this.mark('me', k, 'c77e', !ok); if (this.job !== job) return; const n = Object.values(this.state.got).filter((x) => x === 1).length; this.move({ got: { ...this.state.got, [k]: ok ? 1 : 'no' }, said: ok ? n + 1 + ' peers have it. Waiting for the others.' : k === 'chen' ? 'demo-chen did not answer in 10 seconds.' : '' }, { after: () => ok && this.land(k) }); }
    await this.wait(500); if (this.job === job) this.setState({ busy: '', said: '4 of 5 have it. demo-chen gets it from any of them when it is back.' });
  }
`,
  vals: `...(() => { const P = ${JSON.stringify(PEERS)}, rank = (k) => s.got[k] === 1 ? 0 : s.got[k] === 'no' ? 2 : 1, has = Object.values(s.got).filter((x) => x === 1).length;
return { ...Object.fromEntries(P.map(([k]) => ['h_' + k, String(s.got[k] ?? 0)])), has, part: has / 5, said: s.said, working: !!s.busy, busyText: s.busy || '2 working',
peers: [...P].sort((a, b) => rank(a[0]) - rank(b[0])).map(([k, n, , , d]) => ({ k, n, d, ok: s.got[k] === 1, no: s.got[k] === 'no', old: !s.got[k] })),
announce: () => { this.send([['seed', 420, 1], ['kit', 260, 1], ['chen', 300, 0], ['friends', 200, 1]]); },
fetch: async () => { const job = (this.job = {}); this.setState({ busy: 'Fetching', said: 'Asking demo-bo for new commits.' }); await this.wait(400); if (this.job !== job) return; await this.mark('bo', 'me', 'f20b'); if (this.job !== job) return; this.land('me'); this.setState({ busy: '', said: 'demo-bo sent 1 new commit, f20b8aa.' }); }, replay: () => { this.job = null; this.replay(); } }; })(),`,
});

const TREE = [['folder', 'src', 'Add seeding policy screen', '2 days ago'], ['folder', 'assets', 'Keep the focus ring in the dark theme', '12 days ago'], ['description', 'CHANGELOG.md', 'Explain what each scope keeps', '3 hours ago'], ['description', 'Cargo.toml', 'Read very long files in parts', '9 days ago'], ['description', 'README.md', 'Initial commit', '3 weeks ago']];
const bone = (w, h = 12) => `<span style="display:block;width:${w}px;max-width:100%;height:${h}px;border-radius:6px;background:${v('surface-container-highest')}"></span>`;
const loading = board({
  name: 'Motion-Loading', title: 'Outlines become the content',
  note: { shows: 'Opening the source of a repository that is still being fetched. Outlines stand exactly where the words will be and turn into them row by row. The bar moves smoothly between reports.', try: 'Press Replay. Then choose Fast answer and Load again: no outline is shown at all. Choose Fails.', unbuilt: 'Today there is one round spinner in the middle and the page jumps when the list arrives. Outlines, the smooth bar and rolling numbers are new.' },
  state: "{ at: 'done', how: 'slow', pct: 100, n: 1204 }",
  css: `.ph{position:relative;display:grid;align-items:center}.ph>*{grid-area:1/1}.ph .bone{pointer-events:none}.lbar{height:6px;border-radius:3px;background:${v('surface-container-highest')};overflow:hidden}.lbar>div{height:100%;border-radius:3px;background:${P};transform-origin:0 0}`,
  body: `${stage(app({ nav: 'Repositories', tabs: ['radicle-desktop'], tab: 'radicle-desktop', busy: '{{ busyText }}' }, `${head('radicle-desktop', 'Desktop app for Radicle', btn('Load again', { icon: 'refresh', on: 'load' }))}
${row(`${chip('Slow answer', 'isSlow', 'toSlow')}${chip('Fast answer', 'isFast', 'toFast')}${chip('Fails', 'isBad', 'toBad')}`)}
${mpanel('fetch', '', `<div style="padding:14px 16px;display:grid;gap:10px"><div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;min-height:28px"><strong style="font-weight:600">{{ word }}</strong><span style="flex:1"></span><span style="font-size:13px">${num('objects', 'objects')} of 1,204 objects</span>${iff('done', `<span data-tick>${badge('In sync', 'ok', 'check')}</span>`)}</div><div class="lbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="{{ pct }}" aria-label="Fetching radicle-desktop"><div data-bar style="transform:scaleX({{ part }});background:{{ barColor }}"></div></div></div>`)}
${mpanel('files', '', `<ul>${each('rows', 'r', `<li class="mrow row" style="min-height:48px"><div class="ph" style="flex:1;min-width:0"><div data-real data-i="{{ r.i }}" style="display:flex;align-items:center;gap:12px;visibility:{{ r.real }}"><span class="ms" aria-hidden="true" style="font-size:20px;color:${P}">{{ r.icon }}</span><strong style="font-weight:600;width:150px">{{ r.n }}</strong><span class="mr-wide" style="flex:1;color:${v('on-surface-variant')};font-size:13px">{{ r.d }}</span>${mut('{{ r.when }}')}</div><sc-if value="{{ r.bone }}" hint-placeholder-val="{{ false }}"><div class="bone" data-bone data-i="{{ r.i }}" aria-hidden="true" style="display:flex;align-items:center;gap:12px">${bone(20, 20)}<span style="width:150px">${bone(104)}</span><span class="mr-wide" style="flex:1">${bone(230)}</span>${bone(64)}</div></sc-if></div></li>`, 5)}</ul>${iff('failed', `<div style="position:absolute;inset:0;border-radius:20px;background:${v('surface-container-low')};border:${LINE};display:grid;align-content:center;justify-items:center;gap:8px;padding:16px;text-align:center" data-fail><strong>The files did not arrive</strong>${help('seed.example stopped answering at 746 of 1,204 objects. What arrived is kept.')}${btn('Try again', { on: 'load' })}</div>`, false)}`)}`))}
${spec([
    ['Outline appears', 'Nothing has arrived after 150 ms', '+Outline to content', '160 ms', '150 ms', 'Linear', 'Fades in, at the size and place of the real rows. An answer within 150 ms never shows one.'],
    ['Outline becomes content', 'The rows arrive', '+Outline to content', '200 ms', '25 ms each, 8 at most', 'Standard', 'Words fade in as the bars fade out in the same place. Nothing changes height. Once shown, an outline stays at least 300 ms.'],
    ['Bar moves', 'A report arrives', 'Progress', 'The time between the last two reports, 200 to 800 ms', 'None', 'Linear', 'The fill scales from the left to the reported part. It never goes past a report and never goes back.'],
    ['Numbers', 'A report arrives', '+Numbers', '200 ms', 'None', 'Standard', 'Rolls to the reported number.'],
    ['Finished', 'The last report', 'Progress', '260 ms', 'None', 'Spring', 'In sync grows from 80 percent at the end of the line.'],
    ['Failed', 'The answer is an error', '+Outline to content', '200 ms', 'None', 'Standard', 'The bar stops where it was and changes colour. The outlines fade into the reason, in the same box.'],
  ], 'An outline does not shimmer. The bar beside it says that work goes on. If nothing arrives for 5 seconds the line says since when, instead of moving something. Screen readers hear Loading once and then the result.')}`,
  methods: `  replay() { this.reset({ how: 'slow' }); this.run([[300, 'Load again'], [2900, 'Fast answer'], [300, 'Load again'], [900, 'Fails'], [300, 'Load again']]); }
  wait(ms) { return new Promise((r) => setTimeout(r, ms * this.tempo())); }
  bar(from, to, ms) { this.play(this.root.querySelector('[data-bar]'), [{ transform: 'scaleX(' + from + ')' }, { transform: 'scaleX(' + to + ')' }], ms, { id: 'bar', ease: 'linear' }); }
  bones() { return [...this.root.querySelectorAll('[data-bone]')]; }
  async load() {
    const job = (this.job = {}), how = this.state.how, same = () => this.job === job;
    this.setState({ at: 'wait', pct: 0, n: 0 });
    if (how === 'fast') { await this.wait(110); if (same()) this.fill(false); return; }
    await this.wait(150); if (!same()) return;
    this.setState({ at: 'bones' }); this.bones().forEach((b) => this.play(b, [{ opacity: 0 }, { opacity: 1 }], 160, { ease: 'linear' }));
    let was = 0;
    for (const [ms, pct] of [[250, 18], [420, 41], [360, 62], [520, 83], [300, 100]]) {
      await this.wait(ms); if (!same()) return;
      if (how === 'bad' && pct > 62) { this.move({ at: 'failed' }, { after: () => this.play(this.root.querySelector('[data-fail]'), [{ opacity: 0 }, { opacity: 1 }], 200) }); return; }
      this.move({ pct, n: Math.round(12.04 * pct) }); this.bar(was / 100, pct / 100, ms); was = pct;
    }
    await this.wait(200); if (same()) this.fill(true);
  }
  fill(outlines) {
    const old = outlines && !this.still() ? this.bones().map((b) => this.ghost(b)) : [];
    this.move({ at: 'done', pct: 100, n: 1204 }, { after: () => {
      old.forEach((g, i) => this.play(g, [{ opacity: 1 }, { opacity: 0 }], 200, { delay: Math.min(i, 8) * 25, end: () => g.remove() }));
      this.root.querySelectorAll('[data-real]').forEach((x, i) => this.play(x, [{ opacity: 0 }, { opacity: 1 }], outlines ? 200 : 120, { delay: outlines ? Math.min(i, 8) * 25 : 0 }));
      this.play(this.root.querySelector('[data-tick]'), [{ transform: 'scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260, { ease: this.ease.spring });
    } });
  }
`,
  vals: `...(() => { const T = ${JSON.stringify(TREE)}, bad = s.at === 'failed', done = s.at === 'done';
return { done, failed: bad, word: done ? 'Fetched from seed.example' : bad ? 'Stopped' : 'Fetching from seed.example', busyText: done || bad ? '1 working' : '2 working', objects: (s.n ?? 1204).toLocaleString('en'), pct: s.pct ?? 100, part: (s.pct ?? 100) / 100, barColor: bad ? 'var(--del)' : '${P}',
rows: T.map(([icon, n, d, when], i) => ({ i, icon, n, d, when, real: done ? 'visible' : 'hidden', bone: s.at === 'bones' })), isSlow: s.how === 'slow', isFast: s.how === 'fast', isBad: s.how === 'bad', toSlow: set({ how: 'slow' }), toFast: set({ how: 'fast' }), toBad: set({ how: 'bad' }), load: () => { this.load(); }, replay: () => { this.job = null; this.reset({ at: 'done', pct: 100, n: 1204 }); this.replay(); } }; })(),`,
});

// Big moments. Every picture is made of the thing that happened.
const G = 'var(--add)', R = 'var(--del)';
const ray = (x, y, i) => `<path class="ln" pathLength="1" data-go="line" data-at="${180 + i * 90}" data-ms="260" d="M160 100 L${x} ${y}" stroke="${P}" stroke-width="3" fill="none" stroke-linecap="round"></path>`;
const dotAt = (x, y, r, c, at, extra = '') => `<circle class="nd" data-go="pop" data-at="${at}" cx="${x}" cy="${y}" r="${r}" fill="${c}" ${extra}></circle>`;
const FAR = [[36, 52], [284, 40], [300, 128], [212, 178], [44, 156]];
const art = {
  publish: `${FAR.map(([x, y], i) => ray(x, y, i)).join('')}${FAR.map(([x, y], i) => dotAt(x, y, 11, i < 3 ? P : v('outline'), 340 + i * 90)).join('')}<g class="nd" data-go="pop" data-at="0"><rect x="126" y="72" width="68" height="56" rx="12" fill="${P}"></rect><path d="M143 90 H177 M143 101 H177 M143 112 H165" stroke="${v('on-primary')}" stroke-width="4" stroke-linecap="round"></path></g>`,
  online: `<circle class="nd" data-go="ring" data-at="560" cx="160" cy="100" r="44" fill="none" stroke="${G}" stroke-width="4"></circle>${[0, 1, 2, 3, 4, 5].map((i) => { const a = (i * 60 - 90) * Math.PI / 180, x = Math.round(160 + 66 * Math.cos(a)), y = Math.round(100 + 66 * Math.sin(a)); return `<path class="ln" pathLength="1" data-go="line" data-at="${60 + i * 60}" data-ms="220" d="M${x} ${y} L160 100" stroke="${G}" stroke-width="4" stroke-linecap="round"></path>${dotAt(x, y, 10, G, i * 60)}`; }).join('')}${dotAt(160, 100, 20, G, 520)}`,
  account: `${[[56, -60, 290], [72, 100, 270], [88, 200, 240]].map(([r, a, w], i) => { const at = (d) => `${(160 + r * Math.cos(d * Math.PI / 180)).toFixed(1)} ${(100 + r * Math.sin(d * Math.PI / 180)).toFixed(1)}`; return `<path class="ln" pathLength="1" data-go="line" data-at="${i * 90}" data-ms="480" d="M${at(a)} A${r} ${r} 0 1 1 ${at(a + w)}" stroke="${P}" stroke-opacity="${1 - i * 0.28}" stroke-width="5" stroke-linecap="round" fill="none"></path>`; }).join('')}<g class="nd" data-go="pop" data-at="380"><circle cx="160" cy="100" r="38" fill="hsl(255 50% 30%)"></circle><text x="160" y="114" text-anchor="middle" font-size="40" font-weight="700" fill="#fff">A</text></g>`,
  merge: `<path class="ln" pathLength="1" data-go="line" data-at="0" data-ms="520" d="M20 130 H250" stroke="${P}" stroke-width="6" stroke-linecap="round" fill="none"></path><path class="ln" pathLength="1" data-go="line" data-at="60" data-ms="460" d="M20 56 H130 C190 56 190 130 250 130" stroke="${ORANGE}" stroke-width="6" stroke-linecap="round" fill="none"></path>${dotAt(60, 130, 11, P, 60)}${dotAt(70, 56, 11, ORANGE, 100)}${dotAt(130, 56, 11, ORANGE, 220)}${dotAt(250, 130, 17, P, 480)}<circle class="nd" data-go="ring" data-at="540" cx="250" cy="130" r="22" fill="none" stroke="${P}" stroke-width="4"></circle>`,
  failed: `<path class="ln" pathLength="1" data-go="line" data-at="0" data-ms="320" d="M52 100 H164" stroke="${R}" stroke-width="5" stroke-linecap="round" fill="none"></path><path class="ln" d="M204 100 H268" stroke="${v('outline')}" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 12" fill="none"></path><rect x="24" y="72" width="60" height="56" rx="12" fill="${v('surface-container-highest')}" stroke="${v('outline')}" stroke-width="2"></rect><circle cx="284" cy="100" r="16" fill="none" stroke="${v('outline')}" stroke-width="3"></circle><g class="nd" data-go="fall" data-at="320"><path d="M175 91 L193 109 M193 91 L175 109" stroke="${R}" stroke-width="6" stroke-linecap="round"></path></g>`,
};
const MOM = {
  publish: ['demo-garden is on the network', '3 seeds have it. Anyone with the id can fetch it.', 'Copy the id', 'Publish demo-garden', 'cell_tower'],
  online: ['garden-host is online', '14 peers are connected. Your repositories are being shared.', 'See the peers', 'Start the node', 'hub'],
  account: ['demo-alice owns this host', 'You can add other people and choose what they may do.', 'Open Home', 'Create the owner account', 'person_add'],
  merge: ['The seeding policy screen is in main', '2 commits by demo-bo. Push to share them.', 'Push to Radicle', 'Merge the patch', 'merge'],
  failed: ['The push did not get through', 'Someone else pushed first. Your 2 commits are safe on this host.', 'Fetch and try again', 'Push and fail', 'sync_problem'],
};
const moments = board({
  name: 'Motion-Moments', title: 'A few big moments',
  note: { shows: 'Four events that get the whole window, each with a picture made of what happened, and one failure that looks different on purpose: nothing springs, nothing opens, the line stops short.', try: 'Press each button. Press the first answer at once, before the picture ends: it works. Press Replay to see all five.', unbuilt: 'All five pictures. Starting a host already has a full window result; these use the same setting, Results. Each event shows its picture only the first time, except failures, which always do. Closing with a key or a press outside is not on this board.' },
  state: "{ at: '' }",
  css: `.nd{transform-box:fill-box;transform-origin:center}[data-go=ring]{opacity:0}.mom{position:absolute;inset:0;z-index:20;display:grid;place-items:center;padding:20px;background:${v('surface')}}.mom svg{width:min(480px,100%);height:auto}.mom[data-bad="true"]{background:color-mix(in srgb,var(--del-bg) 55%,${v('surface')})}`,
  body: `${stage(`${app({ nav: 'Home' }, `${head('Big moments', 'Kept for events that happen rarely and matter. Everything else stays small.')}
${mpanel('list', '', `<ul>${Object.entries(MOM).map(([k, m]) => `<li class="mrow row" style="min-height:64px">${ic(m[4], 22, 0, `color:${k === 'failed' ? 'var(--del)' : P}`)}<div style="flex:1 1 260px;min-width:0"><strong style="font-weight:600">${m[0]}</strong><br>${mut(m[1])}</div>${btn(m[3], { on: `go_${k}` })}</li>`).join('')}</ul>`)}`)}
${iff('open', `<div class="mom" data-mom data-bad="{{ bad }}" role="alertdialog" aria-modal="true" aria-label="{{ title }}"><div style="display:grid;justify-items:center;gap:22px;text-align:center;max-width:560px">${Object.entries(art).map(([k, a]) => iff(`is_${k}`, `<svg viewBox="0 0 320 200" aria-hidden="true">${a}</svg>`, k === 'publish')).join('')}<div data-words style="display:grid;gap:8px"><h2 style="margin:0;font-size:28px;line-height:34px;font-weight:650">{{ title }}</h2><p style="margin:0;font-size:16px;line-height:1.5;color:${v('on-surface')}">{{ text }}</p></div><div data-acts style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center">${btn('{{ first }}', { kind: 'filled', on: 'close' })}${btn('Close', { kind: 'text', on: 'close' })}</div></div></div>`, false)}`)}
${spec([
    ['Window fills', 'The event is confirmed by the host', 'Results', '200 ms', 'None', 'Standard', 'The page fades to the plain surface. Sounds and messages wait until it closes.'],
    ['Repository published', 'The first seed has it', 'Results', '980 ms', 'Lines 90 ms apart from 180 ms', 'Standard, dots Spring', 'The repository stands still and lines reach out. One dot is lit for each seed that really has it.'],
    ['Node online', 'The first peer connects', 'Results', '980 ms', 'Six peers 60 ms apart', 'Standard, dots Spring', 'Peers come first and their lines run in to the middle. The node lights last and one ring opens.'],
    ['First account', 'The owner account is saved', 'Results', '660 ms', 'Arcs 90 ms apart', 'Standard, face Spring', 'Three arcs, like the lines of a fingerprint, close around the first letter of the name.'],
    ['Lines join', 'The first merge on this host', 'Results', '960 ms', 'None', 'Standard, dot Spring', 'Two lines meet in one commit and one ring opens.'],
    ['Push failed', 'The push is refused', 'Results', '560 ms', 'None', 'Standard', 'The line stops short and a cross drops 14px and stays. No spring, no ring, no shaking, another background.'],
    ['Words and buttons', 'With each', 'Results', '220 ms', '80 ms', 'Standard', 'Rise 8px while the picture is still going. The first button has the focus at once and any key or press outside ends the picture.'],
  ], 'Never two in a row: a second event within 10 seconds becomes a normal message. If the window is not in front, only the message is shown. With motion off, reduced motion or Low stimulation the finished picture and the words are there at once.')}`,
  methods: `  replay() { this.reset({ at: '' }); this.run([[300, 'Publish demo-garden'], [1700, 'Close'], [300, 'Start the node'], [1700, 'Close'], [300, 'Create the owner account'], [1700, 'Close'], [300, 'Merge the patch'], [1700, 'Close'], [300, 'Push and fail'], [1700, 'Close']]); }
  start(k) {
    this.move({ at: k }, { quiet: true, after: () => {
      const m = this.root.querySelector('[data-mom]'), E = this.ease;
      this.play(m, [{ opacity: 0 }, { opacity: 1 }], 200);
      m.querySelectorAll('[data-go]').forEach((x) => { const go = x.dataset.go, delay = +x.dataset.at;
        if (go === 'line') this.play(x, [{ strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 0 }, { opacity: 1, offset: 0.02 }, { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 1 }], +x.dataset.ms, { delay });
        if (go === 'pop') this.play(x, [{ transform: 'scale(0)' }, { transform: 'none' }], 280, { delay, ease: E.spring });
        if (go === 'ring') this.play(x, [{ transform: 'scale(.5)', opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: 'scale(2.1)', opacity: 0 }], 420, { delay });
        if (go === 'fall') this.play(x, [{ transform: 'translateY(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240, { delay }); });
      m.querySelectorAll('[data-words],[data-acts]').forEach((x) => this.play(x, [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, { delay: 80 }));
      m.querySelector('button')?.focus({ preventScroll: true });
    } });
  }
`,
  vals: `...(() => { const M = ${JSON.stringify(MOM)}, m = M[s.at] ?? M.publish; return { open: !!s.at, bad: String(s.at === 'failed'), title: m[0], text: m[1], first: m[2], ...Object.fromEntries(Object.keys(M).flatMap((k) => [['is_' + k, s.at === k], ['go_' + k, () => this.start(k)]])),
close: () => { const el = this.root.querySelector('[data-mom]'); this.move({ at: '' }, { quiet: true, before: () => { if (!el) return; const g = this.ghost(el), w = g.firstElementChild; this.play(w, [{ opacity: 1 }, { opacity: 0 }], 60, { ease: 'linear', end: () => { w.style.visibility = 'hidden'; } }); this.play(g, [{ opacity: 1 }, { opacity: 0 }], 160, { ease: 'linear', end: () => g.remove() }); } }); }, replay: () => this.replay() }; })(),`,
});

// Phone.
const bar48 = `<div style="flex:none;min-height:56px;display:flex;align-items:center;gap:8px;padding:0 12px;border-top:1px dashed ${v('outline')};background:${v('surface')};position:relative;z-index:30">${btn('Replay', { icon: 'replay', on: 'replay', big: true })}${chip('Slow', 'slow', 'flipSlow', { big: true })}${chip('Timings', 'times', 'flipTimes', { big: true })}</div>`;
const timings = (rows) => iff('times', `<section aria-label="Timings" style="position:absolute;left:0;right:0;bottom:56px;z-index:29;max-height:560px;overflow-y:auto;background:${v('surface')};border-top:1px dashed ${v('outline')};padding:12px 16px">${mut('On this board only')}${rows.map(([a, b, c]) => `<div style="padding:8px 0;border-top:${LINE};margin-top:8px"><strong style="font-weight:600">${a}</strong><br>${code(b, 'font-size:12.5px')}<br>${mut(c)}</div>`).join('')}</section>`, false);
const TV = `times: !!s.times, flipTimes: flip('times'),`;
const phoneStage = (x) => `<div style="position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden">${x}</div>`;
const phoneRow = (n) => `<li class="mrow" data-row data-m="{{ ${n}.k }}" style="min-height:76px;isolation:isolate;margin:0;padding:8px 16px;border-radius:0"><span class="tint" data-s="{{ ${n}.k }}:tint" data-fit="box" data-tint style="border-radius:0"></span><div style="flex:1;min-width:0"><button type="button" class="tl" onClick="{{ ${n}.go }}" style="min-height:44px;width:100%"><span data-s="{{ ${n}.k }}:title" style="display:block;font-size:15px;line-height:20px">{{ ${n}.title }}</span></button><div style="display:flex;gap:8px;align-items:center"><span data-s="{{ ${n}.k }}:state" style="display:inline-block">${badge('Open', 'open', 'merge')}</span><span data-s="{{ ${n}.k }}:who" style="display:inline-block;font-size:13px">{{ ${n}.who }}</span><span data-rest style="font-size:13px;color:${v('on-surface-variant')}">{{ ${n}.when }}</span></div></div></li>`;
const PP = [['a', 'Add the seeding policy screen', 'demo-bo', '3 hours ago', 'The node page says how many repositories it keeps but not why. This adds a screen that lists each policy.'], ['b', 'Try a faster diff parser', 'demo-chen', '2 days ago', 'Reads the diff in one pass.'], ['c', 'Name the port in the start message', 'demo-alice', '4 days ago', 'The message says the address without the port.'], ['d', 'Sort peers by last contact', 'demo-chen', '1 week ago', 'Peers you spoke to last come first.']];
const NAV = [['Home', 'home'], ['Repositories', 'folder_open'], ['Inbox', 'inbox'], ['Git', 'account_tree']];
const phoneOpen = board({
  name: 'Motion-Phone-Open', title: 'Phone: a row becomes the page', w: 360, h: 780, phone: true,
  note: { shows: 'On a phone a patch opens from its row and Back returns it. The bottom bar moves the page in the direction of the tab.', try: 'Press Replay. Then open a patch and press the back arrow. Go from Repositories to Git and back.', unbuilt: 'All of it. Swiping from the left edge should drive the same movement with the finger; that is not on this board.' },
  state: "{ nav: 'Repositories', at: '' }",
  body: `${phoneStage(`<header style="flex:none;min-height:56px;display:flex;align-items:center;padding:0 4px;background:${v('surface-container')}">${iff('one', `<button type="button" aria-label="Back" onClick="{{ back }}" style="width:48px;height:48px;border:0;background:transparent;color:inherit;display:grid;place-items:center">${ic('arrow_back', 24)}</button>`, false)}<h1 style="margin:0;padding-left:12px;font-size:18px;font-weight:600">{{ bar }}</h1></header>
<main style="flex:1;min-height:0;overflow:hidden auto;position:relative"><div data-page data-main>${iff('list', `<ul style="list-style:none;margin:0;padding:0">${each('patches', 'r', phoneRow('r'), 4)}</ul>`)}
${iff('one', `<div><div style="position:relative;isolation:isolate;padding:16px"><span class="tint" data-s="{{ p.k }}:tint" data-fit="box" data-tint style="border-radius:0"></span><h2 data-s="{{ p.k }}:title" style="margin:0 0 8px;font-size:22px;line-height:28px;font-weight:600">{{ p.title }}</h2><div style="display:flex;gap:8px;align-items:center"><span data-s="{{ p.k }}:state" style="display:inline-block">${badge('Open', 'open', 'merge')}</span><span data-s="{{ p.k }}:who" style="display:inline-block;font-size:13px">{{ p.who }}</span><span data-b data-late style="font-size:13px;color:${v('on-surface-variant')}">{{ p.when }}</span></div></div><div data-b style="padding:0 16px 16px;font-size:15px;line-height:1.5">{{ p.text }}</div><div data-b style="padding:0 16px;display:grid;gap:8px">${btn('Accept', { big: true, icon: 'check' })}${btn('Ask for changes', { kind: 'outlined', big: true })}</div></div>`, false)}
${iff('other', `<div style="padding:16px;font-size:15px;line-height:1.5">{{ otherText }}</div>`, false)}</div></main>
<nav aria-label="Main" style="flex:none;height:64px;display:flex;background:${v('surface-container')};border-top:${LINE}">${each('nav', 't', `<button type="button" aria-current="{{ t.cur }}" onClick="{{ t.go }}" style="flex:1;border:0;padding:0;background:transparent;font:inherit;font-size:12px;color:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px"><span style="position:relative;width:52px;height:28px;display:grid;place-items:center"><sc-if value="{{ t.on }}" hint-placeholder-val="{{ false }}"><span data-m="pill" data-fit="box" style="position:absolute;inset:0;border-radius:99px;background:${v('secondary-container')}"></span></sc-if><span class="ms" aria-hidden="true" style="font-size:22px;position:relative">{{ t.i }}</span></span>{{ t.n }}</button>`, 4)}</nav>
${timings([['Row to page', '320 ms, Emphasized 0.3, 0, 0.1, 1', 'Title, state and person move to the page. The title changes size by crossfade, because it wraps on two lines.'], ['Back', '280 ms, Emphasized', 'The same, the other way. Rows above come from 20px up, rows below from 20px down.'], ['Other content', '220 ms, Standard 0.2, 0, 0, 1, after 40 ms, 30 ms each', 'Rises 12px.'], ['Bottom bar', '220 ms, Standard, after 50 ms', 'The page comes 40px from the side of the tab.'], ['Marker', '260 ms, Emphasized', 'The pill glides to the new tab.']])}`)}${bar48}`,
  methods: `  replay() { this.reset({ nav: 'Repositories', at: '', times: false }); this.run([[400, 'Try a faster diff parser'], [1300, 'Back'], [1100, 'Git'], [900, 'Home']]); }
`,
  vals: `${TV} ...(() => { const P = ${JSON.stringify(PP)}.map(([k, title, who, when, text]) => ({ k, title, who, when, text, go: () => this.open(k, { at: k }) })), N = ${JSON.stringify(NAV)}, names = N.map((n) => n[0]), list = s.nav === 'Repositories' && !s.at;
return { patches: P, p: P.find((x) => x.k === s.at) ?? P[0], list, one: s.nav === 'Repositories' && !!s.at, other: s.nav !== 'Repositories', otherText: { Home: 'Three things need you today.', Inbox: '3 unread messages.', Git: '5 changed files, 2 of them staged.' }[s.nav] ?? '', bar: s.nav === 'Repositories' ? (s.at ? 'Patch' : 'demo-garden patches') : s.nav, back: () => this.open(this.state.at, { at: '' }, true),
nav: N.map(([n, i]) => ({ n, i, on: n === s.nav, cur: n === s.nav ? 'page' : 'false', go: () => { const a = names.indexOf(this.state.nav), b = names.indexOf(n); if (a !== b) this.slide('[data-main]', { nav: n, at: '' }, b > a ? 1 : -1); } })), replay: () => this.replay() }; })(),`,
});

const PF = [['site', 'src/site.rs', '+2 -1', 1], ['build', 'src/build.rs', '+1', 0], ['draft', 'draft.md', 'New file', 0]];
const pfRow = (verb, icon) => `<li class="mrow" data-row data-m="f-{{ f.id }}" style="min-height:56px;padding:4px 4px 4px 16px;margin:0;border-radius:0"><span style="flex:1;min-width:0">${code('{{ f.path }}')}<br>${mut('{{ f.n }}')}</span><button type="button" aria-label="${verb} {{ f.path }}" onClick="{{ f.flip }}" style="width:48px;height:48px;border:0;border-radius:99px;background:transparent;color:${P};display:grid;place-items:center">${ic(icon, 24)}</button></li>`;
const ph2 = (id, t, n) => `<div data-m="h-${id}" style="min-height:44px;padding:0 16px;display:flex;align-items:center;gap:8px"><h2 style="margin:0;font-size:15px;font-weight:600">${t}</h2>${mut(num(`n-${id}`, n))}</div>`;
const phoneSheet = board({
  name: 'Motion-Phone-Sheet', title: 'Phone: staging and the commit sheet', w: 360, h: 780, phone: true,
  note: { shows: 'Staging on a phone, and a sheet that grows out of the Commit button. Closing it puts it back. Committing sends the files into the message that says so.', try: 'Press Replay. Then stage a file, press Commit, and close the sheet while it is still rising.', unbuilt: 'All of the movement. Dragging the sheet down with a finger is not on this board; it should follow the finger and use the same closing curve when it is let go.' },
  state: `{ files: ${JSON.stringify(PF.map((f) => [f[0], f[3]]))}, sheet: false, toast: '' }`,
  css: `.mtoast{bottom:84px;padding:0 12px}`,
  body: `${phoneStage(`<header style="flex:none;min-height:56px;display:flex;align-items:center;padding:0 16px;background:${v('surface-container')}"><h1 style="margin:0;font-size:18px;font-weight:600">demo-garden changes</h1></header>
<main style="flex:1;min-height:0;overflow:hidden auto;position:relative">${ph2('a', 'Staged', 'ns')}<ul style="list-style:none;margin:0;padding:0">${each('staged', 'f', pfRow('Unstage', 'remove'), 1)}</ul>${ph2('b', 'Not staged', 'nc')}<ul style="list-style:none;margin:0;padding:0">${each('changed', 'f', pfRow('Stage', 'add'), 2)}</ul></main>
<div style="flex:none;padding:12px 16px;border-top:${LINE};background:${v('surface')}">${btn('Commit', { kind: 'filled', big: true, full: true, icon: 'check', on: 'openSheet', offIf: 'none' })}</div>
${iff('sheet', pop('sheet', 'Commit', 'left:0;right:0;bottom:0', `<div style="padding:16px;display:grid;gap:12px"><div style="display:flex;align-items:center"><h2 style="margin:0;flex:1;font-size:18px">Commit {{ ns }} {{ word }}</h2>${iconBtn('close', 'Close the sheet', { size: 48, on: 'shutSheet', is: 22 })}</div>${field('Subject', 'Show a site title when one is set', { big: true })}${field('Details', '', { rows: 2 })}${btn('Write the commit', { big: true, full: true, on: 'commit' })}</div>`, { ms: 300, r: '20px 20px 0 0' }), false)}
${toast}
${timings([['File changes list', '320 ms, Emphasized 0.3, 0, 0.1, 1', 'The row moves under its new heading, above the others.'], ['Others close the gap', '320 ms, Emphasized', 'Rows and headings slide with it.'], ['Sheet opens', '300 ms, Emphasized', 'Grows from the button to the whole width. Words after 180 ms, for 150 ms.'], ['Sheet closes', '180 ms, Emphasized, after 30 ms', 'Words fade in 50 ms, then it goes back into the button.'], ['Files become a commit', '320 ms, Emphasized, 30 ms each', 'They go into the message, which offers Undo.']])}`)}${bar48}`,
  methods: `  replay() { this.reset({ files: ${JSON.stringify(PF.map((f) => [f[0], f[3]]))}, sheet: false, toast: '', times: false }); this.run([[400, 'Stage src/build.rs'], [1000, 'Commit'], [1300, 'Write the commit'], [1500, 'Undo']]); }
`,
  vals: `${TV} ...(() => { const F = ${JSON.stringify(Object.fromEntries(PF.map((f) => [f[0], { id: f[0], path: f[1], n: f[2] }])))}, st = s.files.filter((f) => f[1]), ch = s.files.filter((f) => !f[1]), list = (l) => l.map(([id]) => ({ ...F[id], flip: () => this.move({ files: this.state.files.map(([i, a]) => [i, i === id ? 1 - a : a]), toast: '' }, { flying: ['f-' + id] }) }));
return { staged: list(st), changed: list(ch), ns: st.length, nc: ch.length, none: !st.length, word: st.length === 1 ? 'file' : 'files', sheet: s.sheet, openSheet: (e) => this.show('sheet', e, { sheet: true, toast: '' }), shutSheet: () => this.hide('sheet', { sheet: false }),
commit: () => { const old = this.state.files; this.undoing = () => { const r = this.root.querySelector('[data-toast]').getBoundingClientRect(); this.move({ files: old, toast: '' }, { outof: r }); }; this.hide('sheet', { sheet: false, files: old.filter((f) => !f[1]), toast: 'Committed ' + old.filter((f) => f[1]).length + ' files.' }, { into: '[data-toast]' }); }, replay: () => this.replay() }; })(),`,
});

fieldBase(before);

export default [graph, network, loading, moments, phoneOpen, phoneSheet];
