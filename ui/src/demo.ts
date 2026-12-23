// Sample records for demo mode. They are labelled as demo data wherever they appear.
const now = Math.floor(Date.now() / 1000);
const alice = { id: 'did:key:z6MkdemoAliceq4mYbZbmK1xWfDVuGTyNYZSgVrWKKcPdYdemo', alias: 'demo-alice' };
const bo = { id: 'did:key:z6MkdemoBoVtJ3H5S2x9a8aMhYQK1n2dE7bE7Q6pGx3Ddemo', alias: 'demo-bo' };
const chen = { id: 'did:key:z6MkdemoChenZcVxkWq8mLrT1p3PpL9Zr4Lm7eBqHn5Cdemo', alias: 'demo-chen' };

const head = 'd3m0c0ffee00000000000000000000000000beef';
const commits = [
  { id: head, summary: 'Add seeding policy screen', description: 'Shows the node seeding policy and lets you change it.', parents: ['d3m0c0ffee00000000000000000000000000bee1'], author: { name: 'demo-alice', email: 'alice@example.invalid' }, committer: { name: 'demo-alice', email: 'alice@example.invalid', time: now - 3600 } },
  { id: 'd3m0c0ffee00000000000000000000000000bee1', summary: 'Render patch revisions side by side', description: '', parents: ['d3m0c0ffee00000000000000000000000000bee2'], author: { name: 'demo-bo', email: 'bo@example.invalid' }, committer: { name: 'demo-bo', email: 'bo@example.invalid', time: now - 86400 } },
  { id: 'd3m0c0ffee00000000000000000000000000bee2', summary: 'Initial commit', description: '', parents: [], author: { name: 'demo-chen', email: 'chen@example.invalid' }, committer: { name: 'demo-chen', email: 'chen@example.invalid', time: now - 86400 * 9 } },
];

const repoA = {
  rid: 'rad:z3demoGardenWq8mLrT1p3PpL9Zr4L', delegates: [alice, bo], threshold: 1, visibility: { type: 'public' }, seeding: 42,
  payloads: { 'xyz.radicle.project': { data: { name: 'demo-garden', description: 'Sample repository: a tiny static site generator used to show the app.', defaultBranch: 'main' }, meta: { head, issues: { open: 2, closed: 1 }, patches: { open: 1, draft: 1, archived: 0, merged: 1 } } } },
};
const repoB = {
  rid: 'rad:z4demoLanternVtJ3H5S2x9a8aMhYQ', delegates: [chen], threshold: 1, visibility: { type: 'public' }, seeding: 7,
  payloads: { 'xyz.radicle.project': { data: { name: 'demo-lantern', description: 'Sample repository: a command line timer.', defaultBranch: 'main' }, meta: { head, issues: { open: 0, closed: 0 }, patches: { open: 0, draft: 0, archived: 0, merged: 0 } } } },
};

const issues = [
  { id: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', title: 'Dark theme loses the focus ring on tabs', author: bo, state: { status: 'open' }, labels: ['bug', 'ui'], assignees: [alice], discussion: [
    { id: 'c1', author: bo, body: 'With the dark theme on, keyboard focus on the tab strip is hard to see.\n\nSteps:\n1. Turn on dark theme\n2. Press Tab until the tab strip has focus', timestamp: now - 7200, reactions: [{ emoji: '👍', authors: [alice.id] }], replyTo: null },
    { id: 'c2', author: alice, body: 'Confirmed. The outline uses the surface colour. I will switch it to the primary colour.', timestamp: now - 3600, reactions: [], replyTo: 'c1' },
  ] },
  { id: 'b2c3d4e5f60718293a4b5c6d7e8f901234567890', title: 'Support Gemini-style long README files', author: chen, state: { status: 'open' }, labels: ['enhancement'], assignees: [], discussion: [
    { id: 'c3', author: chen, body: 'Very long README files take a while to render. Could we render them lazily?', timestamp: now - 86400 * 2, reactions: [], replyTo: null },
  ] },
  { id: 'c3d4e5f60718293a4b5c6d7e8f90123456789012', title: 'Clone button copies the wrong id', author: alice, state: { status: 'closed', reason: 'solved' }, labels: ['bug'], assignees: [bo], discussion: [
    { id: 'c4', author: alice, body: 'The clone button copied the node id instead of the repository id.', timestamp: now - 86400 * 5, reactions: [], replyTo: null },
  ] },
];

