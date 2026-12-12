const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, listener) {
  const wrapped = (_event, payload) => listener(payload);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

contextBridge.exposeInMainWorld('eyeRest', {
  getBootstrap: () => ipcRenderer.invoke('app:get-bootstrap'),
  updateSettings: (partial) => ipcRenderer.invoke('settings:update', partial),
  togglePause: () => ipcRenderer.invoke('timer:toggle-pause'),
  resetTimer: () => ipcRenderer.invoke('timer:reset'),
  triggerBreakNow: () => ipcRenderer.invoke('timer:break-now'),
  snoozeBreak: (minutes) => ipcRenderer.invoke('break:snooze', minutes),
  skipBreak: () => ipcRenderer.invoke('break:skip'),
  hideToTray: () => ipcRenderer.invoke('window:hide-to-tray'),
  quitApp: () => ipcRenderer.invoke('app:quit'),
  onStateChange: (cb) => subscribe('timer:state', cb),
  onSettingsChange: (cb) => subscribe('settings:changed', cb),
  onPlaySound: (cb) => subscribe('sound:play', cb)
});
