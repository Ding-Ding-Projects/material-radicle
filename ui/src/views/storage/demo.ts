// Sample answers while demo data is on. Clearly sample names; nothing is stored or sent.
import { registerDemo } from '../../demo-bridge';

const MB = 1024 * 1024;
const now = () => Date.now();
const disks = () => [
  { name: 'demo-photos', size: 50 * 1024 * MB, used: 1412 * MB, files: 4, letter: 'R:', visibility: 'private', allow: ['did:key:z6MkdemoBoVtJ3H5S2x9a8aMhYQK1n2dE7bE7Q6pGx3Ddemo'], auto: true, readOnly: false,
    idleMinutes: 30, partSize: 480 * MB, created: now() - 9 * 86_400_000, updated: now() - 3_600_000, dirty: false, master: 'rad:z4demoPhotosMasterQ8mLrT1p3PpL9', radicleName: 'encrypted-storage-3fa1c09e', locked: false,
    sync: null, lockAfterSync: false, mounted: false, parts: [{ index: 0, rid: 'rad:z2demoPart1Wq8mLrT1p3PpL9Zr4Lx', size: 480 * MB }, { index: 1, rid: 'rad:z2demoPart2Wq8mLrT1p3PpL9Zr4Lx', size: 480 * MB }, { index: 2, rid: 'rad:z2demoPart3Wq8mLrT1p3PpL9Zr4Lx', size: 452 * MB }],
    paused: null, lastSync: now() - 3_000_000, error: null },
  { name: 'demo-taxes', size: 0, used: 38 * MB, files: 12, letter: '', visibility: 'public', allow: [], auto: false, readOnly: false, idleMinutes: 15, partSize: 480 * MB, created: now() - 40 * 86_400_000, updated: now() - 86_400_000, dirty: true, master: null, radicleName: 'encrypted-storage-77be0c31', locked: true,
    sync: null, lockAfterSync: false, mounted: false, parts: [], paused: null, lastSync: null, error: null },
];
registerDemo('storage-list', () => JSON.stringify(disks()));
registerDemo('storage-files', () => JSON.stringify([
  { path: '2025 holiday/beach.jpg', size: 820 * MB, modified: now() - 86_400_000 },
  { path: 'Wedding/album.zip', size: 410 * MB, modified: now() - 21 * 86_400_000 },
  { path: 'demo-scan.pdf', size: 2 * MB, modified: now() - 200 * 86_400_000 },
  { path: 'family-tree.gif', size: 180 * MB, modified: now() - 300 * 86_400_000 },
]));
registerDemo('storage-sync-status', () => JSON.stringify({ running: null, state: 'done', finished: now() - 3_000_000, error: null, master: 'rad:z4demoPhotosMasterQ8mLrT1p3PpL9', parts: disks()[0].parts, dirty: false }));
registerDemo('upload-limits', () => JSON.stringify({ fetchLimit: 500 * MB, partSize: 480 * MB, maxUpload: 50 * 1024 * MB, maxPiece: 16 * MB, free: 312 * 1024 * MB }));
registerDemo('upload-list', () => JSON.stringify([
  { id: 'demo0000000000000000000a', name: 'demo-launch-video-4k.mp4', size: 2150 * MB, kind: 'split', target: { name: 'demo-garden.big', visibility: 'public' }, state: 'cutting', received: 2150 * MB, progress: { step: 'cut', index: 2, of: 5 }, master: null, parts: [{ index: 0, rid: 'rad:z2demoBig1Wq8mLrT1p3PpL9Zr4Lxx', size: 480 * MB }, { index: 1, rid: 'rad:z2demoBig2Wq8mLrT1p3PpL9Zr4Lxx', size: 480 * MB }], error: null, resumed: 1, created: now() - 900_000, updated: now() - 5_000 },
]));
