// This app's own version, read from its package.json. `app.getVersion()` gives the Electron version
// whenever Electron is started on a file instead of the app folder, so it is not used.
import { readFileSync } from 'node:fs';

export const appVersion = () => JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
