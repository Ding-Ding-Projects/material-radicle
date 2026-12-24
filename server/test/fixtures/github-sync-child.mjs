// Runs a GitHub sync with the fakes until the parent test kills this process.
//   node github-sync-child.mjs <data dir> <world file> <ids as JSON>
import { createGithubSync } from '../../src/github-sync.mjs';
import { fakeExec, fakeGithub, githubRepos } from './github-sync-fakes.mjs';

const [dir, world, ids] = process.argv.slice(2);
const sync = createGithubSync({ dir, exec: fakeExec(world), fetch: fakeGithub(githubRepos()) });
await sync.start();
const r = await sync.handle({ op: 'gh-sync-start', ids: JSON.parse(ids) });
if (!r.ok) { console.error(r.error); process.exit(2); }
await sync.idle();
process.exit(0);
