const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  day: (key) => ipcRenderer.invoke('day', key),
  week: (offset) => ipcRenderer.invoke('week', offset),
  history: (count) => ipcRenderer.invoke('history', count),
  appDetail: (proc, days) => ipcRenderer.invoke('app-detail', proc, days),
  settings: () => ipcRenderer.invoke('settings'),
  openData: () => ipcRenderer.invoke('open-data'),
  openRepo: () => ipcRenderer.invoke('open-repo'),
  openUrl: (url) => ipcRenderer.invoke('open-url', url),
  about: () => ipcRenderer.invoke('about'),
  refresh: () => ipcRenderer.invoke('refresh'),
  recent: (days) => ipcRenderer.invoke('recent', days),
  appIcons: (procs) => ipcRenderer.invoke('app-icons', procs),
  setLang: (lang) => ipcRenderer.invoke('set-lang', lang),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  setAutoCheck: (on) => ipcRenderer.invoke('set-auto-check', on),
  skipVersion: (ver) => ipcRenderer.invoke('skip-version', ver),
  onWeeklyReport: (cb) => ipcRenderer.on('weekly-report', (_e, payload) => cb(payload)),
  onUpdateResult: (cb) => ipcRenderer.on('update-result', (_e, payload) => cb(payload)),
  onLangChanged: (cb) => ipcRenderer.on('lang-changed', (_e, lang) => cb(lang)),
});
