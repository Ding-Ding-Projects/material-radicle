// The page sees exactly these calls, and nothing else of Electron or Node.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const CALLS = ['info', 'targets', 'fields', 'preview', 'call', 'plan', 'deploy', 'cancel', 'answer', 'instances', 'health', 'removal', 'action', 'settingsGet', 'settingsSet', 'pick', 'pathInfo', 'open', 'copy', 'verifySource', 'chrome'];
const api = Object.fromEntries(CALLS.map((name) => [name, (...args) => ipcRenderer.invoke(`deployer:${name}`, ...args)]));
// Where a file that was dropped on the page is. Only a real drop has one.
api.pathOf = (file) => { try { return webUtils.getPathForFile(file); } catch { return ''; } };
api.onEvent = (handler) => {
  const listener = (_event, payload) => handler(payload);
  ipcRenderer.on('deployer:event', listener);
  return () => ipcRenderer.removeListener('deployer:event', listener);
};

contextBridge.exposeInMainWorld('deployer', Object.freeze(api));
