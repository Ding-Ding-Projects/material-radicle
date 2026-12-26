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
  // Opens a working copy in File Explorer, copying one from another host to this computer first.
  backups: { schedule: invoke('backups:schedule'), set: invoke('backups:set'), now: invoke('backups:now'), pickFolder: invoke('backups:pick-folder') },
  live: { status: invoke('live:status'), mount: invoke('live:mount'), unmount: invoke('live:unmount') },
  folders: {
    openCopy: invoke('folders:open-copy'),
    onProgress: (fn) => { const h = (_e, line) => fn(line); ipcRenderer.on('folders:progress', h); return () => ipcRenderer.removeListener('folders:progress', h); },
  },
  // Machine tools: virtual disks and virtual machines on this computer.
  machines: { run: invoke('machines:run') },
  // Saved hosts. Passwords and sessions stay in the main process.
  hosts: {
    list: invoke('hosts:list'),
    add: invoke('hosts:add'),
    remove: invoke('hosts:remove'),
    edit: invoke('hosts:edit'),
    runOn: invoke('hosts:run-on'),
    select: invoke('hosts:select'),
    test: invoke('hosts:test'),
    signIn: invoke('hosts:sign-in'),
    signOut: invoke('hosts:sign-out'),
    changePassword: invoke('hosts:change-password'),
    setRequireSignIn: invoke('hosts:set-require-sign-in'),
    copySignIn: invoke('hosts:copy-sign-in'),
    api: invoke('hosts:api'),
  },
  updates: {
    status: invoke('updates:status'), download: invoke('updates:download'),
    cancel: invoke('updates:cancel'), restart: invoke('updates:restart'),
  },
  records: { history: invoke('records:history') },
  // The GitHub sign-in is held by the GitHub CLI; no token passes through the page.
  problems: {
    status: invoke('problems:status'), signIn: invoke('problems:sign-in'), cancelSignIn: invoke('problems:cancel-sign-in'),
    setRepo: invoke('problems:set-repo'), setEnabled: invoke('problems:set-enabled'),
    add: invoke('problems:add'), send: invoke('problems:send'), clear: invoke('problems:clear'),
  },
  data: { get: invoke('data:get'), choose: invoke('data:choose'), apply: invoke('data:apply'), restart: invoke('data:restart') },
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
