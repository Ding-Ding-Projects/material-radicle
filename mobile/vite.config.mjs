// Builds the page of the phone apps into www/. The app itself is ui/src; this adds the phone's part.
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const node = { 'node:os': './src/shims/os.ts', 'node:crypto': './src/shims/crypto.ts', 'node:fs/promises': './src/shims/fs.ts', 'node:path': './src/shims/path.ts' };

export default ({ mode }) => ({
  root: at('.'),
  base: './',
  publicDir: at('../ui/public'),
  define: { __CHECK__: JSON.stringify(mode === 'check') },
  resolve: { alias: Object.entries(node).map(([find, to]) => ({ find, replacement: at(to) })), dedupe: ['lit'] },
  server: { fs: { allow: [at('..')] } },
  worker: { format: 'es' },
  build: { outDir: at('./www'), emptyOutDir: true, target: ['chrome107', 'safari16'], sourcemap: false, chunkSizeWarningLimit: 4000 },
});
