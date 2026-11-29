// WidgetVerse – manages the independent, transparent, frameless desktop widget windows
const { BrowserWindow, screen, Menu } = require('electron');
const path = require('path');

const PRELOAD = path.join(__dirname, '..', 'preload', 'preload.js');
const WIDGET_HTML = path.join(__dirname, '..', 'widget', 'widget.html');

class WidgetManager {
  constructor(store, hooks) {
    this.store = store;
    this.hooks = hooks;           // { onChange(), openStudio(id), sendStats(win) }
    this.windows = new Map();     // id -> BrowserWindow
    this.hiddenAll = false;
    this.moveTimers = new Map();
  }

  // ---------- geometry helpers ----------
  _clampToDisplays(x, y, w, h) {
    const displays = screen.getAllDisplays();
    const visible = displays.some(d => {
      const a = d.workArea;
      return x + w > a.x + 20 && x < a.x + a.width - 20 && y + h > a.y + 20 && y < a.y + a.height - 20;
    });
    if (visible) return { x: Math.round(x), y: Math.round(y) };
    const a = screen.getPrimaryDisplay().workArea;
    return { x: a.x + a.width - w - 40, y: a.y + 40 };
  }

  // Find the first free spot (top-right first, scanning down then left) that doesn't overlap a visible widget
  nextSpawnPoint(w, h) {
    const a = screen.getPrimaryDisplay().workArea;
    const gap = 16, step = 20;
    const taken = this.store.get().widgets.filter(x => x.visible).map(x => ({ x: x.x - gap, y: x.y - gap, r: x.x + (x.w || 200) + gap, b: x.y + (x.h || 150) + gap }));
    const free = (x, y) => taken.every(t => x + w <= t.x || x >= t.r || y + h <= t.y || y >= t.b);
    for (let x = a.x + a.width - w - 40; x >= a.x + 20; x -= step) {
      for (let y = a.y + 40; y + h <= a.y + a.height - 20; y += step) {
        if (free(x, y)) return { x: this._snap(x), y: this._snap(y) };
      }
    }
    return { x: a.x + Math.round((a.width - w) / 2), y: a.y + Math.round((a.height - h) / 2) };
  }

  _snap(v) {
    const s = this.store.get().settings;
    if (!s.snapToGrid) return Math.round(v);
    const g = Math.max(2, s.gridSize || 10);
    return Math.round(v / g) * g;
  }

  // ---------- lifecycle ----------
  restoreAll() {
    const { widgets, settings } = this.store.get();
    if (!settings.showWidgetsOnStart) { this.hiddenAll = true; return; }
    widgets.filter(w => w.visible).forEach(w => this.open(w.id));
  }

  open(id) {
    const inst = this.store.getWidget(id);
    if (!inst) return null;
    if (this.windows.has(id)) {
      const existing = this.windows.get(id);
      this.applyWindowState(id);
      if (!this.hiddenAll) existing.showInactive();
      return existing;
    }

    const w = Math.round(inst.w || 260), h = Math.round(inst.h || 160);
    const pos = this._clampToDisplays(inst.x ?? 100, inst.y ?? 100, w, h);
    if (pos.x !== inst.x || pos.y !== inst.y) this.store.patchWidget(id, pos);

    const layer = inst.layer || 'bottom';
    const win = new BrowserWindow({
      x: pos.x, y: pos.y, width: w, height: h,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      hasShadow: false,
      show: false,
      focusable: layer !== 'bottom',
      alwaysOnTop: layer === 'top',
      title: `WidgetVerse – ${inst.name || inst.type}`,
      webPreferences: {
        preload: PRELOAD,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
        spellcheck: false
      }
    });
    win.__widgetId = id;
    win.setMenu(null);
    win.loadFile(WIDGET_HTML, { query: { id } });

    win.once('ready-to-show', () => {
      this.applyWindowState(id);
      if (!this.hiddenAll) win.showInactive();
    });

    // Persist position after the user drags the widget
    const onMoved = () => {
      clearTimeout(this.moveTimers.get(id));
      this.moveTimers.set(id, setTimeout(() => {
        if (win.isDestroyed()) return;
        const [x, y] = win.getPosition();
        const sx = this._snap(x), sy = this._snap(y);
        if (sx !== x || sy !== y) win.setPosition(sx, sy);
        this.store.patchWidget(id, { x: sx, y: sy });
        this.hooks.onChange();
      }, 220));
    };
    win.on('moved', onMoved);
    if (process.platform !== 'win32' && process.platform !== 'darwin') win.on('move', onMoved);

    // Right-click on the drag region on Windows triggers the native system menu – replace it with ours
    win.on('system-context-menu', (e) => { e.preventDefault(); this.showContextMenu(id); });

    // Bottom-layer widgets only take focus temporarily (e.g. typing into a note)
    win.on('blur', () => {
      const cur = this.store.getWidget(id);
      if (cur && (cur.layer || 'bottom') === 'bottom' && !win.isDestroyed()) win.setFocusable(false);
    });

    win.on('closed', () => { this.windows.delete(id); });
    this.windows.set(id, win);
    return win;
  }

