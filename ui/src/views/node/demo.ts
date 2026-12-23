// Sample output for the reading actions on these pages, used only while demo data is on. The shapes
// follow what rad prints.
import { registerDemo } from '../../demo-bridge';

const ME = 'z6MkSampAcceptDemoUser1111111111111111111111111';
const PEER = 'z6MkSampAcceptDemoPeer2222222222222222222222222';
const BAD = 'z6MkSampAcceptDemoSpam3333333333333333333333333';
const GARDEN = 'rad:z3demoGardenWq8mLrT1p3PpL9Zr4';
const LANTERN = 'rad:z4demoLanternVtJ3H5S2x9a8aMhYQ';
const box = (title: string, rows: string[]) => ['╭──────────╮', `│ ${title} │`, '├──────────┤', ...rows.map((r) => `│ ${r} │`), '╰──────────╯'].join('\n');
const doc = JSON.stringify({ payload: { 'xyz.radicle.project': { defaultBranch: 'main', description: 'Sample repository', name: 'demo-garden' } }, delegates: [`did:key:${ME}`, `did:key:${PEER}`], threshold: 1 }, null, 2);

registerDemo('self', () => [
  'Alias        demo-you', `DID          did:key:${ME}`, 'Node         running (/home/demo/.radicle/node/control.sock)', 'SSH          not running',
  '├╴Key (hash) SHA256:SampleFingerprintOnly000000000000000000000', '└╴Key (full) ssh-ed25519 AAAASampleKeyForTheDemoOnly',
  'Home         /home/demo/.radicle', '├╴Config     /home/demo/.radicle/config.json', '├╴Storage    /home/demo/.radicle/storage', '├╴Keys       /home/demo/.radicle/keys', '└╴Node       /home/demo/.radicle/node',
].join('\n'));
registerDemo('status', () => `✓ Node is running with Node ID ${ME} and listening for inbound connections on 0.0.0.0:8776.`);
registerDemo('inbox', () => [
  box('demo-garden', ['001   ●   issue  Dark theme loses the focus ring  open   demo-bo     2 hours ago', '002       patch  Add the seeding policy screen     open   demo-alice  1 day ago']),
  box('demo-lantern', ['003   ●   branch main updated                            demo-chen   3 days ago']),
].join('\n'));
registerDemo('inbox-show', (op) => `Sample notification ${op.id}.\ndemo-bo wrote: keyboard focus is hard to see in the dark theme.`);
registerDemo('node-sessions', () => box('Node ID   Address   ?   ⤭   Since', [`${PEER}   peer.demo.invalid:8776   ✓   ↗   4 minute(s)`, `${BAD}   198.51.100.7:8776   !   ↘   12 second(s)`]));
registerDemo('node-routing', () => box('RID   NID', [`${GARDEN}   ${ME}`, `${GARDEN}   ${PEER}`, `${LANTERN}   ${PEER}`]));
registerDemo('node-inventory', () => `${GARDEN}\n${LANTERN}`);
registerDemo('ls', () => box('Name   RID   Visibility', [`demo-garden   ${GARDEN}   public`, `demo-lantern   ${LANTERN}   public`]));
registerDemo('path', () => '/home/demo/.radicle');
registerDemo('follow-list', () => box('DID   Alias   Policy', [`did:key:${PEER}   demo-bo   allow`, `did:key:${BAD}   demo-spam   block`]));
registerDemo('seed-list', () => box('Repository   Name   Policy   Scope', [`${GARDEN}   demo-garden   allow   all`, `${LANTERN}   demo-lantern   allow   followed`]));
registerDemo('node-events', () => [
  JSON.stringify({ type: 'peerConnected', nid: PEER }),
  JSON.stringify({ type: 'refsAnnounced', nid: PEER, rid: GARDEN }),
].join('\n'));
registerDemo('node-logs', () => [
  '2026-01-05T10:00:00.000Z INFO  node     Sample log: starting node..', '2026-01-05T10:00:01.200Z INFO  service  Listening on 0.0.0.0:8776',
  `2026-01-05T10:00:04.000Z WARN  wire     Connection to ${BAD.slice(0, 12)} timed out`, '2026-01-05T10:00:09.500Z ERROR service  Sample error: fetch failed, no candidate seeds',
  '2026-01-05T10:00:12.000Z DEBUG service  Received command Seeds',
].join('\n'));
const config = JSON.stringify({ publicExplorer: 'https://radicle.network/nodes/$host/$rid$path', preferredSeeds: [], cli: { hints: true }, node: { alias: 'demo-you', listen: [], log: 'INFO', limits: { routingMaxSize: 1000, fetchConcurrency: 1 } } }, null, 2);
registerDemo('config', () => config);
registerDemo('node-config', () => JSON.stringify(JSON.parse(config).node, null, 2));
registerDemo('inspect', (op) => op.what === 'history'
  ? `commit d3m0c0ffee00000000000000000000000000beef\nblob d3m0\ndate Mon, 05 Jan 2026 10:00:00 +0000\n\n    Initialize identity\n\n${doc}`
  : op.what === 'identity' ? doc : `Sample ${op.what ?? 'repository'} information for the demo.`);
registerDemo('id-list', () => box('●   ID   Title   Author   Status   Created   Parent', [
  '●   d3b07c1   Add demo-bo as a delegate   demo-you (you)   active   2 hours ago   d02fb9a',
  '●   d02fb9a   Initial revision   demo-you (you)   accepted   3 days ago   none',
]));
registerDemo('id-show', (op) => `Sample revision ${op.rev}: adds demo-bo as a delegate.`);
