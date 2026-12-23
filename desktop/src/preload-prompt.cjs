const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('signInPrompt', {
  config: () => ipcRenderer.invoke('prompt:config'),
  submit: (values) => ipcRenderer.invoke('prompt:submit', values),
  cancel: () => ipcRenderer.send('prompt:cancel'),
});
