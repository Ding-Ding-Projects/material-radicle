import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('./ui', import.meta.url)),
  base: './',
  build: { target: 'chrome130', outDir: fileURLToPath(new URL('./app-ui', import.meta.url)), emptyOutDir: true, chunkSizeWarningLimit: 1500 },
});
