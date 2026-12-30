import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { duration, statusOf, badgeOf, routeStates, submitted, filterInstances, stepName } from '../ui/format.mjs';
import { STRINGS } from '../ui/strings.mjs';
import { defaultPreview } from '../src/core/preview.mjs';
import { appVersion } from '../src/core/version.mjs';
import { createHandlers } from '../src/ipc.mjs';
import { createEngine } from '../src/core/engine.mjs';
import { createRegistry } from '../src/core/registry.mjs';
import { createSettings } from '../src/core/settings.mjs';
import * as dockerLocal from '../src/targets/docker-local/index.mjs';
import { fakeDocker } from './fakes.mjs';

test('times and states are worded from real data', () => {
  assert.equal(duration(58_000), '58 s');
  assert.equal(duration(125_000, 'zh-HK'), '2 分 5 秒');
  assert.equal(statusOf({ status: 'ready' }), 'checking');
  assert.equal(statusOf({ status: 'ready' }, { ok: true }), 'answering');
  assert.equal(statusOf({ status: 'incomplete' }, { ok: false }), 'notFinished');
  assert.equal(statusOf({ status: 'ready' }, { ok: false, state: 'stopped' }), 'stopped');
  assert.equal(badgeOf({ id: 'docker-ssh', available: true })[0], 'needsAddress');
  assert.equal(badgeOf({ id: 'vmware', available: false })[0], 'notReady');
});

test('the route only shows done what was done', () => {
  const stops = [{ step: 'image' }, { step: 'create' }];
  const job = { steps: new Map([['image', { state: 'done' }], ['create', { state: 'failed' }]]) };
  assert.deepEqual(routeStates(stops, job, 'failure').map((s) => s.state), ['done', 'fail']);
  assert.deepEqual(routeStates(stops, undefined, null).map((s) => s.state), ['todo', 'todo']);
});

test('suggested values that were not touched are left for the plan to choose', () => {
  const fields = [{ name: 'name', type: 'text' }, { name: 'webPort', type: 'port' }];
  const got = submitted(fields, { name: '', webPort: '9000' }, new Set(['webPort']), { name: 'material-radicle', webPort: 8080 }, () => true);
  assert.deepEqual(got, { name: '', webPort: '9000' });
});

test('search takes plain text or a regular expression, and says why a pattern is broken', () => {
  const items = [{ n: 'demo.a' }, { n: 'demoXa' }];
  const of = (i) => [i.n];
  assert.equal(filterInstances(items, 'demo.', false, of).list.length, 1);
  assert.equal(filterInstances(items, 'demo.', true, of).list.length, 2);
  const bad = filterInstances(items, '(', true, of);
  assert.ok(bad.error);
  assert.equal(bad.list.length, 2);
});

