// Packs the source of the commit being built into resources/ with its SHA-256.
// The archive keeps LF line endings, because it is built into a Linux image.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function makeSource(root, out, exec = execFileSync) {
  mkdirSync(out, { recursive: true });
  const archive = join(out, 'source.tar.gz');
  rmSync(archive, { force: true });
  let commit = 'unknown';
  let modified = false;
  let committed = null;
  try {
    const git = (...args) => String(exec('git', ['-C', root, ...args], { stdio: ['ignore', 'pipe', 'ignore'] })).trim();
    commit = git('rev-parse', 'HEAD');
    modified = git('status', '--porcelain', '--untracked-files=no') !== '';
    committed = git('log', '-1', '--format=%cI', 'HEAD');
    exec('git', ['-C', root, '-c', 'core.autocrlf=false', '-c', 'core.eol=lf', 'archive', '--format=tar.gz', '-o', archive, 'HEAD']);
  } catch (error) {
    if (commit !== 'unknown') throw error;
    // No Git, or not a checkout: pack only what the image build needs, and say the commit is unknown.
    exec('tar', ['-czf', archive, '-C', root, '--exclude=node_modules', '--exclude=dist', '--exclude=release', '--exclude=app-ui', '--exclude=resources',
      'package.json', 'package-lock.json', 'ui', 'server', 'docker', 'desktop/package.json', 'deployer/package.json', 'LICENSE']);
  }
  const bytes = readFileSync(archive);
  const meta = { commit, committed, modified, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length };
  writeFileSync(join(out, 'source.json'), `${JSON.stringify(meta, null, 2)}\n`);
  return meta;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const here = fileURLToPath(new URL('.', import.meta.url));
  const meta = makeSource(join(here, '..', '..'), join(here, '..', 'resources'));
  console.log(`Packed source ${meta.commit}${meta.modified ? ' (the working tree has uncommitted changes that are not included)' : ''}, ${meta.bytes} bytes, sha256 ${meta.sha256}`);
}
