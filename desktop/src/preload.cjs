const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('materialRadicle', {
  window: {
    minimize: () => ipcRenderer.send('window', 'minimize'),
    maximize: () => ipcRenderer.send('window', 'maximize'),
    close: () => ipcRenderer.send('window', 'close'),
  },
  bridge: {
    capabilities: invoke('bridge:capabilities'),
    run: invoke('bridge:run'),
  },
  // Saved hosts. Passwords and sessions stay in the main process.
  hosts: {
    list: invoke('hosts:list'),
    add: invoke('hosts:add'),
    remove: invoke('hosts:remove'),
    select: invoke('hosts:select'),
    test: invoke('hosts:test'),
    signIn: invoke('hosts:sign-in'),
    signOut: invoke('hosts:sign-out'),
    changePassword: invoke('hosts:change-password'),
    setRequireSignIn: invoke('hosts:set-require-sign-in'),
    copySignIn: invoke('hosts:copy-sign-in'),
    api: invoke('hosts:api'),
  },
  // Code editors and dropped paths on this computer.
  editor: {
    list: invoke('editor:list'),
    choose: invoke('editor:choose'),
    add: invoke('editor:add'),
    open: invoke('editor:open'),
    openExport: invoke('editor:export'),
  },
  paths: {
    of: (file) => webUtils.getPathForFile(file),
    info: invoke('paths:info'),
    browse: invoke('paths:browse'),
  },
  // Lock and one-time code secrets, encrypted by the operating system.
  vault: {
    available: invoke('vault:available'),
    put: invoke('vault:put'),
    get: invoke('vault:get'),
    remove: invoke('vault:remove'),
  },
  dataFolder: {
    path: invoke('data:folder'),
    open: invoke('data:open'),
  },
  schedule: { fetch: invoke('schedule:fetch') },
  accessibility: { screenReader: invoke('accessibility:screen-reader') },
  // "Set up now": makes a working Radicle host on this computer.
  setup: {
    run: invoke('setup:run'),
    onProgress: (fn) => {
      const listener = (_event, line) => fn(String(line));
      ipcRenderer.on('setup:progress', listener);
      return () => ipcRenderer.removeListener('setup:progress', listener);
    },
  },
  deploy: { open: invoke('deploy:open') },
  docker: {
    status: invoke('docker:status'),
    start: invoke('docker:start'),
    stop: invoke('docker:stop'),
    remove: invoke('docker:remove'),
    deleteData: invoke('docker:delete-data'),
    onProgress: (fn) => {
      const listener = (_event, line) => fn(String(line));
      ipcRenderer.on('docker:progress', listener);
      return () => ipcRenderer.removeListener('docker:progress', listener);
    },
  },
});
