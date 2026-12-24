// Publishes a built site folder to Cloudflare Pages and checks the live address.
//   CLOUDFLARE_API_TOKEN=... node scripts/site/cloudflare.mjs <folder> <project>
// The account is looked up first and handed to Wrangler. Without it Wrangler asks for the list of
// memberships, which a token limited to Pages may not read, and then prints the account's email.
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

const [folder, project] = process.argv.slice(2);
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!folder || !project || !token) throw new Error('Needs a folder, a project name and CLOUDFLARE_API_TOKEN.');

async function api(path, options = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...options, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body, codes: (body.errors ?? []).map((error) => error.code).join(', ') };
}

const accounts = await api('/accounts');
if (accounts.body.result?.length !== 1) throw new Error(`Expected one Cloudflare account, got ${accounts.body.result?.length ?? 0} (HTTP ${accounts.status}, codes: ${accounts.codes || 'none'}).`);
const account = accounts.body.result[0].id;
console.log(`::add-mask::${account}`);

const projects = `/accounts/${account}/pages/projects`;
let found = await api(`${projects}/${project}`);
if (found.status === 404) found = await api(projects, { method: 'POST', body: JSON.stringify({ name: project, production_branch: 'main' }) });
if (!found.body.success) throw new Error(`Cloudflare Pages project ${project} is not available (HTTP ${found.status}, codes: ${found.codes || 'none'}).`);

const deploy = spawnSync('npx', ['--yes', 'wrangler@4.171.0', 'pages', 'deploy', folder, `--project-name=${project}`, '--branch=main'], {
  stdio: 'inherit', env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: account },
});
if (deploy.status !== 0) process.exit(deploy.status ?? 1);

const url = `https://${found.body.result.subdomain}/`;
let live = false;
for (let i = 0; i < 20 && !live; i++) {
  const page = await fetch(url).then((r) => (r.ok ? r.text() : ''), () => '');
  live = page.includes('Material Radicle');
  if (!live) await new Promise((resolve) => setTimeout(resolve, 6000));
}
if (!live) throw new Error(`${url} did not show the site.`);
console.log(`Live at ${url}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Cloudflare Pages: ${url}\n`);