const patches = [
  { id: 'p1a2b3c4d5e6f70818293a4b5c6d7e8f90123456', title: 'Add the seeding policy screen', author: alice, state: { status: 'open' }, labels: ['feature'], assignees: [bo], merges: [], revisions: [
    { id: 'r1', author: alice, description: 'First pass at the seeding policy screen.', base: 'd3m0c0ffee00000000000000000000000000bee1', oid: head, timestamp: now - 5400, discussions: [
      { id: 'd1', author: bo, body: 'Looks good. Could the policy names match the CLI wording?', timestamp: now - 4000, reactions: [], replyTo: null },
    ], reviews: [{ author: bo, verdict: 'accept', summary: 'Ship it once the wording matches.', timestamp: now - 3900, comments: [] }] },
  ] },
  { id: 'p2b3c4d5e6f70818293a4b5c6d7e8f9012345678', title: 'Experiment: offline search index', author: chen, state: { status: 'draft' }, labels: [], assignees: [], merges: [], revisions: [
    { id: 'r2', author: chen, description: 'Not ready yet.', base: 'd3m0c0ffee00000000000000000000000000bee2', oid: 'd3m0c0ffee00000000000000000000000000bee1', timestamp: now - 86400 * 3, discussions: [], reviews: [] },
  ] },
  { id: 'p3c4d5e6f70818293a4b5c6d7e8f901234567890', title: 'Render patch revisions side by side', author: bo, state: { status: 'merged' }, labels: [], assignees: [], merges: [{ revision: 'r3', commit: 'd3m0c0ffee00000000000000000000000000bee1', timestamp: now - 86400 }], revisions: [
    { id: 'r3', author: bo, description: 'Shows each revision in its own column.', base: 'd3m0c0ffee00000000000000000000000000bee2', oid: 'd3m0c0ffee00000000000000000000000000bee1', timestamp: now - 86400 * 2, discussions: [], reviews: [{ author: alice, verdict: 'accept', summary: 'Nice.', timestamp: now - 86400 * 1.5, comments: [] }] },
  ] },
];

const tree = (path: string) => {
  if (path === '' || path === '/') return { path: '', name: '', lastCommit: commits[0], entries: [
    { name: 'src', path: 'src', oid: 't1', kind: 'tree' }, { name: 'docs', path: 'docs', oid: 't2', kind: 'tree' },
    { name: 'README.md', path: 'README.md', oid: 'b1', kind: 'blob' }, { name: 'LICENSE', path: 'LICENSE', oid: 'b2', kind: 'blob' }, { name: 'Cargo.toml', path: 'Cargo.toml', oid: 'b3', kind: 'blob' },
  ] };
  if (path === 'src') return { path, name: 'src', lastCommit: commits[0], entries: [{ name: 'main.rs', path: 'src/main.rs', oid: 'b4', kind: 'blob' }, { name: 'site.rs', path: 'src/site.rs', oid: 'b5', kind: 'blob' }] };
  if (path === 'docs') return { path, name: 'docs', lastCommit: commits[1], entries: [{ name: 'guide.md', path: 'docs/guide.md', oid: 'b6', kind: 'blob' }] };
  return { path, name: path, entries: [] };
};

