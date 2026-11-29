// WidgetVerse – secure bridge between renderer pages and the main process
const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const fn = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('wv', {
  isElectron: true,
  platform: process.platform,

  // app state
  getState: () => ipcRenderer.invoke('state:get'),
  onState: on('state:changed'),
  onStats: on('stats'),
  onNavigate: on('navigate'),

  // widget instances
  createWidget: (spec) => ipcRenderer.invoke('widget:create', spec),
  updateWidget: (id, patch) => ipcRenderer.invoke('widget:update', id, patch),
  removeWidget: (id) => ipcRenderer.invoke('widget:remove', id),
  duplicateWidget: (id) => ipcRenderer.invoke('widget:duplicate', id),
  toggleAllWidgets: () => ipcRenderer.invoke('widgets:toggle-all'),
  bulkUpdate: (patch) => ipcRenderer.invoke('widgets:bulk', patch),

  // templates, themes, settings
  saveTemplate: (t) => ipcRenderer.invoke('template:save', t),
  removeTemplate: (id) => ipcRenderer.invoke('template:remove', id),
  setTheme: (id) => ipcRenderer.invoke('theme:set', id),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  exportData: () => ipcRenderer.invoke('data:export'),
  importData: () => ipcRenderer.invoke('data:import'),
  resetData: () => ipcRenderer.invoke('data:reset'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  openDataFolder: () => ipcRenderer.invoke('app:open-data-folder'),
  quit: () => ipcRenderer.invoke('app:quit'),

  // services
  getWeather: (q) => ipcRenderer.invoke('weather:get', q),
  launch: (index, id) => ipcRenderer.invoke('widget:launch', index, id),

  // used by desktop widget windows
  widget: {
    get: () => ipcRenderer.invoke('widget:get'),
    onConfig: on('widget:config'),
    saveProps: (patch) => ipcRenderer.invoke('widget:save-props', patch),
    contextMenu: () => ipcRenderer.send('widget:context-menu'),
    requestFocus: () => ipcRenderer.send('widget:request-focus')
  }
});
