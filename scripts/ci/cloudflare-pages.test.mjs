import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publish, redact } from './cloudflare-pages.mjs';

// What wrangler 3 prints on a refused token, with made-up account details.
const REFUSED = `\x1b[31m✘ [ERROR] A request to the Cloudflare API (/memberships) failed.\x1b[0m

  Authentication error [code: 10000]

Getting User settings...
👋 You are logged in with an User API Token, associated with the email 'owner@example.com'!
┌──────────────────────────────┬──────────────────────────────────┐
│ Account Name                 │ Account ID                       │
│ owner@example.com's Account  │ 0123456789abcdef0123456789abcdef │
└──────────────────────────────┴──────────────────────────────────┘
`;

test('the account is removed and the failure and its code stay', () => {
  const out = redact(REFUSED);
  assert.doesNotMatch(out, /owner|example\.com|0123456789abcdef|Account Name/);
  assert.match(out, /A request to the Cloudflare API \(\/memberships\) failed/);
  assert.match(out, /Authentication error \[code: 10000\]/);
});

test('an address or account id elsewhere in an error is removed too', () => {
  const out = redact('Error for owner+ci@mail.example.co.uk at /accounts/0123456789abcdef0123456789abcdef/pages [code: 8000007]');
  assert.equal(out, 'Error for [email removed] at /accounts/[id removed]/pages [code: 8000007]');
});

test('a failed deploy fails the job and says so', () => {
  const said = [];
  const code = publish('site', 'demo', () => ({ status: 1, stdout: '', stderr: REFUSED }), (l) => said.push(l));
  assert.equal(code, 1);
  const all = said.join('\n');
  assert.match(all, /could not be created \(exit code 1\)/);
  assert.match(all, /::error::The Cloudflare Pages deploy failed/);
  assert.doesNotMatch(all, /owner@/);
});

test('a project that exists already is not an error', () => {
  const said = [];
  const code = publish('site', 'demo', (args) => (args[1] === 'project'
    ? { status: 1, stderr: 'A project with this name already exists. [code: 8000002]' }
    : { status: 0, stdout: 'Deployment complete!' }), (l) => said.push(l));
  assert.equal(code, 0);
  assert.match(said.join('\n'), /exists already\./);
});
