import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// A stand-in for the parts of Electron the sign-in window uses. Like Electron, it refuses a second
// handler for the same channel.
const electron = `
  import { EventEmitter } from 'node:events';
  const handlers = new Map();
  export const windows = [];
  export const ipcMain = Object.assign(new EventEmitter(), {
    handle(name, fn) { if (handlers.has(name)) throw new Error('Attempted to register a second handler for ' + name); handlers.set(name, fn); },
    removeHandler(name) { handlers.delete(name); },
  });
  export class BrowserWindow extends EventEmitter {
    constructor() { super(); this.webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler() {} }); windows.push(this); }
    show() {}
    close() { this.emit('closed'); }
    loadURL() {}
  }
`;
const hooks = `export function resolve(specifier, context, next) {
  return specifier === 'electron' ? { url: ${JSON.stringify(`data:text/javascript,${encodeURIComponent(electron)}`)}, shortCircuit: true } : next(specifier, context);
}`;
register(`data:text/javascript,${encodeURIComponent(hooks)}`);

test('asking for a second sign-in window while one is open makes none', async () => {
  const { windows } = await import('electron');
  const { openSignInWindow } = await import('../src/sign-in-window.mjs');
  const open = () => openSignInWindow(null, 'preload.cjs', {}, async () => ({ ok: true }));
  const first = open();
  assert.equal((await open()).ok, false);
  assert.equal(windows.length, 1);
  windows[0].close();
  await first;
  const again = open();
  assert.equal(windows.length, 2);
  windows[1].close();
  await again;
});
