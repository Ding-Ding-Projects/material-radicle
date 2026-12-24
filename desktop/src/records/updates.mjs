// Updates for the installed app. Only published releases of this project are taken. A download is
// checked against the release's SHA256SUMS.txt and only staged; it is installed when the person
// chooses Restart to install.
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const REPO = 'Ding-Ding-Projects/material-radicle';
export const TAG = /^desktop-v\d+\.\d+\.\d+-\d+-[0-9a-f]+$/;
const DOWNLOADS = `https://github.com/${REPO}/releases/download/`;

export function parseSums(text) {
  return new Map(text.split(/\r?\n/).map((l) => /^([0-9a-f]{64})\s+\*?(.+?)\s*$/i.exec(l)).filter(Boolean).map((m) => [basename(m[2].replace(/\\/g, '/')), m[1].toLowerCase()]));
}

/** The RELEASES lines for full packages: "SHA1 name size". */
export function parseReleases(text) {
  return text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => /^([0-9A-F]{40}) ([A-Za-z0-9._-]+-full\.nupkg) (\d+)$/i.exec(l.trim())).filter(Boolean).map((m) => ({ sha1: m[1].toLowerCase(), name: m[2], size: Number(m[3]), line: m[0] }));
}

const hashFile = async (file, kind) => createHash(kind).update(await readFile(file)).digest('hex');

export function createUpdater({ version, execPath, stagingDir, fetchFn = fetch, spawnFn, quit }) {
  const updateExe = join(dirname(execPath), '..', 'Update.exe');
  let controller = null, ready = null;

  const installed = () => process.platform === 'win32' && existsSync(updateExe);

  async function get(url) {
    const r = await fetchFn(url, { headers: { 'user-agent': 'material-radicle-updater' }, signal: controller.signal });
    if (!r.ok) throw new Error(`Download failed (${r.status}).`);
    return r;
  }

  return {
    status: () => ({ version, canInstall: installed(), why: installed() ? undefined : 'This copy was not installed with Setup, so it cannot replace itself.' }),
    async download(tag) {
      if (!installed()) return { ok: false, error: 'This copy cannot replace itself.' };
      if (typeof tag !== 'string' || !TAG.test(tag)) return { ok: false, error: 'Unknown release.' };
      if (controller) return { ok: false, error: 'A download is already running.' };
      controller = new AbortController();
      ready = null;
      const dir = join(stagingDir, tag);
      try {
        const release = await (await get(`https://api.github.com/repos/${REPO}/releases/tags/${tag}`)).json();
        if (release.draft || release.prerelease) throw new Error('That release is not published.');
        const next = /^desktop-v(\d+\.\d+\.\d+)-/.exec(tag)[1];
        if (next.localeCompare(version, undefined, { numeric: true }) <= 0) throw new Error('That release is not newer than this one.');
        const asset = (name) => {
          const a = release.assets.find((x) => x.name === name);
          if (!a || !a.browser_download_url.startsWith(DOWNLOADS)) throw new Error(`The release has no ${name}.`);
          return a.browser_download_url;
        };
        const sums = parseSums(await (await get(asset('SHA256SUMS.txt'))).text());
        const releases = await (await get(asset('RELEASES'))).text();
        const pkg = parseReleases(releases).at(-1);
        if (!pkg) throw new Error('RELEASES names no full package.');
        await rm(dir, { recursive: true, force: true });
        await mkdir(dir, { recursive: true });
        const file = join(dir, pkg.name);
        await pipeline(Readable.fromWeb((await get(asset(pkg.name))).body), createWriteStream(file), { signal: controller.signal });
        const want = sums.get(pkg.name);
        if (!want || (await hashFile(file, 'sha256')) !== want) throw new Error('The download does not match the published SHA-256.');
        if ((await hashFile(file, 'sha1')) !== pkg.sha1) throw new Error('The download does not match RELEASES.');
        await writeFile(join(dir, 'RELEASES'), `${pkg.line}\n`);
        ready = dir;
        return { ok: true };
      } catch (e) {
        await rm(dir, { recursive: true, force: true }).catch(() => {});
        return { ok: false, error: controller.signal.aborted ? 'The download was cancelled.' : e.message };
      } finally {
        controller = null;
      }
    },
    cancel: () => controller?.abort(),
    /** Installs the staged update and starts the new version. The running version stays if it fails. */
    async restart() {
      if (!ready) return { ok: false, error: 'No update is ready.' };
      const code = await new Promise((resolve) => {
        const child = spawnFn(updateExe, ['--update', ready], { windowsHide: true });
        child.on('error', () => resolve(-1));
        child.on('close', resolve);
      });
      if (code !== 0) return { ok: false, error: `The installer stopped with code ${code}. This version is unchanged.` };
      spawnFn(updateExe, ['--processStartAndWait', basename(execPath)], { detached: true, stdio: 'ignore' }).unref();
      quit();
      return { ok: true };
    },
  };
}
