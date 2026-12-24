// Sample answer while demo data is on. Clearly sample names; nothing is copied anywhere.
import { registerDemo } from '../../demo-bridge';

registerDemo('copies', () => {
  const now = Date.now();
  const node = (name: string, state: string, extra = {}) => ({ nid: `z6Mk${name.replace('-', '')}`, name, state, online: true, lastSeen: now, version: '4c0e1d7', sent: null, confirmedAt: state === 'done' ? now - 60_000 : null, retry: null, ...extra });
  const off = node('demo-bo', 'stalled', { online: false, lastSeen: now - 3_600_000, version: '8f31c2a', retry: { try: 3, at: now + 24_000, stopped: false, running: false } });
  const repo = (rid: string, name: string, nodes: unknown[], extra = {}) => ({ rid, name, known: true, private: false, mine: true, leftOut: false, version: '4c0e1d7', since: now - 41_000, nodes, ...extra });
  return JSON.stringify({
    node: 'running', checkedAt: now, auto: true, jobs: [],
    repos: [
      repo('rad:z3demoGardenWq8mLrT1p3PpL9Zr4L', 'demo-garden', [node('demo-iris', 'done'), node('demo-rosa', 'eating', { version: null, sent: 3_200_000 }), off]),
      repo('rad:z4demoLanternVtJ3H5S2x9a8aMhYQ', 'demo-lantern', [node('demo-iris', 'done'), node('demo-rosa', 'done')]),
    ],
  });
});
