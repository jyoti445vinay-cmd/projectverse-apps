# WidgetVerse – Projectverse Desktop Widget Studio

WidgetVerse is a Windows 11 desktop customization app. You create, style and manage widgets that float **directly on your Windows desktop**, each one in its own transparent, frameless native window.

## Run it

**Option A – portable EXE (no install):** double-click `WidgetVerse-Portable-1.0.0.exe`. Windows SmartScreen may warn because the app isn't code-signed. Choose *More info → Run anyway*.

**Option B – from source** (needs Node.js 20+ on Windows):

```bash
npm install
npm start          # run the app
npm run dev        # run with DevTools
npm run dist       # build dist/WidgetVerse Setup 1.0.0.exe (installer) + portable EXE
```

## What's inside

| Section | What it does |
|---|---|
| **Dashboard** | Live CPU, memory, network and disk tiles with sparklines; a *desktop map* showing where every widget sits; quick actions; per-widget visibility toggles |
| **Widget Library** | 17 working widgets with live previews, filters and search. Includes your saved templates. *Add to desktop* or *Customize* |
| **Widget Studio** | Live editor: pick a base, then change content, colours, fonts, radius, glow, size, layer and opacity. Preview against different wallpapers. Edits to a desktop widget sync in real time. Save as template |
| **My Widgets** | Manage every instance: visible, locked, click-through, layer (On desktop / Normal / Always on top), opacity, edit, duplicate, remove |
| **Themes** | 8 original themes (Aurora, Nebula, Solar Flare, Glacier, Terminal, Sakura, Mono Glass, Oceanic). A theme restyles the app and every widget that follows it |
| **Settings** | Launch at startup, start minimized, close to tray, default layer, snap-to-grid, stats refresh rate, a hotkey recorder for show/hide all, export/import layouts, reset |

### Widgets
Digital Clock · Analog Orbit · Month Calendar · Countdown · Focus Timer (Pomodoro) · System Pulse · Load Graph · Network Flow · Drive Space · Power Cell (battery) · Skycast Weather (Open-Meteo, no API key) · Greeting Banner · Daily Spark (quotes) · Sticky Note · Task Orbit (to-do) · Quick Launch (apps/folders/URLs) · **Custom Code** (your own HTML/CSS/JS)

### Custom Code widgets
Write any HTML/CSS/JS in the Studio. Your code runs in an isolated sandbox with no access to Node, Electron or your files. Live system data is available:

```js
widget.on("stats", s => {
  // s.cpu.load, s.cpu.cores[], s.mem.pct, s.mem.used, s.disk[], s.net.rx, s.net.tx, s.battery, s.uptime
});
```
Theme colours are available as CSS variables: `var(--w-accent)`, `var(--w-accent2)`, `var(--w-text)`, `var(--w-muted)`.

## Using widgets on the desktop
- **Drag** a widget to move it. Positions snap to the grid and are saved.
- **Right-click** a widget for: Edit in Studio, Lock, Click-through, Layer, Opacity, Refresh, Duplicate, Hide, Remove.
- **Ctrl + Alt + W** shows or hides all widgets (you can change this in Settings).
- The **tray icon** can open the app, show/hide widgets, lock/unlock them all, turn off click-through, and quit.
- Closing the main window keeps widgets running in the tray (you can change this in Settings).

### Layers
- **On desktop** – the widget never takes focus or jumps in front of your apps, so it stays behind your windows. Clicking a note or to-do input temporarily gives it focus so you can type.
- **Normal** – behaves like a regular window.
- **Always on top** – floats above everything.

> Note: Electron can't embed windows into the Windows wallpaper layer itself, so **Win + D** ("Show desktop") hides widgets along with every other window. Click the tray icon or press the hotkey to bring them back.

## Project structure

```
src/
  main/            Electron main process
    main.js          app lifecycle, IPC, tray, hotkey, weather, import/export
    widget-manager.js  transparent frameless widget windows, layers, context menu, snapping
    stats.js         live CPU / memory / disk / network / battery sampler
    store.js         JSON persistence with atomic writes (%APPDATA%/WidgetVerse/widgetverse-data.json)
  preload/preload.js secure contextBridge API (contextIsolation + sandbox)
  shared/          shared by the app and the widget windows
    widget-types.js  registry of all widget types (schema + renderer)
    widget-host.js   mounts a widget with theme + live stats
    themes.js        theme presets and style resolution
    widgets.css      widget skin (container-query scaling)
    custom-frame.html sandbox runtime for Custom Code widgets
  widget/          the page loaded by every desktop widget window
  renderer/        the studio app (index.html, css, js/views/*)
  assets/          logo and bundled fonts (Sora, JetBrains Mono)
build/             app icons used by electron-builder
```

Opening `src/renderer/index.html` through a local web server (outside Electron) starts a browser preview mode with simulated data. This is handy for UI work.

## Security
- `contextIsolation`, `sandbox` and no `nodeIntegration` in every window, plus a strict CSP.
- Quick Launch only opens targets stored in that widget's own saved settings, never arbitrary paths sent from a page.
- Custom Code runs in a sandboxed iframe with an opaque origin.

MIT © 2026 Projectverse

## Automatic EXE builds on GitHub
`.github/workflows/build-windows.yml` builds the installer and portable EXE on GitHub's Windows servers whenever you push to the `rainmetre` or `main` branch (or run it manually from the **Actions** tab). The EXEs then appear under **Releases**.