test('every word the page asks for exists in English and Hong Kong Chinese', () => {
  for (const [key, words] of Object.entries(STRINGS)) assert.ok(words.length === 2 && words[0] && words[1], key);
  const files = ['app.mjs', 'common.mjs', 'form.mjs', 'views/target.mjs', 'views/wizard.mjs', 'views/instances.mjs', 'views/pages.mjs'];
  for (const file of files) {
    const text = readFileSync(new URL(`../ui/${file}`, import.meta.url), 'utf8');
    for (const [, key] of text.matchAll(/\btr\('([A-Za-z0-9_]+)'/g)) assert.ok(STRINGS[key], `${file}: ${key}`);
  }
});

const engineWith = (dir) => {
  const docker = fakeDocker();
  const base = {
    dataDir: dir, registry: createRegistry(join(dir, 'i.json')), settings: createSettings(join(dir, 's.json'), { downloads: dir }),
    run: (tool, args, opts) => docker.run(tool, args, opts), probe: async () => true, lan: () => [{ address: '192.168.1.20' }],
    source: { info: () => ({ commit: 'a'.repeat(40) }) },
  };
  return { base, engine: createEngine({ targets: [dockerLocal], base }) };
};

test('the preview names what will be made and suggests free values', async () => {
  const { engine } = engineWith(mkdtempSync(join(tmpdir(), 'mrd-ui-')));
  const preview = await engine.preview('docker-local', {});
  assert.deepEqual(preview.suggested, { name: 'material-radicle', webPort: 8080, peerPort: 8776 });
  assert.equal(preview.stops.at(-1).value, 'http://192.168.1.20:8080');
  const local = await engine.preview('docker-local', { reach: 'local' });
  assert.equal(local.stops.at(-1).value, 'http://127.0.0.1:8080');
  const none = await defaultPreview({ registry: { list: () => [] }, lan: () => [] }, { title: 'X' }, [], {});
  assert.equal(none.stops.at(-1).pending, true);
});

test('the plan carries the commands and they hold no password', async () => {
  const { engine } = engineWith(mkdtempSync(join(tmpdir(), 'mrd-ui-')));
  const answer = await engine.plan('docker-local', { premakeAccount: true, accountName: 'owner', accountPassword: 'correct-horse-battery', accountPasswordAgain: 'correct-horse-battery' });
  assert.equal(answer.ok, true);
  const commands = answer.plan.steps.flatMap((s) => s.commands ?? []);
  assert.ok(commands.some((c) => c.startsWith('docker run -d --name material-radicle')));
  assert.ok(!JSON.stringify(answer.plan).includes('correct-horse'));
});

test('deleting data needs the instance name, checked by the main process', () => {
  const calls = [];
  const engine = { instances: () => [{ id: 'abc', name: 'demo' }], action: (...args) => { calls.push(args); return { jobId: 'j' }; } };
  const handlers = createHandlers({ engine, settings: {}, source: {}, info: {}, shell: {} });
  assert.throws(() => handlers.action('abc', 'remove', { deleteData: true }));
  assert.throws(() => handlers.action('abc', 'remove', { deleteData: true, confirmName: 'dem' }));
  handlers.action('abc', 'remove', { deleteData: true, confirmName: 'demo' });
  handlers.action('abc', 'remove', { deleteData: false });
  assert.equal(calls.length, 2);
  assert.throws(() => handlers.chrome({ color: 'red', symbolColor: '#000000' }));
});

test('a dropped path is only looked at: there or not, folder or file, and never a relative one', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mrd-drop-'));
  writeFileSync(join(dir, 'key'), 'x');
  const { pathInfo } = createHandlers({ engine: {}, settings: {}, source: {}, info: {}, shell: {} });
  assert.deepEqual(await pathInfo(join(dir, 'key')), { exists: true, directory: false, name: 'key' });
  assert.equal((await pathInfo(dir)).directory, true);
  assert.deepEqual(await pathInfo(join(dir, 'gone')), { exists: false });
  assert.deepEqual(await pathInfo('key'), { exists: false });
  await assert.rejects(pathInfo(7));
});

test('the version shown is this app, not Electron', () => {
  assert.equal(appVersion(), JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
});

test('a choice that is not built says so, with nothing to check again', () => {
  const found = { available: false, unbuilt: true, badge: { text: { en: 'Not built yet', 'zh-HK': '仲未做好' }, icon: 'construction' } };
  assert.equal(badgeOf({ id: 'later', ...found })[0].en, 'Not built yet');
});

test('a step is named by its title before its own words or its id', () => {
  assert.equal(stepName('image', { title: 'Download the image', detail: 'x' }), 'Download the image');
  assert.equal(stepName('image', { detail: 'ghcr image' }), 'ghcr image');
  assert.equal(stepName('image', {}), 'image');
});

test('the page of what is going on is named by its emoji alone', () => {
  const page = readFileSync(new URL('../ui/app.mjs', import.meta.url), 'utf8');
  assert.match(page, /p === 'confusion' \? html`<span aria-hidden="true" class="emoji">🐤<\/span>` : html`/);
  assert.match(readFileSync(new URL('../ui/views/pages.mjs', import.meta.url), 'utf8'), /top: head\('🐤', /);
});

test('settings kept by this app and the shared ones say the same thing', async () => {
  const { toShared, toOwn } = await import('../ui/shared-map.mjs');
  const own = { language: 'zh-HK', theme: 'dark', look: 'plain', motion: 'reduced', sound: false, displayName: '' };
  const shared = toShared(own, 'Deploy');
  assert.deepEqual(shared, { language: 'yue', theme: 'dark', look: 'plain', reducedMotion: 'on', sounds: false, displayName: 'Deploy' });
  assert.deepEqual(toOwn(shared, own, 'Deploy'), {}, 'nothing changed, so nothing is written');
  assert.deepEqual(toOwn({ ...shared, language: 'both', reducedMotion: 'off', displayName: 'Mine' }, own, 'Deploy'), { language: 'both', motion: 'full', displayName: 'Mine' });
});

test('every control that is off says why', () => {
  for (const file of ['aws-account.mjs', 'targets/usb.mjs', 'views/instances.mjs', 'views/pages.mjs', 'views/wizard.mjs']) {
    const text = readFileSync(new URL(`../ui/${file}`, import.meta.url), 'utf8');
    for (const [, reason] of text.matchAll(/\boff: ([^\n]*?), (?:on|pick|icon):/g)) assert.match(reason, /\['/, `${file}: ${reason.slice(0, 60)}`);
    assert.doesNotMatch(text.replace(/data-why=[^@]*/g, 'WHY'), /<button[^>]*\?disabled=/, `${file} has a button that cannot be reached when it is off`);
  }
});