  close(id) {
    const win = this.windows.get(id);
    if (win && !win.isDestroyed()) win.destroy();
    this.windows.delete(id);
  }

  closeAll() { [...this.windows.keys()].forEach(id => this.close(id)); }

  // Apply layer, lock, click-through, opacity and size to an existing window
  applyWindowState(id) {
    const win = this.windows.get(id);
    const inst = this.store.getWidget(id);
    if (!win || win.isDestroyed() || !inst) return;
    const layer = inst.layer || 'bottom';
    win.setAlwaysOnTop(layer === 'top', layer === 'top' ? 'floating' : undefined);
    win.setFocusable(layer !== 'bottom');
    win.setIgnoreMouseEvents(!!inst.clickThrough, { forward: true });
    win.setOpacity(Math.max(0.15, Math.min(1, inst.opacity ?? 1)));
    const [cw, ch] = win.getSize();
    const w = Math.round(inst.w || cw), h = Math.round(inst.h || ch);
    if (cw !== w || ch !== h) {
      win.setResizable(true);
      win.setSize(w, h);
      win.setResizable(false);
    }
  }

  // Push the latest configuration to a widget window
  pushConfig(id, themeId) {
    const win = this.windows.get(id);
    const inst = this.store.getWidget(id);
    if (!win || win.isDestroyed() || !inst) return;
    win.webContents.send('widget:config', { instance: inst, themeId, settings: this.store.get().settings });
  }

  pushConfigAll(themeId) { [...this.windows.keys()].forEach(id => this.pushConfig(id, themeId)); }

  broadcast(channel, payload) {
    for (const win of this.windows.values()) {
      if (!win.isDestroyed()) win.webContents.send(channel, payload);
    }
  }

  requestFocus(id) {
    const win = this.windows.get(id);
    if (!win || win.isDestroyed()) return;
    win.setFocusable(true);
    win.focus();
  }

  setAllVisible(visible) {
    this.hiddenAll = !visible;
    for (const [id, win] of this.windows) {
      if (win.isDestroyed()) continue;
      const inst = this.store.getWidget(id);
      if (visible && inst && inst.visible) win.showInactive(); else win.hide();
    }
    this.hooks.onChange();
  }

  toggleAll() { this.setAllVisible(this.hiddenAll); }

  // ---------- context menu ----------
  showContextMenu(id) {
    const inst = this.store.getWidget(id);
    const win = this.windows.get(id);
    if (!inst || !win) return;
    const set = (patch) => { this.store.patchWidget(id, patch); this.applyWindowState(id); this.pushConfig(id, this.store.get().activeTheme); this.hooks.onChange(); };
    const layer = inst.layer || 'bottom';
    const menu = Menu.buildFromTemplate([
      { label: inst.name || inst.type, enabled: false },
      { type: 'separator' },
      { label: 'Edit in Widget Studio…', click: () => this.hooks.openStudio(id) },
      { label: 'Lock position', type: 'checkbox', checked: !!inst.locked, click: () => set({ locked: !inst.locked }) },
      { label: 'Click-through (unlock from tray or My Widgets)', type: 'checkbox', checked: !!inst.clickThrough, click: () => set({ clickThrough: !inst.clickThrough }) },
      {
        label: 'Layer', submenu: [
          { label: 'On desktop (behind windows)', type: 'radio', checked: layer === 'bottom', click: () => set({ layer: 'bottom' }) },
          { label: 'Normal', type: 'radio', checked: layer === 'normal', click: () => set({ layer: 'normal' }) },
          { label: 'Always on top', type: 'radio', checked: layer === 'top', click: () => set({ layer: 'top' }) }
        ]
      },
      {
        label: 'Opacity', submenu: [1, 0.9, 0.75, 0.6, 0.45, 0.3].map(o => ({
          label: `${Math.round(o * 100)}%`, type: 'radio', checked: Math.abs((inst.opacity ?? 1) - o) < 0.01, click: () => set({ opacity: o })
        }))
      },
      { type: 'separator' },
      { label: 'Refresh', click: () => { if (!win.isDestroyed()) win.webContents.reload(); } },
      { label: 'Duplicate', click: () => this.hooks.duplicate(id) },
      { label: 'Hide from desktop', click: () => { set({ visible: false }); this.close(id); this.hooks.onChange(); } },
      { label: 'Remove widget', click: () => this.hooks.remove(id) }
    ]);
    menu.popup({ window: win });
  }
}

module.exports = { WidgetManager };
