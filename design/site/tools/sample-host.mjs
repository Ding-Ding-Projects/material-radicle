// Starts the real host server with a throwaway workspace holding one sample Git repository, so
// the Git pages can be captured with real Git output. It has no Radicle node behind it: only
// the Git pages are captured this way. Everything lives in the system temp folder.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sleep } from './browser.mjs';

export async function startSampleHost(root, port = 18467) {
  const home = mkdtempSync(join(tmpdir(), 'mr-sample-'));
  const dir = join(home, 'demo-garden');
  mkdirSync(join(dir, 'src'), { recursive: true });
  let clock = Math.floor(Date.now() / 1000) - 86400 * 6;
  const git = (who, ...args) => execFileSync('git', ['-c', `user.name=demo-${who}`, '-c', `user.email=${who}@example.invalid`, '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd: dir, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: `${clock} +0000`, GIT_COMMITTER_DATE: `${clock} +0000` } });
  const write = (file, text) => writeFileSync(join(dir, file), text);
  const commit = (who, message, file, text) => { clock += 21600 + (message.length * 97); write(file, text); git(who, 'add', '-A'); git(who, 'commit', '-m', message); };
  const merge = (who, branch) => { clock += 9000; git(who, 'merge', '--no-ff', '-m', `Merge ${branch}`, branch); };
  git('chen', 'init', '-b', 'main');
  commit('chen', 'Start the site generator', 'src/main.rs', 'fn main() {}\n');
  commit('chen', 'Read pages from a folder', 'src/site.rs', 'pub fn build() {}\n');
  git('alice', 'switch', '-c', 'seeding-policy');
  commit('alice', 'Load the seeding policy', 'src/policy.rs', 'pub struct Policy;\n');
  commit('alice', 'Add the seeding policy screen', 'src/screen.rs', 'pub fn draw() {}\n');
  git('bo', 'switch', 'main');
  commit('bo', 'Fix the focus ring in the dark theme', 'theme.css', ':focus{outline:2px solid}\n');
  merge('alice', 'seeding-policy');
  git('bo', 'switch', '-c', 'feed');
  commit('bo', 'Write an RSS feed', 'src/feed.rs', 'pub fn feed() {}\n');
  git('alice', 'switch', 'main');
  commit('alice', 'Match the policy names to the CLI', 'src/policy.rs', 'pub enum Policy { Allow, Block }\n');
  write('src/site.rs', 'pub fn build() -> std::io::Result<()> {\n    Ok(())\n}\n');
  write('README.md', '# demo-garden\n');
  git('alice', 'add', 'src/site.rs');
  // The server only checks that this program starts; no Radicle action is used in the captures.
  const child = spawn(process.execPath, [join(root, 'server/src/server.mjs')], { stdio: 'ignore', windowsHide: true, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', WORKSPACE_DIR: home, CHEAP_LFS_STORE: join(home, '.store'), RAD_HOME: home, RAD_BIN: 'git' } });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`${url}/healthz`)).ok) break; } catch { await sleep(150); } }
  return { url, close: async () => { child.kill(); await sleep(300); try { rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp folder */ } } };
}
