const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('materialRadicle', {
  window: {
    minimize: () => ipcRenderer.send('window', 'minimize'),
    maximize: () => ipcRenderer.send('window', 'maximize'),
    close: () => ipcRenderer.send('window', 'close'),
  },
  bridge: {
    available: () => ipcRenderer.invoke('bridge:available'),
    run: (op) => ipcRenderer.invoke('bridge:run', op),
  },
});
