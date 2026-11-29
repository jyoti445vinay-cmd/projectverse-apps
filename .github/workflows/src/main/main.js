// WidgetVerse – Projectverse Desktop Widget Studio
// Electron main process: app window, tray, IPC, persistence, live system stats and widget windows.
const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, shell, dialog, globalShortcut, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Store } = require('./store');
const { StatsSampler } = require('./stats');
const { WidgetManager } = require('./widget-manager');

const ROOT = path.join(__dirname, '..', '..');
const PRELOAD = path.join(__dirname, '..', 'preload', 'preload.js');
const APP_HTML = path.join(__dirname, '..', 'renderer', 'index.html');
const isDev = process.argv.includes('--dev');
const startHidden = process.argv.includes('--hidden');

if (process.platform === 'win32') app.setAppUserModelId('com.projectverse.widgetverse');

// Only one WidgetVerse may run at a time
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let store, manager, sampler, mainWindow = null, tray = null, quitting = false;

// ---------------------------------------------------------------- helpers
const uid = () => crypto.randomUUID();
const theme = () => store.get().activeTheme;

function snapshot() {
  return { ...store.get(), hiddenAll: manager ? manager.hiddenAll : false, appVersion: app.getVersion(), platform: process.platform };
}

function notifyApp() {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('state:changed', snapshot());
  rebuildTrayMenu();
}

function iconPath(name) {
  const p = path.join(ROOT, 'build', name);
  return fs.existsSync(p) ? p : path.join(__dirname, '..', 'assets', 'logo.png');
}

