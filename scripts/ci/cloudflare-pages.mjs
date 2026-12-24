// Publishes a built site to Cloudflare Pages with wrangler. On an authentication failure wrangler
// prints who the token belongs to, including the account's email address, and this repository's
// logs are public. Everything wrangler says goes through redact() first; errors and their codes
// stay, and a failed deploy still fails the job.
//   node scripts/ci/cloudflare-pages.mjs <folder> <project>
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function redact(text) {
  return String(text)
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split(/\r?\n/)
    // The account table, and the line naming who is signed in.
    .filter((line) => !/^\s*[│┌├└|+]/.test(line) && !/you are logged in|associated with the email/i.test(line))
    .join('\n')
    .replace(/[^\s'"`<>()[\]{},;:]+(?:@|%40)[^\s'"`<>()[\]{},;:]+\.[A-Za-z]{2,}(?:'s Account)?/g, '[email removed]')
    .replace(/\b[0-9a-f]{32}\b/gi, '[id removed]')
    .replace(/\n{3,}/g, '\n\n');
}

/** Runs both wrangler commands and returns the exit code the job should end with. */
export function publish(folder, project, run, log = console.log) {
  const step = (args) => {
    const r = run(args);
    const said = redact(`${r.stdout ?? ''}\n${r.stderr ?? ''}`).trim();
    if (said) log(said);
    if (r.error) log(redact(`wrangler could not be started: ${r.error.message}`));
    return { code: r.status ?? 1, said };
  };
  const made = step(['pages', 'project', 'create', project, '--production-branch=main']);
  if (made.code !== 0) {
    log(/already exists|\b8000002\b/i.test(made.said)
      ? 'The project exists already.'
      : `The project could not be created (exit code ${made.code}); the reason is above. Trying the deploy anyway.`);
  }
  const sent = step(['pages', 'deploy', folder, `--project-name=${project}`, '--branch=main']);
  if (sent.code !== 0) log(`::error::The Cloudflare Pages deploy failed with exit code ${sent.code}.`);
  return sent.code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [folder, project] = process.argv.slice(2);
  if (!folder || !project) throw new Error('Usage: node scripts/ci/cloudflare-pages.mjs <folder> <project>');
  process.exitCode = publish(folder, project, (args) => spawnSync('npx', ['--yes', 'wrangler@3', ...args], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));
}
