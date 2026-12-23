// Sample answers for the Git pages while demo data is on. Every name here is made up.
import { registerDemo } from '../../demo-bridge';

const oid = (c: string) => c.repeat(40).slice(0, 40);
const [A, B, C, D, E] = ['a1', 'b2', 'c3', 'd4', 'e5'].map(oid);
const now = () => Math.floor(Date.now() / 1000);
const US = '\x1f';

const log = () => [
  [A, `${B} ${C}`, 'demo-alice', 'alice@example.invalid', now() - 3600, 'HEAD -> main', 'Merge branch demo-feature'],
  [B, D, 'demo-alice', 'alice@example.invalid', now() - 7200, 'rad/main', 'Show the seeding policy'],
  [C, D, 'demo-bo', 'bo@example.invalid', now() - 9000, 'demo-feature', 'Sample feature: side by side revisions'],
  [D, E, 'demo-chen', 'chen@example.invalid', now() - 86400, 'tag: v0.1.0', 'Tidy the sample README'],
  [E, '', 'demo-chen', 'chen@example.invalid', now() - 86400 * 9, '', 'Initial commit'],
].map((r) => r.join(US)).join('\n') + '\n';

const diff = (path: string) => `diff --git a/${path} b/${path}
--- a/${path}
+++ b/${path}
@@ -1,4 +1,5 @@
 # Demo garden
-A tiny sample site.
+A tiny sample site generator.
+This text is demo data.
 
 ## Use
@@ -12,3 +13,3 @@
 Build it:
-    make
+    make site
 Done.
`;

registerDemo('git-workspaces', () => JSON.stringify([{ name: 'demo-garden', rid: 'rad:z3demoGardenWq8mLrT1p3PpL9Zr4L', branch: 'main' }]));
registerDemo('git-status', () => ['# branch.head main', '# branch.upstream rad/main', '# branch.ab +1 -0',
  '1 M. N... 100644 100644 100644 a b src/site.rs', '1 .M N... 100644 100644 100644 a b README.md', '? notes/demo-todo.txt', ''].join('\0'));
registerDemo('git-state', () => JSON.stringify({ operation: null, conflicts: [], detached: false, branch: 'main', lastMessage: 'Merge branch demo-feature', preparedMessage: '' }));
registerDemo('git-diff-file', (op) => (op.area === 'untracked' ? `diff --git a/${op.file} b/${op.file}\nnew file mode 100644\n--- /dev/null\n+++ b/${op.file}\n@@ -0,0 +1,2 @@\n+demo note one\n+demo note two\n` : diff(op.file)));
registerDemo('git-log', (op) => (op.grep ? log().split('\n').filter((l) => l.toLowerCase().includes(String(op.grep).toLowerCase())).join('\n') : log()));
registerDemo('git-show', (op) => [op.oid, D, 'demo-alice', 'alice@example.invalid', now() - 7200, 'demo-alice', now() - 7200, '', 'Sample commit\n\nThis commit is demo data.', `\n${diff('README.md')}`].join('\0'));
registerDemo('git-diff', () => diff('README.md'));
registerDemo('git-branches', () => [['main', A, 'rad/main', '[ahead 1]', '*', 'refs/heads/main', 'Merge branch demo-feature'],
  ['demo-feature', C, '', '', ' ', 'refs/heads/demo-feature', 'Sample feature'], ['rad/main', B, '', '', ' ', 'refs/remotes/rad/main', 'Show the seeding policy']].map((r) => r.join(US)).join('\n'));
registerDemo('git-tags', () => ['v0.1.0', D, 'Tidy the sample README', '', now() - 86400].join(US));
registerDemo('git-remotes', () => 'rad\trad://z3demoGardenWq8mLrT1p3PpL9Zr4L (fetch)\nrad\trad://z3demoGardenWq8mLrT1p3PpL9Zr4L/z6MkdemoAlice (push)\n');
registerDemo('git-stash-list', () => ['stash@{0}', now() - 5000, 'On main: sample half-done idea'].join(US));
registerDemo('git-stash-show', () => diff('README.md'));
registerDemo('git-worktrees', () => `worktree /workspace/demo-garden\nHEAD ${A}\nbranch refs/heads/main\n\nworktree /workspace/demo-garden-docs\nHEAD ${C}\nbranch refs/heads/demo-feature\n`);
registerDemo('git-submodules', () => ` ${E} vendor/demo-theme (v1.0)\n`);
registerDemo('git-blame', () => `${D} 1 1 1\nauthor demo-chen\n\t# Demo garden\n${B} 2 2 1\nauthor demo-alice\n\tA tiny sample site generator.\n`);
registerDemo('git-reflog', () => [[A, 'HEAD@{0}', 'merge demo-feature: sample', now() - 3600], [B, 'HEAD@{1}', 'commit: Show the seeding policy', now() - 7200]].map((r) => r.join(US)).join('\n'));
registerDemo('git-clean-preview', () => 'notes/demo-todo.txt\0build/\0');
registerDemo('git-rad-remote-list', () => 'demo-bo  did:key:z6MkdemoBo  (sample peer)');
registerDemo('lfs-list', () => JSON.stringify([{ file: 'media/demo-video.mp4', state: 'pointer', size: 52428800, sha256: oid('f9') + oid('0').slice(0, 24) }]));
