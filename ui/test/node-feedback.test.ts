// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import * as bridge from '../src/bridge';
import { restartPrompt } from '../src/views/node/restart';
import { pushDialog } from '../src/records/push';
import { saveVocabulary, clearVocabulary } from '../src/vocab';
import { say } from '../src/words';
import { t } from '../src/i18n';
import { bi } from '../src/views/github/l';

const click = (text: string) => {
  const button = Array.from(document.querySelectorAll<HTMLElement>('button,md-filled-button,md-text-button')).find(el => el.textContent?.includes(text));
  expect(button).toBeTruthy();
  button!.click();
};
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
});
afterEach(() => {
  document.querySelector('[role=dialog]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearVocabulary();
});
it('lets the user defer a restart and reports the verified result', async () => {
  const run = vi.spyOn(bridge, 'runBridge').mockResolvedValue({ ok: true, output: 'Node restarted.' });
  restartPrompt(true);
  click('Later');
  expect(run).not.toHaveBeenCalled();
  restartPrompt(true);
  click('Restart now');
  expect(document.body.textContent).toContain('Restarting Radicle');
  await vi.waitFor(() => expect(document.body.textContent).toContain('restarted and is running'));
  expect(run).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledWith({ op: 'node-restart' });
});
it('keeps a restart failure visible', async () => {
  vi.spyOn(bridge, 'runBridge').mockResolvedValue({ ok: false, output: '', error: 'Transfer active' });
  restartPrompt();
  click('Restart now');
  await vi.waitFor(() => expect(document.querySelector('[role=alert]')?.textContent).toContain('Transfer active'));
});
it('shows progress before status returns and distinguishes unchanged pushes', async () => {
  const run = vi.spyOn(bridge, 'runBridge').mockResolvedValueOnce({ ok: true, output: '# branch.head main' }).mockResolvedValueOnce({ ok: true, output: '', changed: false });
  pushDialog('sample');
  click('Push');
  expect(document.body.textContent).toContain('Checking the current branch');
  await vi.waitFor(() => expect(document.body.textContent).toContain('Already up to date'));
  expect(run).toHaveBeenCalledTimes(2);
});
it('uses personal terms in buttons and both layouts, leaving inserted names intact', () => {
  saveVocabulary(JSON.stringify({ repository: 'notebook', push: 'send' }));
  expect(say('Repositories')).toBe('Notebooks');
  expect(say('Push to Radicle')).toBe('Send to Radicle');
  expect(say`Push ${'repository'}`).toBe('Send repository');
  expect(bi('Repositories', '')).toBe('Notebooks');
  expect(t('empty.browse')).toBe('Browse notebooks');
  clearVocabulary();
  expect(say('Repositories')).toBe('Repositories');
});
it('replaces setup with the real identifier and retains a seeding warning', async () => {
  const { radicle } = await import('../src/views/git/share');
  const { render } = await import('lit');
  const { setRerender } = await import('../src/load');
  const root = document.createElement('div');
  document.body.append(root);
  const rid = 'rad:z123456789ABCDEFGHJKLMNPQRST';
  vi.spyOn(bridge, 'runBridge').mockImplementation(async op => {
    if (op.op === 'git-workspaces') return { ok: true, output: '[]' };
    if (op.op === 'git-rad-init') return { ok: true, output: 'Repository id: ' + rid + '\n' + JSON.stringify({ rid, made: true, warning: 'Seeding incomplete' }) };
    return { ok: false, output: 'Unavailable' };
  });
  const draw = () => render(radicle('sample', draw), root);
  setRerender(draw);
  try {
    draw();
    await vi.waitFor(() => expect(root.textContent).toContain('Share with rad init'));
    click('Share with rad init');
    await vi.waitFor(() => expect(root.textContent).toContain(rid));
    expect(root.textContent).toContain('Seeding incomplete');
    expect(root.textContent).not.toContain('Share with rad init');
  } finally {
    setRerender(() => {});
    root.remove();
  }
});
it('checks both password fields without submitting a mismatch', async () => {
  const { protectedEndpoint, encryptedCopy } = await import('../src/views/git/encrypted-copy');
  const api = await import('../src/api');
  vi.spyOn(api, 'isDemo').mockReturnValue(false);
  vi.spyOn(api, 'apiBase').mockReturnValue('https://example.invalid');
  const run = vi.spyOn(bridge, 'runBridge');
  expect(protectedEndpoint('http://192.0.2.123/')).toBe(false);
  expect(protectedEndpoint('http://127.0.0.1:8080')).toBe(true);
  encryptedCopy('sample');
  const fields = document.querySelectorAll<HTMLInputElement>('input[type=password]');
  expect(fields.length).toBe(2);
  fields.forEach(field => { field.value = crypto.randomUUID(); field.dispatchEvent(new Event('input')); });
  expect(document.body.textContent).toContain('Passwords do not match');
  expect(run).not.toHaveBeenCalled();
  click('Close');
});
it('restores all sections with one request after verification, with no second click for the same key', async () => {
  const { backupView } = await import('../src/views/backup');
  const { render } = await import('lit');
  vi.spyOn(bridge, 'canAct').mockReturnValue(true);
  vi.spyOn(bridge, 'askBridge').mockResolvedValue({ ok: true, output: '[]' });
  const calls: string[] = [];
  vi.spyOn(bridge, 'runBridge').mockImplementation(async op => {
    calls.push(op.op);
    return { ok: true, output: JSON.stringify(String(op.op) === 'backup-inspect'
      ? { made: new Date().toISOString(), files: 3, bytes: 12, parts: ['identity', 'repositories', 'workingCopies', 'storage', 'signIn'], replacesOtherKey: false }
      : { applied: { kept: 'old' } }) };
  });
  vi.stubGlobal('materialRadicle', { bridge: { run: async () => ({ ok: true, output: '{"received":1}' }) } });
  const root = document.createElement('div');
  document.body.append(root);
  const draw = () => render(backupView(draw), root);
  try {
    draw();
    expect(root.textContent).toContain('At least 12 characters');
    const file = root.querySelector('input[type=file]')!;
    Object.defineProperty(file, 'files', { value: [{ name: 'test.mrbackup', size: 1, slice: () => ({ size: 1, arrayBuffer: async () => new ArrayBuffer(1) }) }] });
    file.dispatchEvent(new Event('change'));
    const password = root.querySelector<HTMLInputElement>('[autocomplete=current-password]')!;
    password.value = crypto.randomUUID();
    password.dispatchEvent(new Event('input'));
    click('Restore all');
    await vi.waitFor(() => expect(root.textContent).toContain('Files restored'));
    expect(calls).toEqual(['backup-upload-finish', 'backup-inspect', 'backup-restore']);
  } finally { root.remove(); }
});
