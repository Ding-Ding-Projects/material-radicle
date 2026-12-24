// Keeps the history in a local Git repository inside the profile folder. Only the history is ever
// added, and nothing is pushed anywhere.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function createHistoryGit({ dir, run }) {
  let chain = Promise.resolve();
  const git = (...args) => run('git', ['-C', dir, ...args]);
  async function save(entries) {
    if (!Array.isArray(entries) || entries.length > 5000) return { ok: false, error: 'Not a history.' };
    await mkdir(join(dir, 'history'), { recursive: true });
    await writeFile(join(dir, 'history', 'history.json'), `${JSON.stringify(entries, null, 2)}\n`);
    if (!existsSync(join(dir, '.git'))) {
      const init = await git('init');
      if (!init.ok) return init;
      await writeFile(join(dir, '.gitignore'), '*\n!.gitignore\n!history/\n!history/**\n');
    }
    await git('add', '--', '.gitignore', 'history');
    return git('-c', 'user.name=Material Radicle', '-c', 'user.email=history@localhost', '-c', 'commit.gpgsign=false', 'commit', '-m', `History: ${entries.length} lines`);
  }
  // One commit at a time; a failure here never reaches the action that was recorded.
  return (entries) => (chain = chain.then(() => save(entries)).catch((e) => ({ ok: false, error: e.message })));
}
