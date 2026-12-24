// Sample output for the reading actions of the repository pages, shown while demo data is on.
import { registerDemo } from '../../demo-bridge';

const me = 'did:key:z6MkdemoAliceq4mYbZbmK1xWfDVuGTyNYZSgVrWKKcPdYdemo';

registerDemo('self', () => `Alias           demo-alice (sample data)\nDID             ${me}\n`);
registerDemo('sync-status', () => 'Sample data\nNode        Status    Tip      Timestamp\ndemo-alice  synced    d3m0c0f  1 hour ago\ndemo-bo     behind    d3m0c0f  1 day ago\n');
const bo = 'did:key:z6MkdemoBoVtJ3H5S2x9a8aMhYQK1n2dE7bE7Q6pGx3Ddemo';
// The identity document has to be complete, so that it can be read into the settings form.
const doc = JSON.stringify({ payload: { 'xyz.radicle.project': { name: 'demo-garden', description: 'Sample repository: a tiny static site generator used to show the app.', defaultBranch: 'main' } }, delegates: [me, bo], threshold: 1 }, null, 2);
registerDemo('inspect', (op) => (op.what === 'identity' ? doc : `Sample data for rad inspect --${op.what ?? 'payload'}\n${op.what === 'delegates' ? `${me} (demo-alice)` : '{ "name": "demo-garden" }'}\n`));
registerDemo('id-list', () => 'Sample data\nID       Title             Status\nd3m0c0f  Initial revision  accepted\n');
registerDemo('cob-list', (op) => (String(op.type).endsWith('issue') ? 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678\n' : ''));
registerDemo('git-workspaces', () => JSON.stringify([{ name: 'demo-garden', rid: 'rad:z3demoGardenWq8mLrT1p3PpL9Zr4L', branch: 'main' }]));
registerDemo('git-tags', () => 'v0.1.0\x1fd3m0c0ffee00000000000000000000000000bee2\x1fSample release\n');
registerDemo('git-status', () => '# branch.head main\n');
