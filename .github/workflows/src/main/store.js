// WidgetVerse – persistent JSON store (atomic writes, no external deps)
const fs = require('fs');
const path = require('path');

const DEFAULT_SETTINGS = {
  launchAtStartup: false,
  startMinimized: false,
  closeToTray: true,
  snapToGrid: true,
  gridSize: 10,
  defaultLayer: 'bottom',      // bottom | normal | top
  updateInterval: 1500,         // ms between system stat samples
  toggleShortcut: 'CommandOrControl+Alt+W',
  animations: true,
  showWidgetsOnStart: true,
  temperatureUnit: 'celsius'
};

const DEFAULT_STATE = {
  version: 1,
  activeTheme: 'aurora',
  settings: DEFAULT_SETTINGS,
  widgets: [],     // widget instances on the desktop
  templates: [],   // custom widget templates saved from Widget Studio
  firstRun: true
};

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'widgetverse-data.json');
    this.state = this._load();
    this._timer = null;
  }

  _load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return {
        ...DEFAULT_STATE,
        ...raw,
        settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
        widgets: Array.isArray(raw.widgets) ? raw.widgets : [],
        templates: Array.isArray(raw.templates) ? raw.templates : []
      };
    } catch {
      return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
  }

  get() { return this.state; }

  // Debounced, atomic save
  save(immediate = false) {
    clearTimeout(this._timer);
    const write = () => {
      try {
        fs.mkdirSync(path.dirname(this.file), { recursive: true });
        const tmp = this.file + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2));
        fs.renameSync(tmp, this.file);
      } catch (e) { console.error('[store] save failed', e); }
    };
    if (immediate) write(); else this._timer = setTimeout(write, 250);
  }

  // ---- widgets ----
  getWidget(id) { return this.state.widgets.find(w => w.id === id); }
  upsertWidget(w) {
    const i = this.state.widgets.findIndex(x => x.id === w.id);
    if (i >= 0) this.state.widgets[i] = w; else this.state.widgets.push(w);
    this.save();
    return w;
  }
  patchWidget(id, patch) {
    const w = this.getWidget(id);
    if (!w) return null;
    Object.assign(w, patch);
    this.save();
    return w;
  }
  removeWidget(id) {
    this.state.widgets = this.state.widgets.filter(w => w.id !== id);
    this.save();
  }

  // ---- templates ----
  upsertTemplate(t) {
    const i = this.state.templates.findIndex(x => x.id === t.id);
    if (i >= 0) this.state.templates[i] = t; else this.state.templates.push(t);
    this.save();
    return t;
  }
  removeTemplate(id) {
    this.state.templates = this.state.templates.filter(t => t.id !== id);
    this.save();
  }

  setSettings(patch) {
    this.state.settings = { ...this.state.settings, ...patch };
    this.save();
    return this.state.settings;
  }

  reset() {
    this.state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    this.state.firstRun = false;
    this.save(true);
  }
}

module.exports = { Store, DEFAULT_SETTINGS };
