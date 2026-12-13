const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  day: (key) => ipcRenderer.invoke('day', key),
  week: (offset) => ipcRenderer.invoke('week', offset),
  history: (count) => ipcRenderer.invoke('history', count),
  appDetail: (proc, days) => ipcRenderer.invoke('app-detail', proc, days),
  settings: () => ipcRenderer.invoke('settings'),
  openData: () => ipcRenderer.invoke('open-data'),
  openRepo: () => ipcRenderer.invoke('open-repo'),
  about: () => ipcRenderer.invoke('about'),
  refresh: () => ipcRenderer.invoke('refresh'),
  recent: (days) => ipcRenderer.invoke('recent', days),
  appIcons: (procs) => ipcRenderer.invoke('app-icons', procs),
  onWeeklyReport: (cb) => ipcRenderer.on('weekly-report', (_e, payload) => cb(payload)),
});
