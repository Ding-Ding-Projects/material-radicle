// Sample answer while demo data is on. Clearly sample names; nothing is fetched or sent anywhere.
import { registerDemo } from '../../demo-bridge';

registerDemo('gh-sync-state', () => {
  const now = Date.now();
  const api = 'https://api.github.com';
  const repo = (n: number, owner: string, name: string, description: string, language: string, mb: number, extra = {}) => ({
    id: `${api}#${n}`, account: 'demo-octo', owner, ownerType: owner === 'demo-octo' ? 'user' : 'org', name, fullName: `${owner}/${name}`, description, language,
    bytes: mb * 1024 * 1024, stars: n % 40, private: false, visibility: 'public', fork: false, archived: false, template: false, topics: ['demo'],
    pushedAt: now - n * 86_400_000, defaultBranch: 'main', webUrl: `https://github.com/${owner}/${name}`, ...extra,
  });
  const steps = (done: number, started = -1) => ['fetch', 'init', 'push', 'share'].map((name, i) => ({ name, state: i < done ? 'done' : i === started ? 'started' : 'pending', note: i < done ? 'Done.' : '' }));
  const repos = [
    repo(1, 'demo-octo', 'demo-garden', 'A sample garden planner', 'TypeScript', 38),
    repo(2, 'demo-octo', 'demo-lantern', 'Sample lantern firmware', 'C', 212),
    repo(3, 'demo-crew', 'demo-atlas', 'Sample map tiles, big', 'Python', 1900),
    repo(4, 'demo-crew', 'demo-notes', 'Private sample notes', 'Markdown', 4, { private: true, visibility: 'private' }),
    repo(5, 'demo-octo', 'demo-old-site', 'The sample site from 2019', 'HTML', 11, { archived: true }),
    repo(6, 'demo-octo', 'demo-fork', 'A sample fork', 'Rust', 64, { fork: true }),
  ];
  const item = (r: (typeof repos)[number], state: string, s: unknown[], error = '') => ({ id: r.id, fullName: r.fullName, private: r.private, bytes: r.bytes, state, rid: state === 'done' ? 'rad:z3demoGardenWq8mLrT1p3PpL9Zr4L' : '', error, steps: s });
  return JSON.stringify({
    accounts: [{ login: 'demo-octo', api, addedAt: now - 86_400_000 }],
    settings: { syncPrivate: true, askPrivate: true, allow: [] }, approved: [], synced: { [repos[0].id]: { rid: 'rad:z3demoGardenWq8mLrT1p3PpL9Zr4L', at: now - 600_000, private: false } },
    repos, refreshedAt: now - 120_000, refreshError: '', limit: 500 * 1024 * 1024, running: false,
    queue: {
      paused: true, stopAfter: false, startedAt: now - 300_000, savedAt: now - 20_000,
      notice: { kind: 'resumed', at: now - 60_000, repo: 'demo-octo/demo-lantern', step: 'push', done: 1, total: 4 },
      items: [item(repos[0], 'done', steps(4)), item(repos[1], 'running', steps(2, 2)), item(repos[2], 'needs-split', steps(0), 'Splitting big repositories is not built yet. This one waits until it is.'), item(repos[3], 'needs-approval', steps(0))],
      log: [{ at: now - 280_000, text: 'queue: 4 added' }, { at: now - 200_000, text: 'demo-octo/demo-garden  share  done' }, { at: now - 60_000, text: 'picked up at demo-octo/demo-lantern push' }],
    },
  });
});
