const { contextBridge, ipcRenderer } = require('electron');

// Every call resolves to { ok, value } or { ok: false, error }.
contextBridge.exposeInMainWorld('hangar', {
  scan: () => ipcRenderer.invoke('library:scan'),
  details: (id) => ipcRenderer.invoke('game:details', id),
  launch: (id) => ipcRenderer.invoke('game:launch', id),
  action: (id, action, arg) => ipcRenderer.invoke('game:action', id, action, arg),
  addGame: () => ipcRenderer.invoke('game:add'),
  onChanged: (cb) => ipcRenderer.on('library:changed', () => cb()),
});
