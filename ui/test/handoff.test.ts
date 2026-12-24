import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from 'lit';
import { accept, dropInto, pathField, PathFieldOptions } from '../src/pathfield';
import { openInEditor, openExportInEditor, editorSetting, whyNoEditor } from '../src/editor';
import { buildCommands } from '../src/commands';
import { ITEMS } from '../src/views/settings-items';
import { hasKey } from '../src/i18n';

const win = window as unknown as { materialRadicle?: unknown };
afterEach(() => { delete win.materialRadicle; });

const info = (over: object) => ({ exists: true, name: 'a.txt', path: '/w/demo/a.txt', directory: false, workspacePath: 'demo/a.txt', ...over });
let value = '';
const options: PathFieldOptions = { id: 'p', label: 'File', value: '', kind: 'file', within: 'demo', onChange: (v) => { value = v; }, update: () => {} };
const shown = () => { const host = document.createElement('div'); render(pathField(options), host); return host; };
beforeEach(() => { value = 'kept'; });

describe('path boxes with a drop target', () => {
  it('takes the right kind of thing inside the folder and says why otherwise', () => {
    expect(accept(info({}), { kind: 'file', within: 'demo' })).toEqual({ value: 'a.txt' });
    for (const bad of [info({ directory: true }), info({ workspacePath: 'other/a.txt' }), info({ workspacePath: null }), { exists: false }]) {
      expect(accept(bad, { kind: 'file', within: 'demo' })).toHaveProperty('why');
    }
    expect(accept(info({}), { kind: 'folder' })).toHaveProperty('why');
    expect(accept(info({}), { kind: 'file', extensions: ['.json'] })).toHaveProperty('why');
  });
  it('fills the box from a drop in the desktop app and leaves it alone on a wrong one', async () => {
    win.materialRadicle = { paths: { of: () => '/w/demo/a.txt', info: async () => info({}), browse: async () => ({ exists: false }) } };
    await dropInto(options, [{} as File]);
    expect(value).toBe('a.txt');
    value = 'kept';
    await dropInto(options, [{} as File, {} as File]);
    expect(value).toBe('kept');
    expect(shown().textContent).toContain('Drop one');
  });
  it('says in a browser that a path is not known', async () => {
    await dropInto(options, [{} as File]);
    expect(value).toBe('kept');
    expect(shown().textContent).toContain('desktop app');
  });
  it('sits beside every file path box', () => {
    for (const file of ['views/git/files.ts', 'views/git/share.ts']) expect(readFileSync(resolve(__dirname, '../src', file), 'utf8')).toContain('pathField(');
  });
});

describe('opening in a code editor', () => {
  it('asks the desktop app to open folders and exports, and says so in a browser', async () => {
    expect(whyNoEditor()).toContain('desktop app');
    expect(await openExportInEditor('a.md', 'x')).toBe(false);
    const asked: unknown[] = [];
    win.materialRadicle = { editor: { open: async (x: unknown) => { asked.push(x); return { ok: true }; }, openExport: async (x: unknown) => { asked.push(x); return { ok: true }; }, list: async () => ({ editors: [], chosen: '' }) } };
    await openInEditor('demo');
    expect(await openExportInEditor('a.md', 'x')).toBe(true);
    expect(asked).toEqual([{ path: 'demo' }, { name: 'a.md', text: 'x' }]);
  });
  it('has a setting that offers a download when none is found, a command and copy', async () => {
    win.materialRadicle = { editor: { list: async () => ({ editors: [], chosen: '' }) } };
    const host = document.createElement('div');
    const update = () => render(editorSetting(update), host);
    update();
    await new Promise((r) => setTimeout(r, 0));
    expect(host.querySelector('a')?.getAttribute('href')).toContain('code.visualstudio.com');
    expect(ITEMS.map((i) => i.id)).toContain('editor');
    expect(buildCommands().map((c) => c.id)).toContain('action:open-editor');
    for (const key of ['set.editor', 'path.drop.file', 'editor.open']) expect(hasKey(key)).toBe(true);
    expect(readFileSync(resolve(__dirname, '../src/exports.ts'), 'utf8')).toContain('openExportInEditor');
  });
});