// ---------------------------------------------------------------- main window
function createMainWindow(show = true) {
  mainWindow = new BrowserWindow({
    width: 1320, height: 840, minWidth: 1040, minHeight: 680,
    show: false,
    backgroundColor: '#07080f',
    title: 'WidgetVerse',
    icon: iconPath('icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? undefined : { color: '#00000000', symbolColor: '#c9ccff', height: 44 },
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });
  mainWindow.setMenu(null);
  mainWindow.loadFile(APP_HTML);
  mainWindow.once('ready-to-show', () => { if (show) mainWindow.show(); if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' }); });

  mainWindow.on('close', (e) => {
    if (quitting) return;
    if (store.get().settings.closeToTray) { e.preventDefault(); mainWindow.hide(); }
    else { quitting = true; app.quit(); }
  });
  mainWindow.on('closed', () => { mainWindow = null; });

  // Never let the app window navigate away or open new windows
  mainWindow.webContents.on('will-navigate', (e) => e.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

function showMainWindow(view, payload) {
  if (!mainWindow) createMainWindow(true);
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (view) {
    const send = () => mainWindow.webContents.send('navigate', { view, payload });
    if (mainWindow.webContents.isLoading()) mainWindow.webContents.once('did-finish-load', send); else send();
  }
}

// ---------------------------------------------------------------- tray
function rebuildTrayMenu() {
  if (!tray) return;
  const hidden = manager.hiddenAll;
  const ct = store.get().widgets.filter(w => w.clickThrough).length;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open WidgetVerse', click: () => showMainWindow() },
    { label: 'Widget Studio', click: () => showMainWindow('studio') },
    { type: 'separator' },
    { label: hidden ? 'Show all widgets' : 'Hide all widgets', click: () => manager.toggleAll() },
    { label: 'Lock all widgets', click: () => bulkPatch({ locked: true }) },
    { label: 'Unlock all widgets', click: () => bulkPatch({ locked: false }) },
    { label: `Disable click-through${ct ? ` (${ct})` : ''}`, enabled: ct > 0, click: () => bulkPatch({ clickThrough: false }) },
    { type: 'separator' },
    { label: 'Quit WidgetVerse', click: () => { quitting = true; app.quit(); } }
  ]));
}

function createTray() {
  const img = nativeImage.createFromPath(iconPath('tray.png')).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('WidgetVerse');
  tray.on('click', () => showMainWindow());
  rebuildTrayMenu();
}

function bulkPatch(patch) {
  store.get().widgets.forEach(w => { Object.assign(w, patch); manager.applyWindowState(w.id); });
  store.save();
  manager.pushConfigAll(theme());
  notifyApp();
}

// ---------------------------------------------------------------- widget operations
function createWidget(spec) {
  const w = Math.round(spec.w || 260), h = Math.round(spec.h || 160);
  const pos = (spec.x != null && spec.y != null) ? { x: spec.x, y: spec.y } : manager.nextSpawnPoint(w, h);
  const inst = {
    id: uid(),
    type: String(spec.type || 'clock'),
    templateId: spec.templateId || null,
    name: String(spec.name || 'Widget').slice(0, 60),
    props: spec.props || {},
    style: spec.style || {},
    x: pos.x, y: pos.y, w, h,
    visible: spec.visible !== false,
    locked: false,
    clickThrough: false,
    layer: spec.layer || store.get().settings.defaultLayer || 'bottom',
    opacity: spec.opacity ?? 1,
    createdAt: Date.now()
  };
  store.upsertWidget(inst);
  if (inst.visible) manager.open(inst.id);
  notifyApp();
  return inst;
}

function updateWidget(id, patch) {
  const before = store.getWidget(id);
  if (!before) return null;
  const allowed = ['name', 'props', 'style', 'x', 'y', 'w', 'h', 'visible', 'locked', 'clickThrough', 'layer', 'opacity', 'type', 'templateId'];
  const clean = {};
  for (const k of allowed) if (k in patch) clean[k] = patch[k];
  const inst = store.patchWidget(id, clean);
  if ('visible' in clean) {
    if (inst.visible) manager.open(id); else manager.close(id);
  }
  if (('x' in clean || 'y' in clean) && manager.windows.has(id)) manager.windows.get(id).setPosition(Math.round(inst.x), Math.round(inst.y));
  manager.applyWindowState(id);
  manager.pushConfig(id, theme());
  notifyApp();
  return inst;
}

function removeWidget(id) {
  manager.close(id);
  store.removeWidget(id);
  notifyApp();
}

function duplicateWidget(id) {
  const src = store.getWidget(id);
  if (!src) return null;
  const copy = JSON.parse(JSON.stringify(src));
  return createWidget({ ...copy, name: `${src.name} copy`, x: src.x + 30, y: src.y + 30 });
}

function seedFirstRun() {
  const st = store.get();
  if (!st.firstRun) return;
  st.firstRun = false;
  const a = screen.getPrimaryDisplay().workArea;
  createWidget({ type: 'clock', name: 'Orbit Clock', w: 320, h: 170, x: a.x + a.width - 360, y: a.y + 40, layer: 'bottom' });
  createWidget({ type: 'sysmon', name: 'System Pulse', w: 300, h: 210, x: a.x + a.width - 340, y: a.y + 240, layer: 'bottom' });
  store.save(true);
}

// ---------------------------------------------------------------- weather (Open-Meteo, no API key)
const weatherCache = new Map();
async function getWeather({ city, unit }) {
  const q = String(city || '').trim().slice(0, 80) || 'London';
  const u = unit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const key = `${q.toLowerCase()}|${u}`;
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.ts < 10 * 60 * 1000) return hit.data;

  const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=${encodeURIComponent(q)}`).then(r => r.json());
  const place = geo && geo.results && geo.results[0];
  if (!place) throw new Error(`City "${q}" not found`);
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=5&timezone=auto&temperature_unit=${u}`;
  const fc = await fetch(url).then(r => r.json());
  const data = {
    place: `${place.name}${place.country_code ? ', ' + place.country_code : ''}`,
    unit: u,
    current: fc.current,
    daily: fc.daily
  };
  weatherCache.set(key, { ts: Date.now(), data });
  return data;
}

// ---------------------------------------------------------------- settings side effects
function applySettings(s) {
  try {
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!s.launchAtStartup, args: ['--hidden'] });
  } catch (e) { console.warn('login item', e); }
  globalShortcut.unregisterAll();
  if (s.toggleShortcut) {
    try { globalShortcut.register(s.toggleShortcut, () => manager.toggleAll()); } catch { /* invalid accelerator */ }
  }
  if (sampler) sampler.start(s.updateInterval);
}

