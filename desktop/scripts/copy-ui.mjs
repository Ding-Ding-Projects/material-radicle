// Copies the built web app into the desktop app. Fails if the web app has not been built.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const from = fileURLToPath(new URL('../../ui/dist', import.meta.url));
const to = fileURLToPath(new URL('../app-ui', import.meta.url));
if (!existsSync(`${from}/index.html`)) { console.error('The web app is not built. Run: npm run build -w ui'); process.exit(1); }
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log(`Copied the web app into ${to}`);
