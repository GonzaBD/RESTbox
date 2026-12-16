const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  storage: {
    get: (name) => ipcRenderer.invoke('storage:get', name),
    set: (name, data) => ipcRenderer.invoke('storage:set', name, data),
    delete: (name) => ipcRenderer.invoke('storage:delete', name),
  },
  http: {
    send: (req) => ipcRenderer.invoke('http:send', req),
  },
  request: {
    build: (req) => ipcRenderer.invoke('request:build', req),
  },
  dialog: {
    openFile: (opts) => ipcRenderer.invoke('dialog:openFile', opts),
    saveFile: (opts) => ipcRenderer.invoke('dialog:saveFile', opts),
  },
  file: {
    read: (p) => ipcRenderer.invoke('file:read', p),
    write: (p, c) => ipcRenderer.invoke('file:write', p, c),
    writeBinary: (p, base64) => ipcRenderer.invoke('file:writeBinary', p, base64),
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  },
  updater: {
    onUpdateAvailable: (cb) => ipcRenderer.on('update-available', (_e, info) => cb(info)),
    onProgress: (cb) => ipcRenderer.on('update-progress', (_e, p) => cb(p)),
    onUpdateDownloaded: (cb) => ipcRenderer.on('update-downloaded', (_e, info) => cb(info)),
    onUpdateNotAvailable: (cb) => ipcRenderer.on('update-not-available', (_e, info) => cb(info)),
    onError: (cb) => ipcRenderer.on('update-error', (_e, msg) => cb(msg)),
    downloadUpdate: () => ipcRenderer.invoke('updater:download'),
    checkForUpdates: () => ipcRenderer.invoke('updater:check'),
    quitAndInstall: () => ipcRenderer.invoke('updater:quitAndInstall'),
  },
  secrets: {
    seal: (text) => ipcRenderer.invoke('secret:seal', text),
    open: (sealed) => ipcRenderer.invoke('secret:open', sealed),
  },
  crypto: {
    hashPassword: (p) => ipcRenderer.invoke('crypto:hashPassword', p),
    verifyPassword: (p, h, s) => ipcRenderer.invoke('crypto:verifyPassword', p, h, s),
  },
});