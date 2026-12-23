import { defineConfig } from 'vite';

// The API base can be pointed at a running radicle-httpd while developing:
//   RADICLE_API=http://127.0.0.1:8080 npm run dev -w ui
const target = process.env.RADICLE_API ?? 'http://127.0.0.1:8080';

export default defineConfig({
  base: './',
  server: {
    // Sign-in and actions keep the page's Host header, which the host compares with the Origin.
    proxy: { '/api': { target, changeOrigin: true }, '/auth': { target }, '/bridge': { target } },
  },
  build: { outDir: 'dist', sourcemap: true, chunkSizeWarningLimit: 1500 },
  test: { environment: 'jsdom', setupFiles: ['./test/setup.ts'] },
} as any);
