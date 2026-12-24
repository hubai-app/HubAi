const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hub', (cmd, ...args) => ipcRenderer.invoke(cmd, ...args));
contextBridge.exposeInMainWorld('onIdle', fn => ipcRenderer.on('idle', (e, v) => fn(v)));
contextBridge.exposeInMainWorld('onUpdate', fn => ipcRenderer.on('update', (e, u) => fn(u)));
contextBridge.exposeInMainWorld('onPalette', fn => ipcRenderer.on('palette', () => fn()));
contextBridge.exposeInMainWorld('onState', fn => ipcRenderer.on('state', (e, s) => fn(s)));
