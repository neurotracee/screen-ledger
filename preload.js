const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  day: (key) => ipcRenderer.invoke('day', key),
  week: (offset) => ipcRenderer.invoke('week', offset),
  history: (count) => ipcRenderer.invoke('history', count),
  appDetail: (proc, days) => ipcRenderer.invoke('app-detail', proc, days),
  settings: () => ipcRenderer.invoke('settings'),
  openData: () => ipcRenderer.invoke('open-data'),
  refresh: () => ipcRenderer.invoke('refresh'),
  onWeeklyReport: (cb) => ipcRenderer.on('weekly-report', (_e, payload) => cb(payload)),
});
