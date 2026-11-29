// WidgetVerse – browser preview shim.
// When index.html is opened outside Electron (e.g. for UI development), this provides an in-memory
// stand-in for the preload bridge so every screen stays usable. It is never loaded inside the app.
const listeners = { state: new Set(), stats: new Set(), nav: new Set() };
const uid = () => Math.random().toString(36).slice(2, 10);
const KEY = 'wv-preview-state';

const defaults = {
  version: 1, activeTheme: 'aurora', firstRun: false, hiddenAll: false, appVersion: '1.0.0', platform: 'browser',
  settings: { launchAtStartup: false, startMinimized: false, closeToTray: true, snapToGrid: true, gridSize: 10, defaultLayer: 'bottom', updateInterval: 1500, toggleShortcut: 'CommandOrControl+Alt+W', animations: true, showWidgetsOnStart: true, temperatureUnit: 'celsius' },
  widgets: [
    { id: uid(), type: 'clock', name: 'Orbit Clock', props: {}, style: {}, x: 1560, y: 40, w: 320, h: 170, visible: true, locked: false, clickThrough: false, layer: 'bottom', opacity: 1 },
    { id: uid(), type: 'sysmon', name: 'System Pulse', props: {}, style: {}, x: 1580, y: 240, w: 300, h: 210, visible: true, locked: true, clickThrough: false, layer: 'bottom', opacity: 1 },
    { id: uid(), type: 'weather', name: 'Mumbai Skies', props: { city: 'Mumbai' }, style: {}, x: 60, y: 60, w: 330, h: 220, visible: true, locked: false, clickThrough: false, layer: 'normal', opacity: 0.9 },
    { id: uid(), type: 'todo', name: 'Today', props: {}, style: { theme: 'nebula' }, x: 60, y: 320, w: 290, h: 300, visible: false, locked: false, clickThrough: false, layer: 'top', opacity: 1 }
  ],
  templates: []
};
let state;
try { state = JSON.parse(localStorage.getItem(KEY)) || defaults; } catch { state = defaults; }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } };
const emit = () => { persist(); const s = JSON.parse(JSON.stringify(state)); listeners.state.forEach(f => f(s)); };

// synthetic stats
let cpu = 22, ram = 48, rx = 200000, tx = 40000;
const walk = (v, step, lo, hi) => Math.max(lo, Math.min(hi, v + (Math.random() - 0.5) * step));
function sample() {
  cpu = walk(cpu, 14, 3, 96); ram = walk(ram, 3, 30, 85); rx = walk(rx, 400000, 0, 4e6); tx = walk(tx, 80000, 0, 8e5);
  const total = 16 * 1024 ** 3;
  return {
    ts: Date.now(), cpu: { load: cpu, cores: [...Array(12)].map(() => walk(cpu, 30, 0, 100)), model: 'AMD Ryzen 7 7840HS w/ Radeon 780M Graphics' },
    mem: { total, used: total * ram / 100, pct: ram },
    disk: [{ mount: 'C:', size: 512e9, used: 301e9, pct: 58.8 }, { mount: 'D:', size: 1e12, used: 420e9, pct: 42 }],
    net: { rx, tx, iface: 'Wi-Fi' }, battery: { hasBattery: true, percent: 76, charging: true, timeRemaining: -1 },
    uptime: 312000, hostname: 'PROJECTVERSE-PC', platform: 'Windows_NT 10.0.26100', user: 'creator'
  };
}
let last = sample();
setInterval(() => { last = sample(); listeners.stats.forEach(f => f(last)); }, 1500);

const on = (set) => (fn) => { set.add(fn); return () => set.delete(fn); };
const find = (id) => state.widgets.find(w => w.id === id);

window.wv = {
  isElectron: false, platform: 'browser',
  getState: async () => ({ state: JSON.parse(JSON.stringify(state)), stats: last }),
  onState: on(listeners.state), onStats: on(listeners.stats), onNavigate: on(listeners.nav),
  createWidget: async (spec) => {
    const inst = { id: uid(), layer: state.settings.defaultLayer, opacity: 1, locked: false, clickThrough: false, visible: true, x: 200 + state.widgets.length * 30, y: 120 + state.widgets.length * 30, ...spec };
    state.widgets.push(inst); emit(); return inst;
  },
  updateWidget: async (id, patch) => { Object.assign(find(id) || {}, patch); emit(); return find(id); },
  removeWidget: async (id) => { state.widgets = state.widgets.filter(w => w.id !== id); emit(); },
  duplicateWidget: async (id) => { const s = find(id); const c = { ...JSON.parse(JSON.stringify(s)), id: uid(), name: s.name + ' copy', x: s.x + 30, y: s.y + 30 }; state.widgets.push(c); emit(); return c; },
  toggleAllWidgets: async () => { state.hiddenAll = !state.hiddenAll; emit(); return state.hiddenAll; },
  bulkUpdate: async (patch) => { state.widgets.forEach(w => Object.assign(w, patch)); emit(); },
  saveTemplate: async (t) => { const tpl = { ...t, id: t.id || uid() }; const i = state.templates.findIndex(x => x.id === tpl.id); if (i >= 0) state.templates[i] = tpl; else state.templates.push(tpl); emit(); return tpl; },
  removeTemplate: async (id) => { state.templates = state.templates.filter(t => t.id !== id); emit(); },
  setTheme: async (id) => { state.activeTheme = id; emit(); },
  setSettings: async (p) => { state.settings = { ...state.settings, ...p }; emit(); return state.settings; },
  exportData: async () => { const blob = new Blob([JSON.stringify({ app: 'WidgetVerse', version: 1, ...state }, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'widgetverse-layout.json'; a.click(); return true; },
  importData: async () => ({ ok: false, error: 'Import is available in the desktop app' }),
  resetData: async () => { state = JSON.parse(JSON.stringify(defaults)); state.widgets = []; emit(); },
  openExternal: async (u) => window.open(u, '_blank'), openDataFolder: async () => {}, quit: async () => {},
  getWeather: async ({ city, unit }) => ({ ok: true, data: { place: `${city || 'Mumbai'}, IN`, unit, current: { temperature_2m: unit === 'fahrenheit' ? 84 : 29, apparent_temperature: unit === 'fahrenheit' ? 90 : 32, relative_humidity_2m: 68, weather_code: 2, wind_speed_10m: 14, is_day: 1 }, daily: { time: ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'], weather_code: [2, 1, 3, 61, 0], temperature_2m_max: [31, 32, 30, 28, 31], temperature_2m_min: [22, 23, 22, 21, 22] } } }),
  launch: async () => true,
  widget: { get: async () => null, onConfig: () => () => {}, saveProps: async () => {}, contextMenu: () => {}, requestFocus: () => {} }
};
