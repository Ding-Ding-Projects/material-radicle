// Copies the built web app into the desktop app. Fails if the web app has not been built.
import { cpSync, existsSync, rmSync } from 'node:fs';
const from = new URL('../../ui/dist', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const to = new URL('../app-ui', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
if (!existsSync(`${from}/index.html`)) { console.error('The web app is not built. Run: npm run build -w ui'); process.exit(1); }
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log(`Copied the web app into ${to}`);