const blobs: Record<string, string> = {
  'README.md': '# demo-garden\n\nA tiny static site generator. **This is sample data shipped with Material Radicle.**\n\n## Use\n\n```sh\nrad clone rad:z3demoGardenWq8mLrT1p3PpL9Zr4L\ncargo run -- build\n```\n\n- Fast\n- Small\n- Peer to peer\n',
  'LICENSE': 'MIT License (sample file)\n',
  'Cargo.toml': '[package]\nname = "demo-garden"\nversion = "0.1.0"\nedition = "2021"\n',
  'src/main.rs': 'fn main() {\n    println!("Hello from demo-garden");\n}\n',
  'src/site.rs': 'pub fn build() -> std::io::Result<()> {\n    Ok(())\n}\n',
  'docs/guide.md': '# Guide\n\nRun `cargo run -- build`.\n',
};

const diff = { diff: { files: [{ path: 'src/site.rs', state: 'modified', diff: { type: 'plain', hunks: [{ header: '@@ -1,3 +1,5 @@', lines: [
  { type: 'context', line: 'pub fn build() -> std::io::Result<()> {', lineNoOld: 1, lineNoNew: 1 },
  { type: 'deletion', line: '    Ok(())', lineNoOld: 2 },
  { type: 'addition', line: '    let policy = load_policy()?;', lineNoNew: 2 },
  { type: 'addition', line: '    render(&policy)?;', lineNoNew: 3 },
  { type: 'addition', line: '    Ok(())', lineNoNew: 4 },
  { type: 'context', line: '}', lineNoOld: 3, lineNoNew: 5 },
] }] } }], stats: { insertions: 3, deletions: 1, filesChanged: 1 } } };

const node = { id: 'z6MkdemoNodeq4mYbZbmK1xWfDVuGTyNYZSgVrWKKcPdemo', alias: 'demo-seed', state: 'running', config: { alias: 'demo-seed', externalAddresses: ['demo-seed.example.invalid:8776'], seedingPolicy: { default: 'block' } } };

function answer(path: string): unknown {
  const [p, q = ''] = path.split('?');
  const params = new URLSearchParams(q);
  const parts = p.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts.length === 0) return { message: 'Demo node', service: 'radicle-httpd', version: 'demo', apiVersion: 'demo', nid: node.id, path: '/api/v1' };
  if (parts[0] === 'node') return node;
  if (parts[0] === 'stats') return { repos: { total: 2 } };
  if (parts[0] === 'delegates') return [repoA];
  if (parts[0] === 'nodes') return parts[2] === 'inventory' ? [repoA.rid, repoB.rid] : node;
  if (parts[0] !== 'repos') throw new Error('Not in demo data');
  if (parts.length === 1) return [repoA, repoB];
  const repo = parts[1] === repoB.rid ? repoB : repoA;
  const sub = parts[2];
  const empty = repo === repoB;
  if (!sub) return repo;
  if (sub === 'commits') return parts[3] ? { commit: commits.find((c) => c.id === parts[3]) ?? commits[0], ...diff, branches: ['main'] } : commits;
  if (sub === 'tree') return tree(parts.slice(4).join('/'));
  if (sub === 'blob' || sub === 'readme') {
    const path = sub === 'readme' ? 'README.md' : parts.slice(4).join('/');
    return { path, name: path.split('/').pop(), binary: false, content: blobs[path] ?? '', lastCommit: commits[0] };
  }
  if (sub === 'remotes') return [{ id: alice.id.replace('did:key:', ''), alias: alice.alias, heads: { main: head }, delegate: true }, { id: bo.id.replace('did:key:', ''), alias: bo.alias, heads: { main: head, 'patch-ui': commits[1].id }, delegate: true }];
  if (sub === 'issues') {
    if (parts[3]) return issues.find((i) => i.id === parts[3]) ?? issues[0];
    const state = params.get('state') ?? 'open';
    return empty ? [] : issues.filter((i) => i.state.status === state);
  }
  if (sub === 'patches') {
    if (parts[3]) return patches.find((i) => i.id === parts[3]) ?? patches[0];
    const state = params.get('state') ?? 'open';
    return empty ? [] : patches.filter((i) => i.state.status === state);
  }
  if (sub === 'diff') return diff;
  throw new Error('Not in demo data');
}

export const demo = { answer, people: [alice, bo, chen] };