// ---------------------------------------------------------------- IPC
function senderWidgetId(e) {
  const win = BrowserWindow.fromWebContents(e.sender);
  return win ? win.__widgetId : undefined;
}
function fromApp(e) { return mainWindow && e.sender === mainWindow.webContents; }

function registerIpc() {
  ipcMain.handle('state:get', () => ({ state: snapshot(), stats: sampler.last }));

  ipcMain.handle('widget:create', (e, spec) => fromApp(e) ? createWidget(spec) : null);
  ipcMain.handle('widget:update', (e, id, patch) => fromApp(e) ? updateWidget(id, patch) : null);
  ipcMain.handle('widget:remove', (e, id) => { if (fromApp(e)) removeWidget(id); });
  ipcMain.handle('widget:duplicate', (e, id) => fromApp(e) ? duplicateWidget(id) : null);
  ipcMain.handle('widgets:toggle-all', (e) => { if (fromApp(e)) manager.toggleAll(); return manager.hiddenAll; });
  ipcMain.handle('widgets:bulk', (e, patch) => {
    if (!fromApp(e)) return;
    const allowed = {};
    ['locked', 'clickThrough', 'layer', 'opacity'].forEach(k => { if (k in patch) allowed[k] = patch[k]; });
    bulkPatch(allowed);
  });

  // ---- from widget windows ----
  ipcMain.handle('widget:get', (e) => {
    const id = senderWidgetId(e);
    const inst = id && store.getWidget(id);
    return inst ? { instance: inst, themeId: theme(), settings: store.get().settings, stats: sampler.last } : null;
  });
  ipcMain.handle('widget:save-props', (e, patch) => {
    const id = senderWidgetId(e);
    const inst = id && store.getWidget(id);
    if (!inst || typeof patch !== 'object') return;
    inst.props = { ...inst.props, ...patch };
    store.save();
    notifyApp(); // keep the app UI in sync, but don't re-render the widget that is being typed in
  });
  ipcMain.on('widget:context-menu', (e) => { const id = senderWidgetId(e); if (id) manager.showContextMenu(id); });
  ipcMain.on('widget:request-focus', (e) => { const id = senderWidgetId(e); if (id) manager.requestFocus(id); });
  ipcMain.handle('widget:launch', (e, index, idOverride) => {
    // Launch only targets the user configured in the widget's own settings (never arbitrary paths from a renderer)
    const id = senderWidgetId(e) || (fromApp(e) ? idOverride : undefined);
    const inst = id && store.getWidget(id);
    const items = inst && inst.props && Array.isArray(inst.props.items) ? inst.props.items : [];
    const item = items[index];
    if (!item || !item.target) return false;
    const t = String(item.target).trim();
    if (/^https?:\/\//i.test(t)) { shell.openExternal(t); return true; }
    shell.openPath(t).then(err => { if (err) dialog.showErrorBox('WidgetVerse', `Could not open:\n${t}\n\n${err}`); });
    return true;
  });

  ipcMain.handle('weather:get', async (_e, q) => {
    try { return { ok: true, data: await getWeather(q || {}) }; }
    catch (err) {
      const msg = String(err.message || err);
      return { ok: false, error: /fetch failed|ENOTFOUND|ECONN|network/i.test(msg) ? 'Can’t reach the weather service – check your connection' : msg };
    }
  });

  // ---- templates / themes / settings ----
  ipcMain.handle('template:save', (e, t) => {
    if (!fromApp(e)) return null;
    const tpl = { ...t, id: t.id || uid(), updatedAt: Date.now() };
    store.upsertTemplate(tpl);
    notifyApp();
    return tpl;
  });
  ipcMain.handle('template:remove', (e, id) => { if (fromApp(e)) { store.removeTemplate(id); notifyApp(); } });

  ipcMain.handle('theme:set', (e, id) => {
    if (!fromApp(e)) return;
    store.get().activeTheme = String(id);
    store.save();
    manager.pushConfigAll(theme());
    notifyApp();
  });

  ipcMain.handle('settings:set', (e, patch) => {
    if (!fromApp(e)) return;
    const s = store.setSettings(patch || {});
    applySettings(s);
    manager.pushConfigAll(theme());
    notifyApp();
    return s;
  });

  ipcMain.handle('data:export', async (e) => {
    if (!fromApp(e)) return false;
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Export WidgetVerse layout',
      defaultPath: `widgetverse-layout-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'WidgetVerse layout', extensions: ['json'] }]
    });
    if (canceled || !filePath) return false;
    const { widgets, templates, activeTheme, settings } = store.get();
    fs.writeFileSync(filePath, JSON.stringify({ app: 'WidgetVerse', version: 1, exportedAt: new Date().toISOString(), widgets, templates, activeTheme, settings }, null, 2));
    return true;
  });

  ipcMain.handle('data:import', async (e) => {
    if (!fromApp(e)) return { ok: false };
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Import WidgetVerse layout', properties: ['openFile'],
      filters: [{ name: 'WidgetVerse layout', extensions: ['json'] }]
    });
    if (canceled || !filePaths[0]) return { ok: false };
    try {
      const data = JSON.parse(fs.readFileSync(filePaths[0], 'utf8'));
      if (data.app !== 'WidgetVerse' || !Array.isArray(data.widgets)) throw new Error('Not a WidgetVerse layout file');
      manager.closeAll();
      const st = store.get();
      st.widgets = data.widgets.filter(w => w && w.id && w.type);
      st.templates = Array.isArray(data.templates) ? data.templates : st.templates;
      if (data.activeTheme) st.activeTheme = data.activeTheme;
      store.save(true);
      manager.restoreAll();
      notifyApp();
      return { ok: true, count: st.widgets.length };
    } catch (err) { return { ok: false, error: String(err.message || err) }; }
  });

  ipcMain.handle('data:reset', (e) => {
    if (!fromApp(e)) return;
    manager.closeAll();
    store.reset();
    applySettings(store.get().settings);
    notifyApp();
  });

  ipcMain.handle('app:open-external', (_e, url) => { if (/^https:\/\//.test(String(url))) shell.openExternal(url); });
  ipcMain.handle('app:open-data-folder', () => shell.openPath(app.getPath('userData')));
  ipcMain.handle('app:quit', (e) => { if (fromApp(e)) { quitting = true; app.quit(); } });
}

// ---------------------------------------------------------------- boot
app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));
  manager = new WidgetManager(store, {
    onChange: notifyApp,
    openStudio: (id) => showMainWindow('studio', { instanceId: id }),
    duplicate: duplicateWidget,
    remove: removeWidget
  });
  sampler = new StatsSampler((stats) => {
    manager.broadcast('stats', stats);
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) mainWindow.webContents.send('stats', stats);
  });

  registerIpc();
  const s = store.get().settings;
  createMainWindow(!(startHidden || s.startMinimized));
  createTray();
  seedFirstRun();
  manager.restoreAll();
  applySettings(s);

  // Keep widgets on-screen when monitors are added/removed
  screen.on('display-removed', () => { manager.closeAll(); manager.restoreAll(); });
});

app.on('second-instance', () => showMainWindow());
app.on('before-quit', () => { quitting = true; store && store.save(true); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', (e) => { /* stay alive in the tray while widgets float */ if (!quitting) e.preventDefault?.(); });
