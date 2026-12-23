const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('materialRadicle', {
  window: {
    minimize: () => ipcRenderer.send('window', 'minimize'),
    maximize: () => ipcRenderer.send('window', 'maximize'),
    close: () => ipcRenderer.send('window', 'close'),
  },
  bridge: {
    capabilities: () => ipcRenderer.invoke('bridge:capabilities'),
    run: (op) => ipcRenderer.invoke('bridge:run', op),
  },
});
