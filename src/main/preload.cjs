'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const EVENTS = ['game:progress', 'game:log', 'game:started', 'game:exit', 'auth:done', 'auth:error', 'library:progress', 'update:status', 'update:progress'];
contextBridge.exposeInMainWorld('moon', {
  invoke: (channel, payload) => ipcRenderer.invoke(channel, payload),
  on: (event, cb) => {
    if (!EVENTS.includes(event)) return () => {};
    const listener = (_e, data) => cb(data);
    ipcRenderer.on(event, listener);
    return () => ipcRenderer.removeListener(event, listener);
  },
});
